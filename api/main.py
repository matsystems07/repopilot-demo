import asyncio
import contextvars
import json
import os
import re
import shutil
import tempfile
import uuid
from contextlib import asynccontextmanager
from datetime import datetime, timezone
from pathlib import Path
from typing import Any

from fastapi import Cookie, Depends, FastAPI, HTTPException
from fastapi.middleware.cors import CORSMiddleware
from fastapi.responses import FileResponse, StreamingResponse
from fastapi.staticfiles import StaticFiles
from pydantic import BaseModel, Field
from sqlalchemy import create_engine
from sqlalchemy.orm import Session, sessionmaker
from starlette.background import BackgroundTask

from agents.code_scaffold_agent import CodeScaffoldAgent
from agents.documentation_agent import DocumentationAgent
from agents.github_repo_agent import GitHubRepoAgent
from agents.issue_feedback_agent import IssueFeedbackAgent
from agents.orchestrator_agent import OrchestratorAgent
from agents.project_spec_agent import ProjectSpecAgent
from message_bus import MessageBus
from models import make_message

from . import auth as auth_module
from .models import Base, PipelineRun

ROOT_DIR = Path(__file__).resolve().parent.parent
DIST_DIR = ROOT_DIR / "dashboard" / "dist"
DOWNLOADS_DIR = (ROOT_DIR / "outputs" / "downloads").resolve()
GENERATED_ROOT = (ROOT_DIR / "outputs" / "generated_repo").resolve()

ACTIVE_GITHUB_TOKEN: contextvars.ContextVar[str | None] = contextvars.ContextVar(
    "ACTIVE_GITHUB_TOKEN", default=None
)


def get_current_github_token() -> str | None:
    """Read inside GitHubRepoAgent only when pushing; never log or store in bus payloads."""
    return ACTIVE_GITHUB_TOKEN.get()


def _build_database_url() -> str:
    url = os.environ.get("DATABASE_URL", "sqlite:///./repopilot_dev.db")
    if url.startswith("postgres://"):
        url = url.replace("postgres://", "postgresql://", 1)
    return url


connect_args = {"check_same_thread": False} if _build_database_url().startswith("sqlite") else {}
engine = create_engine(_build_database_url(), pool_pre_ping=True, connect_args=connect_args)
SessionLocal = sessionmaker(autocommit=False, autoflush=False, bind=engine)


def get_db():
    db = SessionLocal()
    try:
        yield db
    finally:
        db.close()


@asynccontextmanager
async def lifespan(_app: FastAPI):
    Base.metadata.create_all(bind=engine)
    yield


app = FastAPI(title="RepoPilot API", lifespan=lifespan)

# Override the actual function object bound into api/auth.py routes
app.dependency_overrides[auth_module.get_db] = get_db

frontend_origins = [
    origin.strip()
    for origin in os.environ.get("FRONTEND_URL", "http://localhost:5173").split(",")
    if origin.strip()
]

app.add_middleware(
    CORSMiddleware,
    allow_origins=frontend_origins,
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
)

app.include_router(auth_module.router)


class LaunchRequest(BaseModel):
    idea: str = Field(..., min_length=3, max_length=2000)
    push_to_github: bool = False
    repo_name: str | None = Field(default=None, max_length=120)


def _safe_run_id(run_id: str) -> str:
    if not re.fullmatch(r"[A-Za-z0-9_-]{4,64}", run_id):
        raise HTTPException(status_code=400, detail="Invalid run_id")
    return run_id


def _resolve_repo_dir(run_id: str, repo_path: str | None) -> Path | None:
    candidates: list[Path] = []
    if repo_path:
        raw = Path(repo_path)
        candidates.append(raw if raw.is_absolute() else (ROOT_DIR / raw))
    candidates.append(GENERATED_ROOT / run_id)

    root_resolved = ROOT_DIR.resolve()
    for cand in candidates:
        resolved = cand.resolve()
        if (
            resolved.exists()
            and resolved.is_dir()
            and resolved != root_resolved
            and resolved != GENERATED_ROOT
            and GENERATED_ROOT in resolved.parents
        ):
            return resolved
    return None


