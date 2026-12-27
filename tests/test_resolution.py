"""Level 2: the resolution design (impact, risk, validation, rollback, independent review) is advice only."""
from fastapi.testclient import TestClient

from backend.main import app
from backend.models import ApprovalDecisionType


client = TestClient(app)

BUNDLE = {
    "title": "Kafka consumer lag after memory limit drop",
    "description": "Consumer lag climbed on checkout_events_consumer after a Helm memory limit change.",
    "alerts": [{"alert_id": "R-1", "timestamp": "2026-12-22T12:00:00Z", "component": "checkout_funnel_mart", "severity": "CRITICAL",
                "message": "checkout_funnel_mart delayed > 40m due to empty Kafka batch ingestion.", "sla_breach": True}],
    "logs": [{"timestamp": "2026-12-22T11:55:00Z", "component": "checkout_events_consumer", "level": "ERROR",
              "message": "Container OOMKilled after deployment; consumer offset stalled."}],
    "configs": [{"timestamp": "2026-12-22T11:40:00Z", "component": "checkout_events_consumer", "file": "helm/values-prod.yaml",
                 "key": "memory_limit_mb", "old_value": "4096", "new_value": "512"}],
    "metadata": {"dependencies": [{"upstream": "checkout_events_consumer", "downstream": "checkout_funnel_mart", "relationship": "feeds"}]},
}


def _run() -> dict:
    r = client.post("/api/incidents/ingest", json={"bundle": BUNDLE, "run_async": False})
    assert r.status_code == 200
    return r.json()


def test_resolution_plan_is_attached_and_never_applied_without_an_llm() -> None:
    inc = _run()
    plan = inc["resolution"]
    assert plan["applied"] is False and plan["status"] == "PROPOSED_NOT_APPLIED"
    assert plan["proposed_change"]["title"]
    # impact comes from the dependency graph even when no model is available
    assert any(c["component"] == "checkout_funnel_mart" and c["source"] == "dependency_graph" for c in plan["impacted_components"])
    # without a reviewer the plan must say it was not reviewed and must not be recommended for approval
    assert plan["review"]["verdict"] == "NOT_REVIEWED"
    assert plan["recommendation"]["action"] == "INVESTIGATE_FURTHER"
    assert inc["approval_package"]["resolution"]["recommendation"]["action"] == "INVESTIGATE_FURTHER"
    assert inc["approval_package"]["one_screen_summary"]["recommendation"] == "INVESTIGATE_FURTHER"
    assert any(s["ok"] is False for s in plan["stages"])


def test_decision_memory_returns_earlier_human_decisions_on_the_same_class() -> None:
    first = _run()
    d = client.post(f"/api/incidents/{first['incident_id']}/decision",
                    json={"decision": ApprovalDecisionType.REJECT.value, "reviewer": "sre-lead", "notes": "limit was intentional"})
    assert d.status_code == 200
    second = _run()
    past = second["resolution"]["past_decisions"]
    assert any(p["incident_id"] == first["incident_id"] and p["decision"] == "REJECT" and p["reviewer"] == "sre-lead" for p in past)
    assert all(p["incident_id"] != second["incident_id"] for p in past)


def test_outcome_needs_an_approval_and_reaches_later_investigations() -> None:
    first = _run()
    url = f"/api/incidents/{first['incident_id']}/outcome"
    body = {"result": "NOT_RESOLVED", "reported_by": "sre-lead", "notes": "lag came back"}
    assert client.post(url, json=body).status_code == 409  # nobody approved it yet
    client.post(f"/api/incidents/{first['incident_id']}/decision", json={"decision": "APPROVE", "reviewer": "sre-lead", "notes": "ok"})
    done = client.post(url, json=body)
    assert done.status_code == 200
    assert done.json()["outcomes"][-1]["result"] == "NOT_RESOLVED"
    assert done.json()["approval_package"]["outcome_history"][-1]["notes"] == "lag came back"
    assert client.post(url, json={"result": "GREAT"}).status_code == 422
    plan = _run()["resolution"]
    assert any(p["incident_id"] == first["incident_id"] and p["outcome"] == "NOT_RESOLVED" for p in plan["past_decisions"])
    assert any(first["incident_id"] in c for c in plan["recommendation"]["conditions"])  # a failed fix is a warning, not just history


