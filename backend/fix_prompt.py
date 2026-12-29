"""A short prompt an engineer can paste into their IDE's coding agent. Built from the stored plan; no model call, no tokens."""
from __future__ import annotations

import re
from typing import Any

from backend.guardrails import detect_prompt_injection, redact_sensitive_text
from backend.models import IncidentRecord, IncidentStatus

MAX_DIFF = 2500


def _one(text: str, n: int = 400) -> str:
    text = re.sub(r"\s*\((?:EV-\d+[,;\s]*(?:and\s+)?)+\)", "", text or "")  # evidence ids mean nothing outside NIRNAY
    t = " ".join(text.split())
    return t if len(t) <= n else t[: n - 1].rstrip() + "\u2026"


def _no(reason: str) -> dict[str, Any]:
    return {"available": False, "reason": reason, "prompt": ""}


def build_fix_prompt(inc: IncidentRecord) -> dict[str, Any]:
    plan = inc.resolution
    if plan is None:
        return _no("This investigation has no resolution design.")
    if inc.status != IncidentStatus.APPROVED:
        return _no("Unlocks when a person approves this fix.")
    change = plan.proposed_change
    if change.fix_type in {"wait", "escalate"}:
        return _no("This fix is not a code change, so there is nothing for a coding agent to do.")
    if plan.recommendation.action == "DO_NOT_APPLY":
        return _no("The agents recommend not applying this change, so no prompt is offered.")

    cause = inc.rca.root_cause_description if inc.rca else plan.recommendation.summary
    diff = (change.proposed_diff or "").strip()
    lines = [
        f"Prepare a fix for data pipeline incident {inc.incident_id}: {_one(inc.title, 160)}",
        "",
        f"Cause: {_one(cause)}",
        f"Change: {_one(change.description or change.title)}",
    ]
    where = " / ".join(x for x in (change.target_system, change.target_resource) if x)
    if where:
        lines.append(f"Where: {_one(where, 200)}")
    if diff and diff.upper() != "N/A":
        if len(diff) > MAX_DIFF:
            diff = diff[:MAX_DIFF].rstrip() + "\n... (shortened)"
        lines += ["", "Suggested diff (a draft; check it against the real file):", "```diff", diff.replace("```", "'''"), "```"]
    if plan.recommendation.conditions:
        lines += ["", "Confirm with me first:", *[f"- {_one(c, 220)}" for c in plan.recommendation.conditions[:3]]]
    checks = plan.validation.staging_tests or plan.validation.success_criteria
    if checks:
        lines += ["", "Verify with:", *[f"- {_one(c, 220)}" for c in checks[:3]]]
    lines += [
        "",
        "Rules: find the real file first and stop if the cause does not match the code. Make the smallest change that fixes it. "
        "Do not deploy, run against production, or push; show me the diff.",
        f"Commit message must include: {inc.incident_id}",
    ]
    prompt = redact_sensitive_text("\n".join(lines))[0]
    if detect_prompt_injection(prompt):  # a coding agent can edit files, so never pass on instructions planted in logs
        return _no("The plan contains text that looks like planted instructions, so no prompt is offered. Read the full analysis instead.")
    return {"available": True, "reason": "", "prompt": prompt}
