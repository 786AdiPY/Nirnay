# Approval Package — INC-2027-002-FDD7: Billing model failing

```text
NIRNAY — INCIDENT REPORT  (INC-2027-002-FDD7)

1. INCIDENT DETECTION
   Verdict:        Real incident
   Status:         Confirmed
   Severity:       SEV1
   Failure Domain: Data pipeline

2. ROOT CAUSE
   Probable root cause (74%): Billing pipeline failure due to unhandled schema change in payment
     amount field.
   Causal chain:
     What failed: Schema mismatch due to upstream breaking change
     Why: The change in payment.proto (EV-003) from int64 to string for the 'amount' field caused
       the stg_billing ingestion process to fail when it encountered a decimal string value (EV-001)
       that it expected to be an integer.
     Impact: The billing_daily build is failing because the stg_billing ingestion pipeline is
       encountering a type mismatch error when processing the 'amount' field.
   Confidence: 74%
   Observed facts:
     - Git change 9c2e11f0 modified amount from int64 to string (EV-003)
     - stg_billing logs report a type mismatch error for value '1299.00' (EV-001)
   To confirm next:
     - Check whether the stg_billing ingestion pipeline has been updated to handle the new string
       format for the amount field
     - Check whether the billing_daily build failure (AL-1) is directly caused by the stg_billing
       ingestion failure

3. INVESTIGATION EVIDENCE
   Key supporting evidence:
     - EV-001 [logs: logs/stg_billing#1] [ERROR] stg_billing: Bad int64 value: '1299.00' in column
       amount
     - EV-003 [git_diff: git/data-platform/events/payment.proto@9c2e11f0] Git change 9c2e11f0 in
       events/payment.proto: v4.0.0 amount format
   Timeline:
     2027-01-31 22:00:00  payments_api: Git change 9c2e11f0 in events/payment.proto: v4.0.0 amount format (EV-003)
     2027-02-01 01:00:00  payments_events: [INFO] payments_events: Published 30211 events using producer v4.0.0 (EV-002)
     2027-02-01 02:00:00  stg_billing: [ERROR] stg_billing: Bad int64 value: '1299.00' in column amount (EV-001)
   Dependency chain: stg_billing → billing_daily
   Affected components: stg_billing, payments_api, billing_daily
   Surfaced at stg_billing; further downstream: billing_daily

4. INVESTIGATION STATUS
   Conclusion: Diagnosed
   Next step: Confirm first (read-only): Check whether the stg_billing ingestion pipeline has been
     updated to handle the new string format for the amount field. If confirmed, then (after human
     approval): Update stg_billing to handle string-formatted amount (proposed, NOT applied)
   Investigation loops:
     - Loop 1: 4 new evidence item(s)
     - No extra loop: the first pass gathered enough evidence.
   Claims rejected for lacking citations:
     - Symptom manifested on billing_daily: [billing_daily] billing_daily build failed
   LLM calls: detection: 1.1s (ok); hypotheses: 2.4s (ok); rca: 3.0s (ok); resolution_design: 1.9s (ok); review: 7.7s (ok)

5. PROPOSED REMEDIATION (NOT APPLIED)
   Fix: Update stg_billing to handle string-formatted amount
   Change: Update the ingestion pipeline to cast the 'amount' field from string to decimal/float
     before processing, ensuring compatibility with the new schema defined in commit 9c2e11f0.
   File/resource: stg_billing/ingestion_logic.py
   Proposed patch:
     - amount = int(row['amount'])
     + amount = float(row['amount'])
   Data reload:
     - Reload or backfill the affected partitions after the fix is deployed (separate step, needs
       approval).
   Risk:
     - MEDIUM: Precision loss when casting string decimals to float.
     - LOW: Schema mismatch if upstream reverts to int64.
   Validation:
     - Verify current schema version of payments_events in production.
     - Check stg_billing/ingestion_logic.py for existing type handling logic.
     - Run ingestion pipeline with sample data containing string-formatted decimals.
   Rollback:
     - Revert ingestion_logic.py to previous version.
     - Redeploy stg_billing service.
   Approval status: PENDING_APPROVAL (a human must approve; nothing is applied automatically)
```

**Gate Status:** `PENDING_APPROVAL` | **Auto Execution Allowed:** `False (Human Gate Mandatory)`
**Severity:** `SEV1` | **Failure Class:** Schema or Data-Contract Changes | **Confidence:** `74%` (`MODERATE_CONFIDENCE`)
**Severity Justification:** Impact: financial or customer data affected; business decisions at risk; still ongoing (Billing data is missing/stale due to pipeline failure, impacting financial reporting and downstream billing processes.); high/critical alerts: 1; SLA breach: 0; Downstream spread: 1 component(s).

## One-Screen Executive Summary
- **What Broke (Symptom):** The billing_daily build is failing because the stg_billing ingestion pipeline is encountering a type mismatch error when processing the 'amount' field.
- **First Affected Component:** `stg_billing`
- **Why It Broke (Root Cause):** Likely hypothesis, not yet verified: The upstream schema change in commit 9c2e11f0 (EV-003) modified the 'amount' field from int64 to string, but the stg_billing ingestion pipeline was not updated to cast or parse the new string-formatted decimal values, causing the ingestion process to crash when encountering values like '1299.00' (EV-001).
- **Proposed Change (NOT APPLIED):** Update the ingestion pipeline to cast the 'amount' field from string to decimal/float before processing, ensuring compatibility with the new schema defined in commit 9c2e11f0.

## P0 Dependency Trace
- **Upstream Chain:** stg_billing, payments_events, payments_api
- **Downstream Impact:** billing_daily
- **Causal Paths:** [['stg_billing', 'billing_daily']]

## Guardrail Compliance
- Read-Only Enforced: `True` (Blocked writes: 0)
- Redacted Before External LLM: `True`
- Secrets/PII Redacted: `0` (none)
- Prompt Injections Quarantined: `0`
- Uncited Claims Rejected: `1`

## Proposed Patch / Action (NOT APPLIED)
```diff
- amount = int(row['amount'])
+ amount = float(row['amount'])
```

## Evidence Citations
- **EV-001** (`logs` / `logs/stg_billing#1` @ 2027-02-01T02:00:00Z): Bad int64 value: '1299.00' in column amount
- **EV-002** (`logs` / `logs/payments_events#2` @ 2027-02-01T01:00:00Z): Published 30211 events using producer v4.0.0
- **EV-003** (`git_diff` / `git/data-platform/events/payment.proto@9c2e11f0` @ 2027-01-31T22:00:00Z): Commit 9c2e11f0 by unknown on data-platform/events/payment.proto: v4.0.0 amount format
- int64 amount = 3; // cents
+ string amount = 3; // decimal
- **EV-004** (`lineage` / `lineage/dag_topology` @ 2026-12-27T11:15:09.814279Z): payments_api --[feeds]--> payments_events; payments_events --[feeds]--> stg_billing; stg_billing --[feeds]--> billing_daily