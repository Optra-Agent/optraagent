#!/usr/bin/env python3
"""
OPTRA Core — Server-side Harmonic Aristotle SDK Runner (aristotlelib==3.4.0)

Reads JSON command from stdin, executes against official aristotlelib async APIs,
and writes normalized JSON to stdout. Never prints or logs ARISTOTLE_API_KEY.
"""

import asyncio
import json
import os
import sys
from pathlib import Path
from typing import Any


def redact_secrets(text: str) -> str:
    api_key = os.environ.get("ARISTOTLE_API_KEY", "").strip()
    if api_key and api_key in text:
        text = text.replace(api_key, "[REDACTED]")
    return text


def ensure_api_key() -> str:
    key = os.environ.get("ARISTOTLE_API_KEY", "").strip()
    if not key:
        raise RuntimeError("ARISTOTLE_API_KEY_MISSING: Server-side ARISTOTLE_API_KEY is not configured.")
    return key


def normalize_declaration_status(status_val: Any, failure_reason_val: Any) -> str:
    name = getattr(status_val, "name", str(status_val)).upper()
    if "PROVED" in name:
        return "PROVED"
    if "REFUTED" in name:
        return "REFUTED"
    if "IN_PROGRESS" in name:
        return "IN_PROGRESS"
    if "FAILED" in name or "REMOVED" in name:
        reason_name = getattr(failure_reason_val, "name", str(failure_reason_val)).upper()
        if "OUT_OF_BUDGET" in reason_name or "INCOMPLETE" in reason_name or "CANCELED" in reason_name:
            return "UNRESOLVED"
        return "ERROR"
    return "UNRESOLVED"


def serialize_declaration(decl: Any) -> dict[str, Any]:
    status_norm = normalize_declaration_status(decl.status, getattr(decl, "failure_reason", None))
    evidence_name = getattr(decl.evidence, "name", str(decl.evidence))
    failure_name = getattr(decl.failure_reason, "name", str(decl.failure_reason))
    counterexample = None
    if status_norm == "REFUTED" or decl.evidence_message or (decl.artifact_paths and len(decl.artifact_paths) > 0):
        counterexample = {
            "summary": decl.evidence_message or f"Evidence: {evidence_name}",
            "artifactRef": decl.artifact_paths[0] if decl.artifact_paths else None,
            "artifactPaths": list(decl.artifact_paths or []),
            "evidenceType": evidence_name,
        }
    return {
        "declarationId": str(decl.declaration_id),
        "name": decl.name,
        "status": status_norm,
        "rawStatus": getattr(decl.status, "name", str(decl.status)),
        "failureReason": failure_name,
        "description": decl.description,
        "sourceFile": decl.source_file,
        "sourceLine": decl.source_line,
        "counterexample": counterexample,
        "evidenceRefs": list(decl.artifact_paths or []),
    }


def serialize_task(task: Any, web_url: str | None = None) -> dict[str, Any]:
    return {
        "projectId": str(task.project_id),
        "runId": str(task.agent_task_id),
        "status": getattr(task.status, "name", str(task.status)),
        "percentComplete": task.percent_complete,
        "budgetFailureReason": task.budget_failure_reason,
        "outputSummary": task.output_summary,
        "createdAt": task.created_at.isoformat() if task.created_at else None,
        "startedAt": task.started_at.isoformat() if task.started_at else None,
        "lastUpdatedAt": task.last_updated_at.isoformat() if task.last_updated_at else None,
        "webUrl": web_url,
    }


async def handle_command(payload: dict[str, Any]) -> dict[str, Any]:
    ensure_api_key()
    from aristotlelib import AgentTask, Project, declaration

    cmd = payload.get("command")

    if cmd == "health":
        projects, _ = await Project.list_projects(limit=1)
        return {
            "ok": True,
            "authenticated": True,
            "sdk": "aristotlelib==3.4.0",
            "projectCountSampled": len(projects),
        }

    if cmd == "create_project":
        prompt = str(payload["prompt"])
        project_dir = Path(str(payload["projectDir"]))
        name = payload.get("name")
        if not project_dir.exists():
            raise FileNotFoundError(f"Project directory not found: {project_dir}")

        # Project.create_from_directory creates the project AND starts the initial AgentTask.
        # Do NOT call project.ask() immediately after, to avoid duplicate paid runs.
        project = await Project.create_from_directory(
            prompt=prompt,
            project_dir=project_dir,
            name=name[:200] if isinstance(name, str) else None,
            include_ignored=False,
        )
        tasks, _ = await project.get_tasks(limit=1, newest_first=True)
        initial_task = tasks[0] if tasks else None
        return {
            "ok": True,
            "projectId": str(project.project_id),
            "webUrl": project.web_url(),
            "run": serialize_task(initial_task, project.web_url()) if initial_task else None,
        }

    if cmd == "start_run":
        project_id = str(payload["projectId"])
        prompt = str(payload["prompt"])
        project_dir = payload.get("projectDir")
        project = await Project.from_id(project_id)
        task = await project.ask(
            prompt=prompt,
            project_dir=Path(project_dir) if project_dir else None,
            send_folder=bool(project_dir),
        )
        return {
            "ok": True,
            "projectId": str(project.project_id),
            "webUrl": project.web_url(),
            "run": serialize_task(task, project.web_url()),
        }

    if cmd == "get_run":
        project_id = str(payload["projectId"])
        run_id = str(payload["runId"])
        project = await Project.from_id(project_id)
        task = await AgentTask.from_id(project_id=project_id, agent_task_id=run_id)
        decls = await project.get_declarations(declaration_type=declaration.DeclarationType.PROPERTY)
        return {
            "ok": True,
            "projectId": str(project.project_id),
            "webUrl": project.web_url(),
            "run": serialize_task(task, project.web_url()),
            "properties": [serialize_declaration(d) for d in decls],
        }

    if cmd == "cancel_run":
        project_id = str(payload["projectId"])
        run_id = str(payload["runId"])
        task = await AgentTask.from_id(project_id=project_id, agent_task_id=run_id)
        await task.cancel()
        return {"ok": True, "canceled": True, "runId": run_id}

    raise ValueError(f"Unknown command: {cmd}")


def main() -> int:
    try:
        raw = sys.stdin.read()
        payload = json.loads(raw) if raw.strip() else {}
        result = asyncio.run(handle_command(payload))
        sys.stdout.write(json.dumps(result))
        return 0
    except Exception as exc:
        msg = redact_secrets(f"{type(exc).__name__}: {exc}")
        sys.stdout.write(json.dumps({"ok": False, "error": msg}))
        return 1


if __name__ == "__main__":
    raise SystemExit(main())
