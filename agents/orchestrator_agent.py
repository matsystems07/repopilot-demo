from copy import deepcopy
from typing import Any, Dict, Optional

from models import make_message


class OrchestratorAgent:
    def __init__(self, bus):
        self.name = "orchestrator"
        self.bus = bus
        # Keyed by run_id so concurrent jobs do not overwrite each other
        self.runs: Dict[str, Dict[str, Any]] = {}

    def _sender(self, message: dict) -> str:
        return message.get("fromagent") or message.get("from_agent") or ""

    def _msg_id(self, message: dict) -> Optional[str]:
        return message.get("messageid") or message.get("message_id")

    def _run_key(self, message: dict, payload: dict) -> str:
        return (
            payload.get("run_id")
            or payload.get("job_id")
            or message.get("parentmessageid")
            or message.get("parent_message_id")
            or self._msg_id(message)
            or "default"
        )

    def _base_payload(self, state: Dict[str, Any], payload: Dict[str, Any]) -> Dict[str, Any]:
        out: Dict[str, Any] = {
            "run_id": state["run_id"],
            "idea": payload.get("idea") or state.get("idea", ""),
            "output_dir": payload.get("output_dir") or state.get("output_dir", ""),
            "repo_name": payload.get("repo_name") if payload.get("repo_name") is not None else state.get("repo_name"),
            "target_owner": payload.get("target_owner") or state.get("target_owner"),
            "create_new": payload.get("create_new") if "create_new" in payload else state.get("create_new", False),
            "push_to_github": payload.get("push_to_github") if "push_to_github" in payload else state.get("push_to_github", True),
        }
        # Pass OAuth user token / lookup ID through to downstream agents (especially github_repo)
        token = (
            payload.get("github_token")
            or payload.get("github_access_token")
            or payload.get("oauth_token")
            or state.get("github_token")
        )
        user_id = payload.get("github_user_id") or state.get("github_user_id")
        if token:
            out["github_token"] = token
        if user_id:
            out["github_user_id"] = user_id
        return out

    def process(self, message: dict):
        sender = self._sender(message)
        parent_id = self._msg_id(message)
        payload = message.get("payload") or {}
        run_key = self._run_key(message, payload)

        # Avoid printing raw OAuth tokens in logs
        redacted_payload = {
            k: ("***REDACTED***" if "token" in k.lower() and v else v)
            for k, v in payload.items()
        }
        print(f"\n[{self.name}] Received message from={sender} run_id={run_key} payload={redacted_payload}")

        if sender == "system":
            state = {
                "run_id": run_key,
                "idea": payload.get("idea", ""),
                "output_dir": payload.get("output_dir", ""),
                "repo_name": payload.get("repo_name"),
                "target_owner": payload.get("target_owner"),
                "create_new": bool(payload.get("create_new", False)),
                "push_to_github": bool(payload.get("push_to_github", True)),
                "github_token": (
                    payload.get("github_token")
                    or payload.get("github_access_token")
                    or payload.get("oauth_token")
                ),
                "github_user_id": payload.get("github_user_id"),
                "revision_round": 0,
                "github_pushed_revision": False,
            }
            self.runs[run_key] = state

            spec_payload = self._base_payload(state, payload)
            spec_payload["focus"] = (
                payload.get("focus")
                or "Create a structured open-source project specification including "
                "users, problem, core features, repo goals, docs needs, and roadmap inputs."
            )
            self.bus.send(
                make_message(
                    from_agent="orchestrator",
                    to_agent="project_spec",
                    message_type="task",
                    payload=spec_payload,
                    parent_message_id=parent_id,
                )
            )
            return

        state = self.runs.setdefault(run_key, {"run_id": run_key})
        if payload.get("github_token"):
            state["github_token"] = payload["github_token"]
        if payload.get("github_user_id"):
            state["github_user_id"] = payload["github_user_id"]
        if payload.get("repo_name") is not None:
            state["repo_name"] = payload["repo_name"]

        if sender == "project_spec":
            task_payload = self._base_payload(state, payload)
            task_payload.update(
                {
                    "focus": "Generate a starter repository scaffold from the approved project specification.",
                    "specification": deepcopy(payload.get("specification", {})),
                }
            )
            self.bus.send(
                make_message(
                    from_agent="orchestrator",
                    to_agent="code_scaffold",
                    message_type="task",
                    payload=task_payload,
                    parent_message_id=parent_id,
                )
            )

        elif sender == "code_scaffold":
            repo_path = payload.get("repo_path") or payload.get("output_dir") or state.get("output_dir", "")
            state["repo_path"] = repo_path
            task_payload = self._base_payload(state, payload)
            task_payload.update(
                {
                    "focus": "Generate project documentation for the scaffolded repository.",
                    "specification": deepcopy(payload.get("specification", {})),
                    "repo_path": repo_path,
                    "scaffold": deepcopy(payload.get("scaffold", {})),
                    "revision_round": 0,
                }
            )
            self.bus.send(
                make_message(
                    from_agent="orchestrator",
                    to_agent="documentation",
                    message_type="task",
                    payload=task_payload,
                    parent_message_id=parent_id,
                )
            )

        elif sender == "documentation":
            revision_round = int(payload.get("revision_round", state.get("revision_round", 0)))
            state["revision_round"] = revision_round
            repo_path = payload.get("repo_path") or state.get("repo_path") or state.get("output_dir", "")

            if revision_round > 0 and state.get("github_pushed_revision"):
                print("[orchestrator] Revised documentation already pushed to GitHub. Pipeline complete.")
                self.runs.pop(run_key, None)
                return

            task_payload = self._base_payload(state, payload)
            task_payload.update(
                {
                    "focus": "Create or sync the generated repository to GitHub.",
                    "specification": deepcopy(payload.get("specification", {})),
                    "repo_path": repo_path,
                    "scaffold": deepcopy(payload.get("scaffold", {})),
                    "generated_docs": deepcopy(payload.get("generated_docs", {})),
                    "revision_round": revision_round,
                }
            )
            self.bus.send(
                make_message(
                    from_agent="orchestrator",
                    to_agent="github_repo",
                    message_type="task",
                    payload=task_payload,
                    parent_message_id=parent_id,
                )
            )

        elif sender == "github_repo":
            repo_path = payload.get("repo_path") or state.get("repo_path") or state.get("output_dir", "")
            revision_round = int(payload.get("revision_round", state.get("revision_round", 0)))

            if revision_round > 0:
                state["github_pushed_revision"] = True
                print("[orchestrator] Revised documentation pushed to GitHub. Pipeline complete.")
                self.runs.pop(run_key, None)
                return

            task_payload = self._base_payload(state, payload)
            task_payload.update(
                {
                    "focus": "Review generated outputs and propose follow-up issues.",
                    "specification": deepcopy(payload.get("specification", {})),
                    "repo_path": repo_path,
                    "scaffold": deepcopy(payload.get("scaffold", {})),
                    "generated_docs": deepcopy(payload.get("generated_docs", {})),
                    "github_repo_url": payload.get("github_repo_url", ""),
                    "revision_round": revision_round,
                }
            )
            self.bus.send(
                make_message(
                    from_agent="orchestrator",
                    to_agent="issue_feedback",
                    message_type="task",
                    payload=task_payload,
                    parent_message_id=parent_id,
                )
            )

        elif sender == "issue_feedback":
            revision_needed = bool(payload.get("revision_needed", False))
            proposed_issues = payload.get("proposed_issues", [])
            if revision_needed:
                repo_path = payload.get("repo_path") or state.get("repo_path") or state.get("output_dir", "")
                revision_notes = "\n".join(
                    [f"- {i.get('title', '')}: {i.get('body', '')}" for i in proposed_issues]
                )
                state["revision_round"] = 1
                task_payload = self._base_payload(state, payload)
                task_payload.update(
                    {
                        "focus": (
                            "Revise the project documentation based on issue feedback and improve "
                            "clarity, completeness, and contributor readiness."
                        ),
                        "specification": deepcopy(payload.get("specification", {})),
                        "repo_path": repo_path,
                        "scaffold": deepcopy(payload.get("scaffold", {})),
                        "generated_docs": deepcopy(payload.get("generated_docs", {})),
                        "revision_round": 1,
                        "revision_notes": revision_notes,
                    }
                )
                self.bus.send(
                    make_message(
                        from_agent="orchestrator",
                        to_agent="documentation",
                        message_type="task",
                        payload=task_payload,
                        parent_message_id=parent_id,
                    )
                )
            else:
                print("[orchestrator] Pipeline complete.")
                self.runs.pop(run_key, None)

        else:
            print(f"[{self.name}] No handling rule defined for sender: {sender}")