@app.get("/api/health")
def health():
    return {"status": "ok"}


@app.get("/api/runs")
def list_runs(
    db: Session = Depends(get_db),
    repopilot_session: str | None = Cookie(default=None),
):
    sess = auth_module.get_active_session(db, repopilot_session)
    if not sess:
        return {"runs": []}

    rows = (
        db.query(PipelineRun)
        .filter(PipelineRun.github_user_id == sess.github_user_id)
        .order_by(PipelineRun.created_at.desc())
        .limit(30)
        .all()
    )
    return {
        "runs": [
            {
                "id": r.id,
                "idea": r.idea,
                "push_to_github": r.push_to_github,
                "status": r.status,
                "repo_path": r.repo_path,
                "github_repo_url": r.github_repo_url,
                "created_at": r.created_at.isoformat(),
                "finished_at": r.finished_at.isoformat() if r.finished_at else None,
            }
            for r in rows
        ]
    }


@app.get("/api/runs/{run_id}/download")
def download_run_repo(
    run_id: str,
    db: Session = Depends(get_db),
    repopilot_session: str | None = Cookie(default=None),
):
    safe_id = _safe_run_id(run_id)
    record = db.query(PipelineRun).filter(PipelineRun.id == safe_id).first()
    if not record:
        raise HTTPException(status_code=404, detail="Run not found")

    if record.github_user_id is not None:
        sess = auth_module.get_active_session(db, repopilot_session)
        if not sess or sess.github_user_id != record.github_user_id:
            raise HTTPException(status_code=403, detail="Not authorized to download this run")

    # 1. Serve pre-bundled zip if present in outputs/downloads
    if DOWNLOADS_DIR.is_dir():
        for zip_file in DOWNLOADS_DIR.glob(f"*{safe_id}*.zip"):
            resolved_zip = zip_file.resolve()
            if DOWNLOADS_DIR in resolved_zip.parents and resolved_zip.is_file():
                return FileResponse(
                    path=resolved_zip,
                    media_type="application/zip",
                    filename=f"repopilot-{safe_id}.zip",
                )

    # 2. Otherwise bundle the generated repo folder into a temp zip and delete after send
    repo_dir = _resolve_repo_dir(safe_id, record.repo_path)
    if not repo_dir:
        raise HTTPException(
            status_code=404,
            detail="Generated repository files are no longer available on disk.",
        )

    tmp_dir = Path(tempfile.mkdtemp(prefix="repopilot_dl_"))
    archive_base = tmp_dir / f"repopilot-{safe_id}"
    zip_path = Path(
        shutil.make_archive(
            base_name=str(archive_base),
            format="zip",
            root_dir=str(repo_dir.parent),
            base_dir=repo_dir.name,
        )
    )

    return FileResponse(
        path=zip_path,
        media_type="application/zip",
        filename=f"repopilot-{safe_id}.zip",
        background=BackgroundTask(shutil.rmtree, tmp_dir, ignore_errors=True),
    )


