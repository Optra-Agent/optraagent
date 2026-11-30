# Aristotle Provider Verification Summary

Verified against official Harmonic Aristotle documentation and `aristotlelib==3.4.0` installed in `.venv-aristotle`.

## Verified SDK & Endpoints

- **Pinned SDK**: `aristotlelib==3.4.0` (requires Python >= 3.10; verified on Python 3.12.16)
- **Web / API Endpoint**: `https://aristotle.harmonic.fun`
- **Project-Level MCP Endpoint**: `https://aristotle.harmonic.fun/mcp` (configured in `.mcp.json` using `${ARISTOTLE_API_KEY}`)
- **Authentication**: Server-side `ARISTOTLE_API_KEY` environment variable. Never committed or exposed to clients.

## Verified `aristotlelib` Lifecycle & Schemas

1. **Project Creation**: `Project.create_from_directory(prompt, project_dir, name=...)` creates the project AND automatically starts the initial `AgentTask`. Do not immediately call `project.ask()` after `Project.create_from_directory`, as that would create a duplicate paid run.
2. **Task Polling**: `AgentTask.from_id(project_id, agent_task_id)` exposes `status` (`QUEUED`, `IN_PROGRESS`, `COMPLETE`, `COMPLETE_WITH_ERRORS`, `OUT_OF_BUDGET`, `FAILED`, `CANCELED`), `percent_complete`, `budget_failure_reason`, and `output_summary`.
3. **Property-Level Results**: `project.get_declarations(declaration_type=DeclarationType.PROPERTY)` returns `Declaration` records with:
   - `status`: `UNKNOWN`, `IN_PROGRESS`, `REFUTED`, `PROVED`, `REMOVED`, `FAILED`
   - `failure_reason`: `OUT_OF_BUDGET`, `SYSTEM_ERROR`, `PROOF_CHECK_FAILED`, `INCOMPLETE`, `CANCELED`
   - `evidence`: `UNKNOWN`, `COUNTEREXAMPLE`, `NEGATION_PROVED`, `BOTH`
   - `evidence_message`, `artifact_paths`, `source_file`, `source_line`
4. **CI Integration**: `aristotle ci` reads `[requested_properties.*]` from `aristotle.toml` and uses `ARISTOTLE_API_KEY` from CI secrets.

## Data Handling & Terms

- Per `https://www.harmonic.fun/legal/terms/`, Harmonic operates on a credit/usage tier and Customer Data submitted to the cloud API is processed by Harmonic to operate and improve the service.
- OPTRA's `aristotle-bundle` / `verification-kernels/` contains only minimal deterministic boundary logic (P1–P5) and specifications—zero wallet seeds, `.env` secrets, API keys, or proprietary alpha/strategy recipes.
