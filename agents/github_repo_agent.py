from contextlib import contextmanager
import os
from pathlib import Path
import re
import shutil
from typing import Any, Dict

from models import make_message
from tools import (
    github_env_ready,
    ensure_github_repo,
    sync_local_repo_to_github,
)

try:
    from api.main import get_current_github_token
except Exception:  # Allows standalone CLI runs if api.main isn't loaded
    def get_current_github_token() -> str | None:
        return None


REPO_ROOT = Path(__file__).resolve().parent.parent
DOWNLOADS_ROOT = (REPO_ROOT / "outputs" / "downloads").resolve()
PROTECTED_REPOS = {
    r.strip().lower()
    for r in os.getenv("PROTECTED_GITHUB_REPOS", "matsystems07/repopilot-demo").split(",")
    if r.strip()
}


@contextmanager
def _scoped_github_token(token: str | None):
    if not token:
        yield
        return

    prev_token = os.environ.get("GITHUB_TOKEN")
    os.environ["GITHUB_TOKEN"] = token
    try:
        yield
    finally:
        if prev_token is None:
            os.environ.pop("GITHUB_TOKEN", None)
        else:
            os.environ["GITHUB_TOKEN"] = prev_token


class GitHubRepoAgent:
    def __init__(self, bus):
        self.name = "github_repo"
        self.bus = bus

    def _safe_archive_name(self, idea: str, repo_dir: Path) -> str:
        base = re.sub(r"[^a-z0-9_-]+", "-", (idea or repo_dir.name).lower()).strip("-")
        base = base[:48].strip("-") or "generated-repo"
        short_id = repo_dir.name[-8:] if repo_dir.name else "bundle"
        return f"{base}-{short_id}"

    def _bundle_folder_zip(self, repo_path: str, idea: str) -> str:
        if not repo_path:
            return ""
        src = Path(repo_path).resolve()
        root_resolved = REPO_ROOT.resolve()
        if (
            not src.exists()
            or not src.is_dir()
            or src == root_resolved
            or src == DOWNLOADS_ROOT
        ):
            return ""

        DOWNLOADS_ROOT.mkdir(parents=True, exist_ok=True)
        archive_base = DOWNLOADS_ROOT / self._safe_archive_name(idea, src)
        return shutil.make_archive(
            base_name=str(archive_base),
            format="zip",
            root_dir=str(src.parent),
            base_dir=src.name,
        )

    def _emit_result(
        self,
        *,
        status: str,
        idea: str,
        focus: str,
        specification: Dict[str, Any],
        repo_path: str,
        scaffold: Dict[str, Any],
        generated_docs: Dict[str, Any],
        parent_message_id: str | None,
        repo_created: bool = False,
        github_repo_url: str = "",
        uploaded_files: list | None = None,
        download_path: str = "",
        error: str | None = None,
    ) -> Dict[str, Any]:
        payload: Dict[str, Any] = {
            "status": status,
            "idea": idea,
            "focus": focus,
            "specification": specification,
            "repo_path": repo_path,
            "scaffold": scaffold,
            "generated_docs": generated_docs,
            "repo_created": repo_created,
            "github_repo_url": github_repo_url,
            "uploaded_files": uploaded_files or [],
            "download_path": download_path,
            "download_ready": bool(download_path),
        }
        if error:
            payload["error"] = error

        response = make_message(
            from_agent="github_repo",
            to_agent="orchestrator",
            message_type="github_repo_completed",
            payload=payload,
            parent_message_id=parent_message_id,
        )
        self.bus.send(response)
        return {
            "github_repo_url": github_repo_url,
            "download_path": download_path,
            "repo_path": repo_path,
        }

    def process(self, message):
        print(f"\n[{self.name}] Received message:")
        print(message)

        payload = message.get("payload") or {}
        idea = payload.get("idea", "")
        focus = payload.get("focus", "Push generated repository to GitHub")
        specification = payload.get("specification") or {}
        repo_path = payload.get("repo_path") or payload.get("output_dir") or ""
        repo_name = payload.get("repo_name")
        scaffold = payload.get("scaffold") or {}
        generated_docs = payload.get("generated_docs") or {}
        parent_message_id = message.get("message_id") or message.get("messageid")

        download_path = self._bundle_folder_zip(repo_path, idea)
        if download_path:
            print(f"[{self.name}] Created downloadable archive: {download_path}")

        token = get_current_github_token() or os.getenv("GITHUB_TOKEN")

        with _scoped_github_token(token):
            if not token or not github_env_ready(token):
                print(
                    f"[{self.name}] No GitHub account/token active. "
                    "Skipping remote repo and keeping local download bundle."
                )
                return self._emit_result(
                    status="downloaded_only",
                    idea=idea,
                    focus=focus,
                    specification=specification,
                    repo_path=repo_path,
                    scaffold=scaffold,
                    generated_docs=generated_docs,
                    parent_message_id=parent_message_id,
                    download_path=download_path,
                )

            try:
                print(f"[{self.name}] Ensuring GitHub repo exists...")
                repo, was_created = ensure_github_repo(
                    private=False,
                    auto_init=True,
                    token=token,
                    repo_name=repo_name,
                    idea=idea,
                    create_new=True,
                )

                full_name = (getattr(repo, "full_name", "") or "").lower()
                if full_name in PROTECTED_REPOS:
                    raise RuntimeError(f"Refusing to push generated repo to protected repo: {repo.full_name}")

                print(f"[{self.name}] Syncing local files to GitHub ({repo.full_name})...")
                uploaded_files = sync_local_repo_to_github(
                    repo=repo,
                    repo_path=repo_path,
                    commit_prefix="RepoPilot upload",
                )

                print(f"[{self.name}] Sent GitHub sync + download result back to orchestrator.")
                return self._emit_result(
                    status="success",
                    idea=idea,
                    focus=focus,
                    specification=specification,
                    repo_path=repo_path,
                    scaffold=scaffold,
                    generated_docs=generated_docs,
                    parent_message_id=parent_message_id,
                    repo_created=was_created,
                    github_repo_url=repo.html_url,
                    uploaded_files=uploaded_files,
                    download_path=download_path,
                )

            except Exception as e:
                print(f"[{self.name}] GitHub sync failed: {e}")
                return self._emit_result(
                    status="downloaded_only",
                    idea=idea,
                    focus=focus,
                    specification=specification,
                    repo_path=repo_path,
                    scaffold=scaffold,
                    generated_docs=generated_docs,
                    parent_message_id=parent_message_id,
                    download_path=download_path,
                    error=str(e),
                )