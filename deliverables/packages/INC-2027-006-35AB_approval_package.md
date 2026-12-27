# Approval Package — INC-2027-006-35AB: Backfill fails

```text
NIRNAY — INCIDENT REPORT  (INC-2027-006-35AB)

1. INCIDENT DETECTION
   Verdict:        Real incident
   Status:         Confirmed
   Severity:       SEV2
   Failure Domain: Infrastructure

2. ROOT CAUSE
   Probable root cause (74%): Backfill failure for 2027-01-25 caused by premature data deletion via
     storage lifecycle policy.
   Causal chain:
     What failed: Upstream data deletion due to lifecycle policy
     Why: The lifecycle rule introduced in EV-004 automatically deleted the raw data for 2027-01-25,
       causing the backfill process to fail with a NotFound error.
     Impact: The backfill_ledger job failed to process data for 2027-01-25 because the source
       objects in gs://raw-ledger/ were not found.
   Confidence: 74%
   Observed facts:
     - EV-001: backfill_ledger reported NotFound for gs://raw-ledger/2027-01-25/
     - EV-004: infra/storage.tf change implemented a 2-day delete lifecycle rule on raw_bucket
   To confirm next:
     - Check whether the raw_bucket lifecycle policy is currently active and has purged the specific
       objects for 2027-01-25

3. INVESTIGATION EVIDENCE
   Key supporting evidence:
     - EV-001 [logs: logs/backfill_ledger#1] [ERROR] backfill_ledger: NotFound: gs://raw-
       ledger/2027-01-25/ no objects match
     - EV-004 [git_diff: git/data-platform/infra/storage.tf@d3a7718c] Git change d3a7718c in
       infra/storage.tf: Cut storage cost
   Timeline:
     2027-01-29 10:00:00  raw_bucket: Git change d3a7718c in infra/storage.tf: Cut storage cost (EV-004)
     2027-02-01 06:00:00  backfill_ledger: [ERROR] backfill_ledger: NotFound: gs://raw-ledger/2027-01-25/ no objects match (EV-001)
     2027-02-01 06:00:01  backfill_ledger: [WARN] backfill_ledger: retry 1 slow response (EV-002)
   Dependency chain: raw_bucket → backfill_ledger → ledger_history
   Affected components: raw_bucket, backfill_ledger, ledger_history
   Surfaced at backfill_ledger; further downstream: ledger_history

4. INVESTIGATION STATUS
   Conclusion: Diagnosed
   Next step: Confirm first (read-only): Check whether the raw_bucket lifecycle policy is currently
     active and has purged the specific objects for 2027-01-25. If confirmed, then (after human
     approval): Revert or adjust lifecycle policy (proposed, NOT applied)
   Investigation loops:
     - Loop 1: 4 new evidence item(s)
     - No extra loop: the first pass gathered enough evidence.
   LLM calls: detection: 1.0s (ok); hypotheses: 2.2s (ok); rca: 2.0s (ok); resolution_design: 2.0s (ok); review: 2.8s (ok)

5. PROPOSED REMEDIATION (NOT APPLIED)
   Fix: Revert or adjust lifecycle policy
   Change: Revert the 2-day delete lifecycle rule to prevent further data loss and allow for longer
     retention periods required for backfills.
   File/resource: storage.tf
   Proposed patch:
     - lifecycle_rule { action { type = "Delete" } condition { age = 2 } }
   Risk:
     - LOW: Increased storage costs due to extended retention.
     - MEDIUM: Incomplete backfill if data was already purged.
   Validation:
     - Verify current lifecycle policy configuration in storage.tf matches EV-004.
     - Check raw_bucket object count for 2027-01-25 to confirm purge status.
     - Apply storage.tf change to a staging bucket and verify object retention beyond 2 days.
   Rollback:
     - Re-apply the lifecycle rule from EV-004 if storage costs exceed budget thresholds.
   Approval status: PENDING_APPROVAL (a human must approve; nothing is applied automatically)
```

**Gate Status:** `PENDING_APPROVAL` | **Auto Execution Allowed:** `False (Human Gate Mandatory)`
**Severity:** `SEV2` | **Failure Class:** Infrastructure or Configuration Changes | **Confidence:** `74%` (`MODERATE_CONFIDENCE`)
**Severity Justification:** Impact: no financial/customer data affected; business decisions at risk (The data for 2027-01-25 is missing, impacting historical ledger accuracy, though the failure itself is a one-time backfill error.); high/critical alerts: 1; SLA breach: 0; Downstream spread: 2 component(s).

## One-Screen Executive Summary
- **What Broke (Symptom):** The backfill_ledger job failed to process data for 2027-01-25 because the source objects in gs://raw-ledger/ were not found.
- **First Affected Component:** `backfill_ledger`
- **Why It Broke (Root Cause):** Likely hypothesis, not yet verified: The infrastructure change in EV-004 introduced a 2-day lifecycle deletion policy on the raw_bucket, which purged the source data for 2027-01-25 before the backfill job could access it.
- **Proposed Change (NOT APPLIED):** Revert the 2-day delete lifecycle rule to prevent further data loss and allow for longer retention periods required for backfills.

## P0 Dependency Trace
- **Upstream Chain:** backfill_ledger, raw_bucket
- **Downstream Impact:** backfill_ledger, ledger_history
- **Causal Paths:** [['raw_bucket', 'backfill_ledger', 'ledger_history']]

## Guardrail Compliance
- Read-Only Enforced: `True` (Blocked writes: 0)
- Redacted Before External LLM: `True`
- Secrets/PII Redacted: `0` (none)
- Prompt Injections Quarantined: `0`
- Uncited Claims Rejected: `0`

## Proposed Patch / Action (NOT APPLIED)
```diff
- lifecycle_rule { action { type = "Delete" } condition { age = 2 } }
```

## Evidence Citations
- **EV-001** (`logs` / `logs/backfill_ledger#1` @ 2027-02-01T06:00:00Z): NotFound: gs://raw-ledger/2027-01-25/ no objects match
- **EV-002** (`logs` / `logs/backfill_ledger#2` @ 2027-02-01T06:00:01Z): retry 1 slow response
- **EV-003** (`lineage` / `lineage/dag_topology` @ 2026-12-27T11:15:56.312179Z): raw_bucket --[feeds]--> backfill_ledger; backfill_ledger --[feeds]--> ledger_history
- **EV-004** (`git_diff` / `git/data-platform/infra/storage.tf@d3a7718c` @ 2027-01-29T10:00:00Z): Commit d3a7718c by unknown on data-platform/infra/storage.tf: Cut storage cost
+ lifecycle_rule { action { type = "Delete" } condition { age = 2 } }