def test_one_designer_call_fills_four_sections_and_the_reviewer_is_separate() -> None:
    from backend.models import IncidentRecord
    from backend.orchestrator.resolution import design_resolution

    inc = IncidentRecord.model_validate(_run())
    calls: list[str] = []

    def llm(stage: str, prompt: str, ctx: dict) -> dict:
        calls.append(stage)
        if stage == "review":
            return {"verdict": "SUPPORTED", "reasoning": "Sound.", "objections": [{"concern": "x", "severity": "HIGH", "evidence_ids": ["EV-FAKE"]}]}
        return {"impact": {"summary": "s", "components": [{"component": "made_up", "relationship": "downstream", "effect": "e"}]},
                "risks": [{"risk": "r", "likelihood": "bogus", "severity": "HIGH", "mitigation": "m", "evidence_ids": ["EV-FAKE"]}],
                "validation": {"pre_checks": ["p"]}}  # rollback missing

    plan = design_resolution(incident=inc, rca=inc.rca, remediation=inc.remediation, deps=BUNDLE["metadata"]["dependencies"],
                             call_llm=llm, emit=lambda *a: None, change_from_llm=True)
    assert calls == ["resolution_design", "review"]
    assert {s.stage: s.ok for s in plan.stages} == {"proposed_change": True, "impact": True, "risk": True, "validation": True, "rollback": False,
                                                    "review": True, "recommendation": True}
    assert next(c for c in plan.impacted_components if c.component == "made_up").source == "analysis"
    assert plan.risks[0].evidence_ids == [] and plan.risks[0].likelihood == "MEDIUM"
    assert plan.recommendation.action == "INVESTIGATE_FURTHER"  # an open high-severity objection blocks approval


def test_per_minute_rate_limit_is_retried_but_a_used_up_key_is_not(monkeypatch) -> None:
    import io
    import time
    import urllib.error
    import urllib.request

    import pytest

    from backend.orchestrator import llm_client

    monkeypatch.delenv("NIRNAY_LLM_NO_RETRY", raising=False)
    waits: list[float] = []
    monkeypatch.setattr(time, "sleep", waits.append)
    text = '"message": "You exceeded your current quota, please check your plan and billing details."'
    state = {"n": 0, "body": ""}

    def fake(req, timeout=0):
        state["n"] += 1
        if state["n"] == 1 or "PerDay" in state["body"]:
            raise urllib.error.HTTPError("u", 429, "x", {}, io.BytesIO(state["body"].encode()))  # type: ignore[arg-type]
        return io.BytesIO(b'{"ok": 1}')

    monkeypatch.setattr(urllib.request, "urlopen", fake)
    req = urllib.request.Request("https://x/models/m:generateContent")
    state["body"] = "{" + text + ', "quotaId": "GenerateRequestsPerMinutePerProjectPerModel", "retryDelay": "7s"}'
    assert llm_client._post_json(req) == {"ok": 1} and waits == [8.0]
    state.update(n=0, body="{" + text + ', "quotaId": "GenerateRequestsPerDayPerProjectPerModel"}')
    with pytest.raises(urllib.error.HTTPError):
        llm_client._post_json(req)
    assert state["n"] == 1