def _run_agents_sync(
    run_id: str,
    idea: str,
    push_to_github: bool,
    github_token: str | None,
    repo_name: str | None,
    max_rounds: int = 200,
) -> dict[str, Any]:
    run_output_dir = GENERATED_ROOT / run_id
    run_output_dir.mkdir(parents=True, exist_ok=True)

    bus = MessageBus()
    handlers = {
        "orchestrator": OrchestratorAgent(bus),
        "project_spec": ProjectSpecAgent(bus),
        "code_scaffold": CodeScaffoldAgent(bus),
        "documentation": DocumentationAgent(bus),
        "github_repo": GitHubRepoAgent(bus),
        "issue_feedback": IssueFeedbackAgent(bus),
    }

    first_message = make_message(
        from_agent="system",
        to_agent="orchestrator",
        message_type="task",
        payload={
            "idea": idea,
            "focus": "Decompose the idea into tasks for sub-agents",
            "output_dir": str(run_output_dir),
            "push_to_github": push_to_github,
            "repo_name": repo_name,
        },
        parent_message_id=None,
    )
    bus.send(first_message)

    round_no = 1
    github_repo_url: str | None = None
    download_path: str | None = None
    actual_repo_path: str = str(run_output_dir)
    token_ctx = ACTIVE_GITHUB_TOKEN.set(github_token)

    try:
        while not bus.is_empty() and round_no <= max_rounds:
            msg = bus.receive()
            if msg is None:
                break

            to_agent = msg.get("to_agent") or msg.get("toagent") or ""
            agent = handlers.get(to_agent)
            if agent is not None:
                outcome = agent.process(msg)
                if isinstance(outcome, dict):
                    if outcome.get("github_repo_url"):
                        github_repo_url = outcome["github_repo_url"]
                    if outcome.get("download_path"):
                        download_path = outcome["download_path"]
                    if to_agent == "code_scaffold" and outcome.get("repo_path"):
                        actual_repo_path = outcome["repo_path"]
            round_no += 1
    finally:
        ACTIVE_GITHUB_TOKEN.reset(token_ctx)

    return {
        "rounds": round_no - 1,
        "repo_path": actual_repo_path,
        "download_path": download_path,
        "github_repo_url": github_repo_url,
        "history_count": len(getattr(bus, "history", [])),
    }


@app.post("/api/launch")
async def launch_pipeline(
    payload: LaunchRequest,
    db: Session = Depends(get_db),
    repopilot_session: str | None = Cookie(default=None),
):
    sess = auth_module.get_active_session(db, repopilot_session)

    if payload.push_to_github and not sess:
        raise HTTPException(
            status_code=401,
            detail="GitHub sign-in is required for push_to_github=true",
        )

    github_token: str | None = None
    if payload.push_to_github and sess:
        github_token = auth_module.get_valid_github_token(db, sess)

    run = PipelineRun(
        id=uuid.uuid4().hex,
        session_id=sess.id if sess else None,
        github_user_id=sess.github_user_id if sess else None,
        idea=payload.idea,
        push_to_github=payload.push_to_github,
        status="running",
    )
    db.add(run)
    db.commit()

    run_id = run.id
    idea = payload.idea
    push_flag = payload.push_to_github
    repo_name = payload.repo_name

    async def event_stream():
        stages = [
            "project_spec_agent",
            "code_scaffold_agent",
            "documentation_agent",
            "github_repo_agent",
            "issue_feedback_agent",
        ]
        try:
            for stage in stages:
                yield f"data: {json.dumps({'run_id': run_id, 'stage': stage, 'status': 'running'})}\n\n"
                await asyncio.sleep(0.05)

            outcome = await asyncio.to_thread(
                _run_agents_sync, run_id, idea, push_flag, github_token, repo_name
            )

            with SessionLocal() as work_db:
                record = work_db.query(PipelineRun).filter(PipelineRun.id == run_id).first()
                if record:
                    record.status = "completed"
                    record.repo_path = outcome["repo_path"]
                    record.github_repo_url = outcome.get("github_repo_url")
                    record.finished_at = datetime.now(timezone.utc)
                    work_db.commit()

            yield f"data: {json.dumps({'run_id': run_id, 'status': 'completed', **outcome})}\n\n"
        except Exception as exc:
            with SessionLocal() as work_db:
                record = work_db.query(PipelineRun).filter(PipelineRun.id == run_id).first()
                if record:
                    record.status = "failed"
                    record.finished_at = datetime.now(timezone.utc)
                    work_db.commit()
            yield f"data: {json.dumps({'run_id': run_id, 'status': 'failed', 'error': str(exc)})}\n\n"

    return StreamingResponse(event_stream(), media_type="text/event-stream")


if (DIST_DIR / "assets").is_dir():
    app.mount("/assets", StaticFiles(directory=DIST_DIR / "assets"), name="assets")


@app.get("/{full_path:path}")
def spa_fallback(full_path: str):
    if full_path.startswith("api/"):
        raise HTTPException(status_code=404, detail="Not found")
    index_file = DIST_DIR / "index.html"
    if index_file.is_file():
        return FileResponse(index_file)
    return {"status": "api_only", "message": "Build dashboard/dist to serve the SPA."}