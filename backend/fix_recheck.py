"""After an approved fix is committed: wait for CI, let it settle, then check whether the incident is really fixed.

Three independent signals, and the verdict is code, not a model's opinion:
  1. the commit's own CI checks on GitHub,
  2. the same issue alerting again after CI finished,
  3. one model call that reads the commit's diff: does it remove the diagnosed cause, and could it break something else?

RESOLVED needs all three, and PARTIALLY_RESOLVED means the cause is gone but damage from the incident still needs cleaning up. A failed check or a repeat alert means NOT_RESOLVED. Anything uncertain goes to a person.
NIRNAY still changes nothing: it reads GitHub and its own records.
"""
from __future__ import annotations

import os
from datetime import datetime, timedelta, timezone
from typing import Any, Optional

from backend import repo_watch
from backend.guardrails import detect_prompt_injection, redact_sensitive_text
from backend.models import FixCommit, FixRecheck, IncidentRecord, PlatformConfig, utc_now_iso

FAILED = {"failure", "timed_out", "cancelled", "action_required", "startup_failure", "error"}
MAX_DIFF = 12000
MAX_ATTEMPTS = 3

PROMPT = (
    "You are FixRecheckAgent in NIRNAY, a strictly READ-ONLY incident advisor. An engineer committed a fix for `incident`. "
    "Read `commit.diff` and judge two things from the diff itself, never from the commit message:\n"
    "1. cause_addressed: does the change remove the diagnosed root cause, so the same incident cannot happen again the same way? "
    "YES only when the diff shows it; PARTLY when it treats the symptom or covers some paths; NO when it is unrelated; UNKNOWN when "
    "the diff is not enough to tell.\n"
    "2. regression_risk: could this change break something else (other callers, data already loaded, retries, schema, performance)? "
    "HIGH only for a concrete problem visible in the diff. Name each problem in `regressions`; leave it empty when there is none.\n"
    "Damage the incident already did that this commit does not repair, such as wrong rows still in a table, belongs in `follow_up`, "
    "not in `regressions`. Leave `follow_up` empty when no such damage is left; never list general advice there.\n"
    'Return JSON: {"cause_addressed": "YES"|"PARTLY"|"NO"|"UNKNOWN", "regression_risk": "LOW"|"MEDIUM"|"HIGH", '
    '"summary": one sentence, "regressions": [at most 3 short sentences], "follow_up": [at most 2 short sentences]}'
)


def settle_minutes() -> float:
    try:
        return max(0.0, float(os.getenv("NIRNAY_RECHECK_MINUTES") or 10))
    except ValueError:
        return 10.0


def read_ci(repo: str, sha: str) -> dict[str, Any]:
    """The commit's GitHub check runs plus the older commit statuses, reduced to PENDING | PASSED | FAILED | NONE."""
    runs = (github(f"/repos/{repo}/commits/{sha}/check-runs", {"per_page": 100}) or {}).get("check_runs") or []
    statuses = (github(f"/repos/{repo}/commits/{sha}/status") or {}).get("statuses") or []
    checks, ends, pending = [], [], False
    for r in runs:
        done = r.get("status") == "completed"
        pending |= not done
        checks.append(f"{str(r.get('name') or 'check')[:60]}: {(r.get('conclusion') or 'unknown') if done else 'running'}")
        ends.append(str(r.get("completed_at") or ""))
    for s in statuses:
        pending |= s.get("state") == "pending"
        checks.append(f"{str(s.get('context') or 'status')[:60]}: {s.get('state')}")
        ends.append(str(s.get("updated_at") or ""))
    results = [c.rsplit(": ", 1)[1] for c in checks]
    state = "NONE" if not checks else "FAILED" if any(r in FAILED for r in results) else "PENDING" if pending else "PASSED"
    if state == "PASSED" and "success" not in results:
        state = "NONE"  # everything was skipped, so nothing was actually tested
    return {"state": state, "checks": checks[:12], "finished_at": max([e for e in ends if e], default="")}


def github(path: str, params: Optional[dict[str, Any]] = None) -> Any:
    return repo_watch.github_get(path, params)


def read_diff(repo: str, sha: str) -> tuple[str, bool]:
    """(diff text, complete). Not complete when GitHub or the size limit left part of it out."""
    files = (github(f"/repos/{repo}/commits/{sha}") or {}).get("files") or []
    text = "\n".join(f"--- {f.get('filename')} ({f.get('status')})\n{f.get('patch') or '[no text diff]'}" for f in files)
    complete = bool(files) and len(files) < 300 and all(f.get("patch") for f in files) and len(text) <= MAX_DIFF
    return redact_sensitive_text(text[:MAX_DIFF])[0], complete


def repeat_alerts(inc: IncidentRecord, others: list[IncidentRecord], after: datetime) -> list[str]:
    """Alerts for the same issue raised after the fix went through CI, on this incident or in a newer one."""
    def late(i: IncidentRecord) -> bool:
        return any((t := repo_watch.parse_ts(str(a.get("timestamp") or ""))) and t > after for a in i.correlated_alerts)

    cause = inc.rca.root_cause_component if inc.rca else ""
    out = [f"{inc.incident_id} alerted again"] if late(inc) else []
    for o in others:
        if o.incident_id == inc.incident_id or o.is_false_alarm or not late(o):
            continue
        same_cause = bool(cause and o.rca and o.rca.root_cause_component == cause)
        same_place = o.first_affected_component == inc.first_affected_component != "unknown" and o.failure_class_id == inc.failure_class_id
        if same_cause or same_place:
            out.append(f"{o.incident_id}: {o.title[:100]}")
    return out[:5]


