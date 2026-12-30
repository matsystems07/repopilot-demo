import os
import re
import uuid
from typing import Optional

from dotenv import load_dotenv
from groq import Groq
from github import Github
from github.GithubException import UnknownObjectException, GithubException
import openai


load_dotenv()


def get_env_variable(name: str, default: Optional[str] = None) -> Optional[str]:
    return os.getenv(name, default)


# =========================
# LLM HELPERS
# =========================

def get_groq_client() -> Groq:
    api_key = os.getenv("GROQ_API_KEY")
    if not api_key:
        raise ValueError("GROQ_API_KEY is missing in environment.")
    return Groq(api_key=api_key)


def call_openai_llm(
    system_prompt: str,
    user_prompt: str,
    model: str = "gpt-4o-mini"
) -> str:
    api_key = os.getenv("OPENAI_API_KEY")
    if not api_key:
        raise ValueError("OPENAI_API_KEY is missing in environment.")

    client = openai.OpenAI(api_key=api_key)
    combined_prompt = f"""System instruction:
{system_prompt}

User request:
{user_prompt}
"""

    response = client.chat.completions.create(
        model=model,
        messages=[{"role": "user", "content": combined_prompt}],
        temperature=0.3,
        max_tokens=1024,
    )
    return response.choices[0].message.content.strip()


def call_groq_llm(
    system_prompt: str,
    user_prompt: str,
    model: str = "llama-3.3-70b-versatile"
) -> str:
    try:
        client = get_groq_client()
        completion = client.chat.completions.create(
            model=model,
            messages=[
                {"role": "system", "content": system_prompt},
                {"role": "user", "content": user_prompt},
            ],
            temperature=0.3,
            max_completion_tokens=1024,
        )
        return completion.choices[0].message.content.strip()

    except Exception as groq_error:
        print(f"[tools] Groq failed, trying OpenAI fallback: {groq_error}")

        try:
            return call_openai_llm(
                system_prompt=system_prompt,
                user_prompt=user_prompt
            )
        except Exception as openai_error:
            print(f"[tools] OpenAI fallback also failed: {openai_error}")
            raise RuntimeError(
                f"Both Groq and OpenAI failed. Groq error: {groq_error} | OpenAI error: {openai_error}"
            )


# =========================
# GITHUB HELPERS
# =========================

def _resolve_github_token(token: Optional[str] = None) -> str:
    resolved = token or os.getenv("GITHUB_TOKEN")
    if not resolved:
        raise ValueError("GITHUB_TOKEN is missing in environment.")
    return resolved


def github_env_ready(token: Optional[str] = None) -> bool:
    resolved = token or os.getenv("GITHUB_TOKEN")
    return bool(resolved)


def get_github_client(token: Optional[str] = None) -> Github:
    return Github(_resolve_github_token(token))


def get_github_repo(token: Optional[str] = None, repo_name: Optional[str] = None):
    github_client = get_github_client(token)
    gh_user = github_client.get_user()
    target_repo = repo_name or os.getenv("GITHUB_REPO_NAME") or "repopilot-demo"
    return github_client.get_repo(f"{gh_user.login}/{target_repo}")


def _build_unique_repo_name(repo_name: Optional[str] = None, idea: Optional[str] = None) -> str:
    if repo_name and repo_name.strip():
        cleaned = re.sub(r"[^a-z0-9-]+", "-", repo_name.strip().lower()).strip("-")
        cleaned = re.sub(r"-{2,}", "-", cleaned)[:90].strip("-")
        if cleaned:
            return cleaned

    base = re.sub(r"[^a-z0-9-]+", "-", (idea or "repopilot-project").lower()).strip("-")
    base = re.sub(r"-{2,}", "-", base)[:60].strip("-") or "repopilot-project"
    suffix = uuid.uuid4().hex[:6]
    return f"{base}-{suffix}"


def ensure_github_repo(
    private: bool = False,
    auto_init: bool = False,
    token: Optional[str] = None,
    repo_name: Optional[str] = None,
    idea: Optional[str] = None,
    create_new: bool = True,
):
    github_client = get_github_client(token)
    gh_user = github_client.get_user()

    # Always scope to the token owner's account so OAuth users never push to GITHUB_OWNER
    target_owner = gh_user.login
    target_repo_name = _build_unique_repo_name(repo_name=repo_name, idea=idea)

    if not create_new:
        try:
            repo = github_client.get_repo(f"{target_owner}/{target_repo_name}")
            return repo, False
        except UnknownObjectException:
            pass
        except GithubException as e:
            if e.status != 404:
                raise

    candidate = target_repo_name
    for _ in range(3):
        try:
            github_client.get_repo(f"{target_owner}/{candidate}")
            candidate = f"{target_repo_name[:80].rstrip('-')}-{uuid.uuid4().hex[:5]}"
        except UnknownObjectException:
            break
        except GithubException as e:
            if e.status == 404:
                break
            raise

    repo = gh_user.create_repo(
        name=candidate,
        private=private,
        auto_init=auto_init,
    )
    return repo, True


def upsert_file_to_github(repo, path_in_repo: str, content: str, commit_message: str):
    try:
        existing = repo.get_contents(path_in_repo)
        result = repo.update_file(
            path=path_in_repo,
            message=commit_message,
            content=content,
            sha=existing.sha
        )
        return {
            "path": path_in_repo,
            "action": "updated",
            "commit_sha": result["commit"].sha
        }

    except UnknownObjectException:
        result = repo.create_file(
            path=path_in_repo,
            message=commit_message,
            content=content
        )
        return {
            "path": path_in_repo,
            "action": "created",
            "commit_sha": result["commit"].sha
        }

    except GithubException as e:
        error_text = str(e)

        if "This repository is empty" in error_text:
            result = repo.create_file(
                path=path_in_repo,
                message=commit_message,
                content=content
            )
            return {
                "path": path_in_repo,
                "action": "created",
                "commit_sha": result["commit"].sha
            }

        raise


def sync_local_folder_to_github(repo, local_folder: str, commit_prefix: str = "Sync"):
    uploaded_files = []

    for root, _, files in os.walk(local_folder):
        for file_name in files:
            full_path = os.path.join(root, file_name)
            relative_path = os.path.relpath(full_path, local_folder).replace("\\", "/")

            with open(full_path, "r", encoding="utf-8") as f:
                content = f.read()

            result = upsert_file_to_github(
                repo=repo,
                path_in_repo=relative_path,
                content=content,
                commit_message=f"{commit_prefix} {relative_path}"
            )
            uploaded_files.append(result)

    return uploaded_files


def sync_local_repo_to_github(repo, repo_path=None, local_folder=None, commit_prefix: str = "Sync"):
    folder = repo_path or local_folder
    if not folder:
        raise ValueError("repo_path or local_folder must be provided.")
    return sync_local_folder_to_github(repo, folder, commit_prefix=commit_prefix)


def create_github_issue(repo, title: str, body: str):
    issue = repo.create_issue(title=title, body=body)
    return {
        "title": issue.title,
        "number": issue.number,
        "url": issue.html_url
    }