def test_a_hung_request_is_abandoned_early_and_asked_again(monkeypatch) -> None:
    import io
    import urllib.request

    from backend.orchestrator import llm_client

    monkeypatch.delenv("NIRNAY_LLM_NO_RETRY", raising=False)
    seen: list[float] = []

    def fake(req, timeout=0):
        seen.append(timeout)
        if len(seen) < 3:
            raise TimeoutError("timed out")
        return io.BytesIO(b'{"ok": 1}')

    monkeypatch.setattr(urllib.request, "urlopen", fake)
    req = urllib.request.Request("https://x/models/m:generateContent")
    assert llm_client._post_json(req, llm_client._attempt_timeouts("gemini-3.1-flash-lite")) == {"ok": 1}
    assert seen == [12.0, 20.0, 35.0]


def test_a_cause_missing_from_the_graph_is_unknown_not_disproven() -> None:
    from backend.models import IncidentRecord
    from backend.orchestrator.resolution import counterfactual_check

    inc = IncidentRecord.model_validate(_run())
    deps = BUNDLE["metadata"]["dependencies"]
    inc.rca.first_affected_component = "checkout_funnel_mart"
    inc.rca.root_cause_component = "secrets-bot"
    assert counterfactual_check(inc, inc.rca, deps).on_dependency_path is None
    inc.rca.root_cause_component, inc.rca.first_affected_component = "checkout_funnel_mart", "checkout_events_consumer"
    assert counterfactual_check(inc, inc.rca, deps).assessment == "UNSUPPORTED"  # in the graph, but on the wrong side


def test_evidence_against_rival_causes_does_not_weaken_the_leading_one_and_conditions_are_not_repeated() -> None:
    from backend.models import IncidentRecord, IndependentReview, ReviewObjection
    from backend.orchestrator.resolution import _recommend, counterfactual_check

    inc = IncidentRecord.model_validate(_run())
    lead = max(inc.hypotheses, key=lambda h: h.confidence)
    lead.contradicting_evidence_ids = []
    inc.rca.conflicting_evidence_count = 3
    cf = counterfactual_check(inc, inc.rca, BUNDLE["metadata"]["dependencies"])
    assert cf.contradicting_evidence == 0
    review = IndependentReview(verdict="SUPPORTED_WITH_CONDITIONS", counterfactual=cf,
                               required_conditions=["Verify the current zone configuration of the Dataflow job template before applying changes."],
                               objections=[ReviewObjection(concern="c", condition="Add a check of the zone configuration of the Dataflow job template."),
                                           ReviewObjection(concern="d", condition="Back up the consumer offsets.")])
    rec = _recommend(rca=inc.rca, change=IncidentRecord.model_validate(inc.model_dump()).resolution.proposed_change, review=review, lead_unverified=False, checks=[])
    assert len(rec.conditions) == 2


def test_verifier_counts_only_conflicts_with_the_leading_cause() -> None:
    from backend.main import store
    from backend.models import Hypothesis, IncidentRecord, PlatformConfig

    inc = IncidentRecord.model_validate(_run())
    ev = inc.evidence_ledger
    ids = [e.evidence_id for e in ev if e.source_type != "prior_incident"]

    def verify(lead_against: list[str], needs_check: bool):
        lead = Hypothesis(hypothesis_id="H-1", failure_class_id="generic_fallback", title="Expired certificate", description="d", suspected_component="db", confidence=0.74,
                          supporting_evidence_ids=ids[:1], contradicting_evidence_ids=lead_against, requires_verification=needs_check, status="SUPPORTED",
                          evidence_kinds_expected=["logs"])
        rival = Hypothesis(hypothesis_id="H-2", failure_class_id="generic_fallback", title="Library update", description="d", suspected_component="db", confidence=0.3,
                           supporting_evidence_ids=ids[1:2], contradicting_evidence_ids=ids[:1], status="CHALLENGED")
        out = store._make_orchestrator()._verify_diagnosis([lead, rival], ev, store.registry.list_all()[0], PlatformConfig(), 3, set())
        return lead.status, out[3]

    assert verify([], True) == ("SUPPORTED", 0)
    assert verify([ids[1]], True) == ("INCONCLUSIVE", 1)
    assert verify([], False) == ("INCONCLUSIVE", 0)  # calling a cause verified still needs two citations
