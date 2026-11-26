# Ark Job Discovery MCP — MVP 1

A separate MCP server for job discovery. It does not modify the Ark frontend/backend.

## Tools
- `search_jobs(search_term, category?, limit?)` — searches Remotive's public remote-jobs endpoint.
- `get_job_details(job_id)` — returns details for a result cached during the current server session.
- `rank_jobs(profile_text, job_ids)` — baseline keyword-overlap ranking, not an AI assessment.

## Setup (Windows PowerShell)
```powershell
cd ark_job_mcp
py -m venv .venv
.venv\Scripts\Activate.ps1
pip install -r requirements.txt
python server.py
```

This starts the MCP server using stdio. Configure your MCP host/client to launch `python server.py` in this directory.

## Limitations / next steps
- Provider currently returns remote listings from Remotive only; availability and provider terms may change.
- Search does not claim to cover all job boards or internships.
- Ranking is a transparent keyword-overlap baseline; we should replace it with profile-aware scoring after we define the Ark profile schema.
- Application submission is NOT implemented. Next milestone is supported application workflows with review/confirmation before submission.