def review_diff(config: PlatformConfig, inc: IncidentRecord, commit: FixCommit, diff: str) -> tuple[Optional[dict[str, Any]], int]:
    from backend.orchestrator.llm_client import call_llm_json_detailed

    from backend.orchestrator.resolution import approved_change

    change = approved_change(inc)
    context = {
        "incident": {
            "id": inc.incident_id,
            "title": inc.title,
            "root_cause": inc.rca.root_cause_description if inc.rca else "",
            "root_cause_component": inc.rca.root_cause_component if inc.rca else "",
            "recommended_change": change.description if change else "",
            "depends_on_it": [c.component for c in inc.resolution.impacted_components][:8] if inc.resolution else [],
        },
        "commit": {"message": commit.message, "diff": diff},
    }
    res, pt, ct, _, _ = call_llm_json_detailed(config, PROMPT, context)
    return res, int(pt or 0) + int(ct or 0)


def _strs(v: Any, limit: int) -> list[str]:
    return [" ".join(str(x).split())[:240] for x in (v if isinstance(v, list) else []) if str(x).strip()][:limit]


def advance(inc: IncidentRecord, commit: FixCommit, others: list[IncidentRecord], config: PlatformConfig, force: bool = False,
            now: Optional[datetime] = None) -> tuple[FixRecheck, int]:
    """Take the re-check of one commit as far as it can go now. Returns (new state, tokens used). Raises RepoError."""
    now = now or datetime.now(timezone.utc)
    st = (commit.recheck or FixRecheck()).model_copy(deep=True)
    if st.stage == "DONE" and not force:
        return st, 0

    def done(verdict: str, reason: str) -> FixRecheck:
        st.stage, st.verdict, st.reason, st.checked_at, st.due_at = "DONE", verdict, reason, utc_now_iso(), ""  # type: ignore[assignment]
        return st

    if commit.is_revert:
        return done("ROLLED_BACK", "The latest commit for this incident reverts the fix."), 0

    ci = read_ci(commit.repository, commit.sha)
    st.ci, st.ci_checks, st.ci_finished_at = ci["state"], ci["checks"], ci["finished_at"]
    if st.ci == "PENDING":
        st.stage, st.due_at = "WAITING_FOR_CI", ""
        return st, 0
    if st.ci == "FAILED":
        failed = [c for c in st.ci_checks if c.rsplit(": ", 1)[1] in FAILED]
        return done("NOT_RESOLVED", f"CI failed on this commit ({', '.join(failed[:3])})."), 0

    # Without CI there is no finish time, so the wait starts when NIRNAY first saw the commit.
    start = repo_watch.parse_ts(st.ci_finished_at) or repo_watch.parse_ts(commit.detected_at) or now
    due = start + timedelta(minutes=settle_minutes())
    if now < due and not force:
        st.stage, st.due_at = "SETTLING", due.astimezone(timezone.utc).strftime("%Y-%m-%dT%H:%M:%SZ")
        return st, 0

    st.repeats = repeat_alerts(inc, others, start)
    if st.repeats:
        return done("NOT_RESOLVED", f"The same issue alerted again after the fix: {st.repeats[0]}."), 0

    diff, complete = read_diff(commit.repository, commit.sha)
    if not diff:
        return done("NEEDS_REVIEW", "The commit has no readable code change to check."), 0
    if detect_prompt_injection(f"{commit.message}\n{diff}"):
        return done("NEEDS_REVIEW", "The commit contains text that looks like instructions to an AI, so it was not sent to the agent."), 0
    res, tokens = review_diff(config, inc, commit, diff)
    if not res:
        st.attempts += 1
        if st.attempts >= MAX_ATTEMPTS or force:
            return done("NEEDS_REVIEW", "The agent could not read the commit, so a person should confirm the result."), tokens
        st.stage, st.due_at = "SETTLING", ""
        return st, tokens

    addressed, risk = str(res.get("cause_addressed") or "").upper(), str(res.get("regression_risk") or "").upper()
    st.cause_addressed = addressed if addressed in {"YES", "PARTLY", "NO"} else "UNKNOWN"  # type: ignore[assignment]
    st.regression_risk = risk if risk in {"LOW", "MEDIUM", "HIGH"} else "UNKNOWN"  # type: ignore[assignment]
    st.summary = " ".join(str(res.get("summary") or "").split())[:400]
    st.regressions, st.follow_up = _strs(res.get("regressions"), 3), _strs(res.get("follow_up"), 2)

    if st.cause_addressed != "YES":
        text = {"PARTLY": "only partly removes the cause", "NO": "does not appear to touch the cause"}.get(st.cause_addressed, "could not be judged from its diff")
        return done("NEEDS_REVIEW", f"The commit {text}. A person should confirm the result."), tokens
    if st.regression_risk != "LOW":
        return done("NEEDS_REVIEW", "The cause is addressed, but the change may break something else. A person should confirm the result."), tokens
    if st.ci != "PASSED":
        return done("NEEDS_REVIEW", "The cause is addressed, but this commit has no CI results. A person should confirm the result."), tokens
    if not complete:
        return done("NEEDS_REVIEW", "The cause looks addressed, but part of the diff could not be read. A person should confirm the result."), tokens
    if st.follow_up:
        return done("PARTIALLY_RESOLVED", "CI passed and the commit removes the cause, but damage from the incident still needs cleaning up."), tokens
    return done("RESOLVED", "CI passed, the same issue has not alerted again, and the commit removes the cause with low regression risk."), tokens
