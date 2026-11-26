import asyncio
import os
import httpx
from mcp.server.fastmcp import FastMCP

mcp = FastMCP("Ark Job Discovery")

# --------------------------------------------------
# Load .env without requiring an additional package
# --------------------------------------------------

BASE_DIR = os.path.dirname(os.path.abspath(__file__))
ENV_PATH = os.path.join(BASE_DIR, ".env")

if os.path.exists(ENV_PATH):
    with open(ENV_PATH, "r", encoding="utf-8") as f:
        for line in f:
            line = line.strip()

            if not line or line.startswith("#") or "=" not in line:
                continue

            key, value = line.split("=", 1)
            os.environ.setdefault(key.strip(), value.strip().strip('"').strip("'"))

HIMALAYAS_API_KEY = os.getenv("HIMALAYAS_API_KEY", "")

job_cache = {}

HEADERS = {
    "User-Agent": "Ark-Job-Discovery/1.0"
}


# --------------------------------------------------
# Helpers
# --------------------------------------------------

def extract_jobs(data):
    if isinstance(data, list):
        return data

    if isinstance(data, dict):
        for key in ("jobs", "data", "jobListings", "results"):
            value = data.get(key)

            if isinstance(value, list):
                return value

            if isinstance(value, dict):
                nested = extract_jobs(value)
                if nested:
                    return nested

    return []


def normalize_job(job, source):

    title = (
        job.get("title")
        or job.get("jobTitle")
        or "Untitled"
    )

    company = (
        job.get("companyName")
        or job.get("company_name")
        or job.get("company")
        or "Unknown company"
    )

    location = (
        job.get("location")
        or job.get("jobGeo")
        or job.get("locations")
        or ""
    )

    if isinstance(location, list):
        location = ", ".join(str(x) for x in location)

    description = (
        job.get("description")
        or job.get("description_text")
        or job.get("excerpt")
        or ""
    )

    tags = (
        job.get("tags")
        or job.get("categories")
        or job.get("jobTags")
        or []
    )

    if isinstance(tags, str):
        tags = [tags]

    url = (
        job.get("applicationLink")
        or job.get("url")
        or job.get("job_url")
        or job.get("jobUrl")
        or job.get("application_url")
        or job.get("apply_url")
        or job.get("link")
        or ""
    )

    original_id = str(
        job.get("guid")
        or job.get("id")
        or job.get("slug")
        or url
        or f"{title}-{company}"
    )

    job_id = f"{source}:{original_id}"

    remote = job.get("remote", False)

    if isinstance(remote, str):
        remote = remote.lower() in ("true", "yes", "1")

    if not remote:
        remote_text = str(location).lower()
        remote = "remote" in remote_text

    return {
        "id": job_id,
        "source": source,
        "title": title,
        "company": company,
        "location": location,
        "description": description,
        "tags": tags,
        "url": url,
        "remote": remote,
        "salary": job.get("salary") or "",
        "employment_type": (
            job.get("employmentType")
            or job.get("jobType")
            or job.get("employment_type")
            or job.get("type")
            or ""
        ),
        "posted_at": (
            job.get("pubDate")
            or job.get("createdAt")
            or job.get("date")
            or job.get("created")
            or ""
        ),
    }


# --------------------------------------------------
# Himalayas
# --------------------------------------------------

async def fetch_himalayas(client, keyword=""):

    try:
        headers = {}

        if HIMALAYAS_API_KEY:
            headers["Authorization"] = (
                f"Bearer {HIMALAYAS_API_KEY}"
            )

        endpoint = "https://himalayas.app/jobs/api/search"

        params = {
            "q": keyword,
            "page": 1
        }

        if not keyword:
            endpoint = "https://himalayas.app/jobs/api"
            params = {"limit": 20}

        response = await client.get(
            endpoint,
            params=params,
            headers=headers,
            timeout=20
        )

        response.raise_for_status()

        jobs = extract_jobs(response.json())

        return [
            normalize_job(job, "himalayas")
            for job in jobs
        ]

    except Exception as e:
        print(f"Himalayas error: {e}")
        return []


# --------------------------------------------------
# Jobicy
# --------------------------------------------------

async def fetch_jobicy(client):

    try:
        response = await client.get(
            "https://jobicy.com/api/v2/remote-jobs",
            params={"count": 50},
            timeout=20
        )

        response.raise_for_status()

        jobs = extract_jobs(response.json())

        return [
            normalize_job(job, "jobicy")
            for job in jobs
        ]

    except Exception as e:
        print(f"Jobicy error: {e}")
        return []


# --------------------------------------------------
# Arbeitnow
# --------------------------------------------------

async def fetch_arbeitnow(client):

    try:
        response = await client.get(
            "https://www.arbeitnow.com/api/job-board-api",
            params={"page": 1},
            timeout=20
        )

        response.raise_for_status()

        jobs = extract_jobs(response.json())

        return [
            normalize_job(job, "arbeitnow")
            for job in jobs
        ]

    except Exception as e:
        print(f"Arbeitnow error: {e}")
        return []


