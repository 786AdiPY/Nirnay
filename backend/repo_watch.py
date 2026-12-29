"""Watch the pipeline code repository (read-only) and link commits that name an incident id to that incident.

Engineers fix pipelines outside NIRNAY. When a commit message on the watched branch contains an incident id, the commit is
recorded in that incident's history and in the audit log. It proves that code changed, not that the incident is resolved:
the result still comes from the person who reports the fix outcome.
"""
from __future__ import annotations

import os
import re
import threading
from datetime import datetime, timedelta, timezone
from typing import Any, Optional
from urllib.parse import quote

import httpx

from backend.guardrails import redact_sensitive_text
from backend.models import ApprovalDecisionType, ConnectorConfig, FixCommit, IncidentRecord, utc_now_iso

GITHUB_API = "https://api.github.com"
CONNECTOR_ID = "conn-github"
MAX_PAGES = 3  # 100 commits each, newest first
_REPO = re.compile(r"^[A-Za-z0-9][A-Za-z0-9-]{0,38}/[A-Za-z0-9._-]{1,100}$")
_BRANCH = re.compile(r"^[A-Za-z0-9][A-Za-z0-9._/-]{0,199}$")


class RepoError(Exception):
    """A repository problem worded for the person who configures it."""


def normalize_repo(value: str) -> str:
    """'https://github.com/owner/name.git' or 'owner/name' -> 'owner/name'."""
    v = re.sub(r"^(https?://)?(www\.)?github\.com/|^git@github\.com:", "", value.strip(), flags=re.IGNORECASE).strip("/")
    v = v[:-4] if v.lower().endswith(".git") else v
    if not _REPO.match(v) or v.split("/")[1] in {".", ".."}:
        raise RepoError("Enter the repository as owner/name, or paste its GitHub URL.")
    return v


def repo_settings(conn: Optional[ConnectorConfig]) -> tuple[str, str]:
    """(repository, branch): the value saved in the app first, then the environment. ('', '') when nothing is set."""
    meta = conn.metadata if conn else {}
    repo, branch = str(meta.get("pipeline_repo") or ""), str(meta.get("pipeline_branch") or "")
    if not repo:
        repo, branch = os.getenv("NIRNAY_PIPELINE_REPO") or "", os.getenv("NIRNAY_PIPELINE_BRANCH") or ""
    if not repo.strip():
        return "", ""
    return normalize_repo(repo), branch.strip()


def _token() -> str:
    return (os.getenv("GITHUB_TOKEN") or os.getenv("GH_TOKEN") or "").strip()


def credential_hint() -> str:
    return "GITHUB_TOKEN=[REDACTED:ENV_SET]" if _token() else "No token (public repositories only)"


def poll_seconds() -> int:
    return 120 if _token() else 300  # GitHub allows 60 requests an hour without a token


def github_get(path: str, params: Optional[dict[str, Any]] = None) -> Any:
    headers = {"Accept": "application/vnd.github+json", "User-Agent": "NIRNAY-ReadOnly"}
    if _token():
        headers["Authorization"] = f"Bearer {_token()}"
    try:
        r = httpx.get(f"{GITHUB_API}{path}", params=params, headers=headers, timeout=10)
    except httpx.HTTPError as exc:
        raise RepoError(f"GitHub could not be reached ({type(exc).__name__}).") from exc
    if r.status_code == 200:
        return r.json()
    if r.status_code == 401:
        raise RepoError("GitHub rejected the token. Check GITHUB_TOKEN on the server.")
    if r.status_code == 429 or (r.status_code == 403 and r.headers.get("x-ratelimit-remaining") == "0"):
        raise RepoError("GitHub's request limit is used up for now. Setting GITHUB_TOKEN on the server raises it.")
    if r.status_code in (403, 404):
        raise RepoError("Repository or branch not found. If it is private, set a read-only GITHUB_TOKEN on the server.")
    if r.status_code == 409:
        return []  # empty repository
    raise RepoError(f"GitHub answered with status {r.status_code}.")


def check_repo(repo: str, branch: str = "") -> str:
    """Confirm the repository and branch can be read. Returns the branch to watch (the default one when none is given)."""
    if branch and not _BRANCH.match(branch):
        raise RepoError("That is not a valid branch name.")
    info = github_get(f"/repos/{repo}")
    if not branch:
        return str(info.get("default_branch") or "main")
    github_get(f"/repos/{repo}/branches/{quote(branch, safe='')}")
    return branch


def fetch_commits(repo: str, branch: str, since: str) -> list[dict[str, Any]]:
    out: list[dict[str, Any]] = []
    for page in range(1, MAX_PAGES + 1):
        params: dict[str, Any] = {"since": since, "per_page": 100, "page": page}
        if branch:
            params["sha"] = branch
        batch = github_get(f"/repos/{repo}/commits", params)
        out += batch
        if len(batch) < 100:
            break
    return out


def parse_ts(v: str) -> Optional[datetime]:
    try:
        d = datetime.fromisoformat(str(v).replace("Z", "+00:00"))
    except ValueError:
        return None
    return d if d.tzinfo else d.replace(tzinfo=timezone.utc)


def look_back_from(incidents: list[IncidentRecord]) -> str:
    """No commit can name an incident before it exists; one day of slack covers clock differences."""
    days = [d for d in (parse_ts(i.created_at) for i in incidents) if d]
    start = (min(days) if days else datetime.now(timezone.utc)) - timedelta(days=1)
    return start.astimezone(timezone.utc).strftime("%Y-%m-%dT%H:%M:%SZ")


def names_incident(message: str, incident_id: str) -> bool:
    """Whole-id match: INC-2027-018 must not match a commit about INC-2027-018-5362."""
    return re.search(rf"(?<![A-Za-z0-9-]){re.escape(incident_id)}(?![A-Za-z0-9]|-[A-Za-z0-9])", message, re.IGNORECASE) is not None


def to_fix_commit(raw: dict[str, Any], incident: IncidentRecord, repo: str, branch: str) -> FixCommit:
    commit = raw.get("commit") or {}
    message = str(commit.get("message") or "")
    committed_at = str((commit.get("committer") or {}).get("date") or "")
    when = parse_ts(committed_at)
    approvals = [parse_ts(d.timestamp) for d in incident.decisions if d.decision == ApprovalDecisionType.APPROVE]
    headline = redact_sensitive_text((message.splitlines() or [""])[0])[0]
    sha = str(raw.get("sha") or "")
    return FixCommit(
        sha=sha,
        url=f"https://github.com/{repo}/commit/{sha}",
        message=headline[:200],
        author=str((raw.get("author") or {}).get("login") or (commit.get("author") or {}).get("name") or "unknown")[:80],
        committed_at=committed_at,
        detected_at=utc_now_iso(),
        repository=repo,
        branch=branch,
        is_revert=message.lower().startswith("revert"),
        after_approval=bool(when and any(a and a.replace(microsecond=0) <= when for a in approvals)),
    )


def start_watcher(store: Any) -> threading.Event:
    """Poll in the background while the server runs. Set the returned event to stop."""
    stop = threading.Event()

    def loop() -> None:
        while not stop.wait(5 if not getattr(store, "repo_checked_once", False) else poll_seconds()):
            store.repo_checked_once = True
            try:
                store.sync_fix_commits()
            except Exception:
                pass  # the reason is on the connector; the next round tries again

    threading.Thread(target=loop, name="nirnay-repo-watch", daemon=True).start()
    return stop
