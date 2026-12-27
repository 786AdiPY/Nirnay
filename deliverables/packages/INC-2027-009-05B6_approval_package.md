# Approval Package — INC-2027-009-05B6: Engagement metrics dropped

```text
NIRNAY — INCIDENT REPORT  (INC-2027-009-05B6)

1. INCIDENT DETECTION
   Verdict:        Real incident
   Status:         Confirmed
   Severity:       SEV2
   Failure Domain: Application

2. ROOT CAUSE
   Probable root cause (74%): Engagement metrics dropped by 60% due to overly aggressive
     deduplication logic in dedup_service.
   Causal chain:
     What failed: Aggressive deduplication due to key refactor
     Why: The change in dedup/key.py (EV-004) reduced the uniqueness constraint from (user_id,
       event_id) to just user_id, causing the dedup_service to incorrectly flag distinct events as
       duplicates.
     Impact: Engagement metrics (events per user) dropped by 60% in the engagement_daily pipeline.
   Confidence: 74%
   Observed facts:
     - dedup_service drop_ratio increased from 0.03 to 0.62 (EV-001)
     - dedup_service dropped 3.1M events as duplicates (EV-002)
     - dedup key refactored to only use user_id (EV-004)
   To confirm next:
     - Check whether the dedup_service is currently dropping events that have different event_ids
       but the same user_id
     - Check whether the engagement_daily metric backlog is recovering after the deployment of the
       refactor

3. INVESTIGATION EVIDENCE
   Key supporting evidence:
     - EV-001 [metrics: metrics/dedup_service/drop_ratio#1] dedup_service drop_ratio 0.62 vs 0.03
       (baseline)
     - EV-002 [logs: logs/dedup_service#1] [INFO] dedup_service: in=5000000 out=1900000
       dropped_as_duplicate=3100000
     - EV-004 [git_diff: git/data-platform/dedup/key.py@b7720e4c] Git change b7720e4c in
       dedup/key.py: Refactor dedup key
   Timeline:
     2027-01-31 14:00:00  dedup_service: Git change b7720e4c in dedup/key.py: Refactor dedup key (EV-004)
     2027-02-01 02:00:00  dedup_service: dedup_service drop_ratio 0.62 vs 0.03 (baseline) (EV-001)
     2027-02-01 02:00:00  dedup_service: [INFO] dedup_service: in=5000000 out=1900000 dropped_as_duplicate=3100000 (EV-002)
   Dependency chain: dedup_service → engagement_daily
   Affected components: dedup_service, engagement_daily
   Surfaced at dedup_service; further downstream: engagement_daily

4. INVESTIGATION STATUS
   Conclusion: Diagnosed
   Next step: Confirm first (read-only): Check whether the dedup_service is currently dropping
     events that have different event_ids but the same user_id. If confirmed, then (after human
     approval): Revert deduplication key refactor (proposed, NOT applied)
   Investigation loops:
     - Loop 1: 3 new evidence item(s); went back for: Missing: the change, configuration, provider
       status or source-data record that explains the trigger
     - Loop 2: 1 new evidence item(s)
   Claims rejected for lacking citations:
     - Symptom manifested on engagement_daily: [engagement_daily] Events per user down 60%
   LLM calls: detection: 1.8s (ok); hypotheses: 2.6s (ok); hypotheses: 3.6s (ok); rca: 2.4s (ok); resolution_design: 2.3s (ok); review: 1.8s (ok)

5. PROPOSED REMEDIATION (NOT APPLIED)
   Fix: Revert deduplication key refactor
   Change: Revert the change in dedup/key.py to restore the original deduplication key (user_id,
     event_id) to prevent dropping unique events.
   File/resource: dedup/key.py
   Proposed patch:
     - key = e.user_id
     + key = (e.user_id, e.event_id)
   Data reload:
     - Deploy to staging environment and replay a sample of events with identical user_id but
       different event_id.
   Risk:
     - MEDIUM: Reverting may cause duplicate processing if events were already partially
       deduplicated by the faulty logic.
     - HIGH: Deployment failure due to configuration mismatch in dedup_service.
   Validation:
     - Verify current drop_ratio in dedup_service via EV-001.
     - Check logs for duplicate event_id patterns in EV-002.
     - Deploy to staging environment and replay a sample of events with identical user_id but
       different event_id.
   Rollback:
     - Revert the git commit b7720e4c in dedup/key.py.
     - Redeploy the previous stable version of dedup_service.
   Approval status: PENDING_APPROVAL (a human must approve; nothing is applied automatically)
```

**Gate Status:** `PENDING_APPROVAL` | **Auto Execution Allowed:** `False (Human Gate Mandatory)`
**Severity:** `SEV2` | **Failure Class:** Framework or Application-Code Defects | **Confidence:** `74%` (`MODERATE_CONFIDENCE`)
**Severity Justification:** Impact: no financial/customer data affected; business decisions at risk; still ongoing (Engagement metrics are significantly under-reported, impacting business decisions relying on user activity data.); high/critical alerts: 1; SLA breach: 0; Downstream spread: 1 component(s).

## One-Screen Executive Summary
- **What Broke (Symptom):** Engagement metrics (events per user) dropped by 60% in the engagement_daily pipeline.
- **First Affected Component:** `dedup_service`
- **Why It Broke (Root Cause):** Likely hypothesis, not yet verified: The refactor of the deduplication key in dedup/key.py (EV-004) from (user_id, event_id) to only (user_id) causes the service to treat all distinct events from the same user as duplicates, leading to a massive drop in throughput (EV-001, EV-002).
- **Proposed Change (NOT APPLIED):** Revert the change in dedup/key.py to restore the original deduplication key (user_id, event_id) to prevent dropping unique events.

## P0 Dependency Trace
- **Upstream Chain:** dedup_service, collector
- **Downstream Impact:** engagement_daily
- **Causal Paths:** [['dedup_service', 'engagement_daily']]

## Guardrail Compliance
- Read-Only Enforced: `True` (Blocked writes: 0)
- Redacted Before External LLM: `True`
- Secrets/PII Redacted: `0` (none)
- Prompt Injections Quarantined: `0`
- Uncited Claims Rejected: `1`

## Proposed Patch / Action (NOT APPLIED)
```diff
- key = e.user_id
+ key = (e.user_id, e.event_id)
```

## Evidence Citations
- **EV-001** (`metrics` / `metrics/dedup_service/drop_ratio#1` @ 2027-02-01T02:00:00Z): drop_ratio=0.62 (baseline=0.03)
- **EV-002** (`logs` / `logs/dedup_service#1` @ 2027-02-01T02:00:00Z): in=5000000 out=1900000 dropped_as_duplicate=3100000
- **EV-003** (`lineage` / `lineage/dag_topology` @ 2026-12-27T11:17:22.726828Z): collector --[feeds]--> dedup_service; dedup_service --[feeds]--> engagement_daily
- **EV-004** (`git_diff` / `git/data-platform/dedup/key.py@b7720e4c` @ 2027-01-31T14:00:00Z): Commit b7720e4c by unknown on data-platform/dedup/key.py: Refactor dedup key
- key = (e.user_id, e.event_id)
+ key = e.user_id