# --------------------------------------------------
# Fetch all sources
# --------------------------------------------------

async def fetch_all_sources(keyword=""):

    async with httpx.AsyncClient(headers=HEADERS) as client:

        results = await asyncio.gather(
            fetch_himalayas(client, keyword),
            fetch_jobicy(client),
            fetch_arbeitnow(client)
        )

    combined = []

    for source_jobs in results:
        combined.extend(source_jobs)

    return combined


# --------------------------------------------------
# Search jobs
# --------------------------------------------------

@mcp.tool()
async def search_jobs(
    keyword: str = "",
    location: str = "",
    remote_only: bool = False,
    limit: int = 20
) -> dict:
    """
    Search jobs across Himalayas, Jobicy and Arbeitnow.

    Args:
        keyword: Job title, skill or keyword.
        location: Preferred location.
        remote_only: Only return remote jobs.
        limit: Maximum results to return.
    """

    jobs = await fetch_all_sources(keyword)

    for job in jobs:
        job_cache[job["id"]] = job

    keyword_lower = keyword.lower().strip()
    location_lower = location.lower().strip()

    filtered = []

    for job in jobs:

        searchable = " ".join([
            job["title"],
            job["company"],
            job["description"],
            str(job["tags"]),
            str(job["location"])
        ]).lower()

        # Keyword matching
        if keyword_lower:

            keyword_words = keyword_lower.split()

            if not all(word in searchable for word in keyword_words):
                continue

        # Location matching
        if location_lower:

            loc_text = str(job["location"]).lower()

            if location_lower not in loc_text:
                continue

        # Remote filter
        if remote_only:

            remote_text = (
                str(job["remote"]).lower()
                + " "
                + str(job["location"]).lower()
                + " "
                + str(job["tags"]).lower()
            )

            if "remote" not in remote_text and job["remote"] is not True:
                continue

        filtered.append(job)

    # Deduplication
    unique_jobs = []
    seen = set()

    for job in filtered:

        key = (
            job["title"].strip().lower(),
            job["company"].strip().lower()
        )

        if key not in seen:
            seen.add(key)
            unique_jobs.append(job)

    limit = max(1, min(limit, 100))

    results = unique_jobs[:limit]

    source_counts = {}

    for job in results:
        source_counts[job["source"]] = (
            source_counts.get(job["source"], 0) + 1
        )

    return {
        "total_found": len(unique_jobs),
        "returned": len(results),
        "source_counts": source_counts,
        "jobs": results
    }


# --------------------------------------------------
# Get job details
# --------------------------------------------------

@mcp.tool()
async def get_job_details(job_id: str) -> dict:
    """
    Retrieve a job using its ID from a previous search.

    Args:
        job_id: Exact job ID returned by search_jobs.
    """

    job = job_cache.get(job_id)

    if not job:
        return {
            "error": "Job not found. Search for jobs first."
        }

    return job


# --------------------------------------------------
# Rank jobs
# --------------------------------------------------

@mcp.tool()
async def rank_jobs(
    job_ids: list[str],
    skills: list[str],
    preferences: list[str] | None = None
) -> list[dict]:
    """
    Rank jobs against candidate skills and preferences.

    Args:
        job_ids: List of job IDs.
        skills: Candidate skills.
        preferences: Optional preference keywords.
    """

    preferences = preferences or []

    skills_lower = [
        skill.lower() for skill in skills
    ]

    preferences_lower = [
        pref.lower() for pref in preferences
    ]

    ranked = []

    for job_id in job_ids:

        job = job_cache.get(job_id)

        if not job:
            continue

        text_to_match = (
            job["title"]
            + " "
            + job["description"]
            + " "
            + str(job["tags"])
            + " "
            + job["company"]
        ).lower()

        matched_skills = [
            skill for skill in skills_lower
            if skill in text_to_match
        ]

        matched_preferences = [
            pref for pref in preferences_lower
            if pref in text_to_match
        ]

        skill_score = (
            len(matched_skills) / len(skills_lower) * 70
            if skills_lower else 0
        )

        preference_score = (
            len(matched_preferences) / len(preferences_lower) * 30
            if preferences_lower else 0
        )

        score = round(
            skill_score + preference_score, 2
        )

        ranked.append({
            "job_id": job_id,
            "title": job["title"],
            "company": job["company"],
            "source": job["source"],
            "match_score": score,
            "matched_skills": matched_skills,
            "matched_preferences": matched_preferences,
            "url": job["url"]
        })

    ranked.sort(
        key=lambda x: x["match_score"],
        reverse=True
    )

    return ranked


# --------------------------------------------------
# Start MCP server
# --------------------------------------------------

if __name__ == "__main__":
    mcp.run(transport="stdio")