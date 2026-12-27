# Approval Package — INC-2027-012-0AC9: Duplicate orders in fct_orders

```text
NIRNAY — INCIDENT REPORT  (INC-2027-012-0AC9)

1. INCIDENT DETECTION
   Verdict:        Real incident
   Status:         Confirmed
   Severity:       SEV1
   Failure Domain: Data pipeline

2. ROOT CAUSE
   Probable root cause (74%): Duplicate orders in fct_orders caused by non-idempotent INSERT retry
     logic in load_orders.
   Causal chain:
     What failed: Non-idempotent INSERT retry caused duplication
     Why: The transition from MERGE to INSERT in EV-009 removed idempotency. When the first attempt
       (EV-001, EV-002) was killed by a timeout (EV-003) after committing but before acknowledging,
       the retry (EV-004, EV-005) re-inserted the same batch, r…
     Impact: The fct_orders table contains 41200 duplicate order_id records, failing uniqueness
       tests.
   Confidence: 74%
   Observed facts:
     - EV-009 shows a change from MERGE to INSERT.
     - EV-003 confirms a timeout occurred during the first attempt.
     - EV-005 confirms a second attempt succeeded.
     - EV-007 confirms 41200 duplicate keys exist.
   To confirm next:
     - Check whether the database transaction for the first attempt (EV-002) was not rolled back
       despite the timeout (EV-003)

3. INVESTIGATION EVIDENCE
   Key supporting evidence:
     - EV-002 [logs: logs/load_orders#2] [INFO] load_orders: try=1 committed 41200 rows
     - EV-009 [git_diff: git/repo/dags/load_orders.py] Change in dags/load_orders.py: switch MERGE
       to plain INSERT, add retries
     - EV-007 [metrics: metrics/fct_orders/duplicate_keys#2] fct_orders duplicate_keys 41200 vs 0
       (baseline)
   Timeline:
     2026-12-20 14:00:00  load_orders: Change in dags/load_orders.py: switch MERGE to plain INSERT, add retries (EV-009)
     2026-12-21 03:00:05  load_orders: [INFO] load_orders: try=1 inserting batch 2026-12-20 (EV-001)
     2026-12-21 03:10:00  load_orders: [ERROR] load_orders: try=1 killed: execution_timeout 600s exceeded (EV-003)
     2026-12-21 03:10:00  load_orders: load_orders duration_s 600 vs 380 (baseline) (EV-006)
     2026-12-21 03:21:10  load_orders: [INFO] load_orders: try=2 success 41200 rows (EV-005)
     2026-12-21 04:10:00  fct_orders: fct_orders duplicate_keys 41200 vs 0 (baseline) (EV-007)
   Dependency chain: load_orders → fct_orders → revenue_dashboard
   Affected components: load_orders, fct_orders, revenue_dashboard
   Surfaced at load_orders; further downstream: fct_orders, revenue_dashboard

4. INVESTIGATION STATUS
   Conclusion: Diagnosed
   Next step: Confirm first (read-only): Check whether the database transaction for the first
     attempt (EV-002) was not rolled back despite the timeout (EV-003). If confirmed, then (after
     human approval): Revert to idempotent MERGE or implement pre-insert cleanup (proposed, NOT
     applied)
   Investigation loops:
     - Loop 1: 10 new evidence item(s)
     - No extra loop: the first pass gathered enough evidence.
   LLM calls: detection: 2.1s (ok); hypotheses: 2.5s (ok); rca: 2.4s (ok); resolution_design: 2.6s (ok); review: 1.7s (ok)

5. PROPOSED REMEDIATION (NOT APPLIED)
   Fix: Revert to idempotent MERGE or implement pre-insert cleanup
   Change: Revert the logic from INSERT to MERGE to ensure idempotency, or add a DELETE step for the
     specific batch date before the INSERT to handle retries safely.
   File/resource: dags/load_orders.py
   Proposed patch:
     - INSERT INTO fct_orders SELECT * FROM stg_orders
     + MERGE INTO fct_orders target USING stg_orders source ON target.order_id = source.order_id WHEN MATCHED THEN UPDATE SET ... WHEN NOT MATCHED THEN INSERT ...
   Data reload:
     - Reload or backfill the affected partitions after the fix is deployed (separate step, needs
       approval).
   Risk:
     - HIGH: Data loss during deduplication of fct_orders.
     - MEDIUM: MERGE statement performance degradation on large datasets.
   Validation:
     - Verify current row count in fct_orders matches expected baseline plus 41200 duplicates.
     - Confirm database user has permissions to perform DELETE and MERGE operations.
     - Run load_orders in a staging environment with a subset of the affected batch.
   Rollback:
     - Revert dags/load_orders.py to the previous commit state.
     - Restore fct_orders from the pre-change backup if data corruption occurs.
   Approval status: PENDING_APPROVAL (a human must approve; nothing is applied automatically)
```

**Gate Status:** `PENDING_APPROVAL` | **Auto Execution Allowed:** `False (Human Gate Mandatory)`
**Severity:** `SEV1` | **Failure Class:** SQL or Transformation Errors | **Confidence:** `74%` (`MODERATE_CONFIDENCE`)
**Severity Justification:** Impact: financial or customer data affected; business decisions at risk (Duplicate order records directly inflate revenue metrics used in the revenue_dashboard (EV-008, EV-007).); high/critical alerts: 1; SLA breach: 0; Downstream spread: 2 component(s).

## One-Screen Executive Summary
- **What Broke (Symptom):** The fct_orders table contains 41200 duplicate order_id records, failing uniqueness tests.
- **First Affected Component:** `load_orders`
- **Why It Broke (Root Cause):** Likely hypothesis, not yet verified: The load_orders job was updated to use a non-idempotent INSERT statement instead of MERGE (EV-009). When the first attempt timed out (EV-003) after committing (EV-002), the retry logic triggered a second INSERT (EV-004, EV-005), resulting in duplicate rows.
- **Proposed Change (NOT APPLIED):** Revert the logic from INSERT to MERGE to ensure idempotency, or add a DELETE step for the specific batch date before the INSERT to handle retries safely.

## P0 Dependency Trace
- **Upstream Chain:** load_orders, stg_orders
- **Downstream Impact:** fct_orders, revenue_dashboard
- **Causal Paths:** [['load_orders', 'fct_orders', 'revenue_dashboard']]

## Guardrail Compliance
- Read-Only Enforced: `True` (Blocked writes: 0)
- Redacted Before External LLM: `True`
- Secrets/PII Redacted: `0` (none)
- Prompt Injections Quarantined: `0`
- Uncited Claims Rejected: `0`

## Proposed Patch / Action (NOT APPLIED)
```diff
- INSERT INTO fct_orders SELECT * FROM stg_orders
+ MERGE INTO fct_orders target USING stg_orders source ON target.order_id = source.order_id WHEN MATCHED THEN UPDATE SET ... WHEN NOT MATCHED THEN INSERT ...
```

## Evidence Citations
- **EV-001** (`logs` / `logs/load_orders#1` @ 2026-12-21T03:00:05Z): try=1 inserting batch 2026-12-20
- **EV-002** (`logs` / `logs/load_orders#2` @ 2026-12-21T03:09:58Z): try=1 committed 41200 rows
- **EV-003** (`logs` / `logs/load_orders#3` @ 2026-12-21T03:10:00Z): try=1 killed: execution_timeout 600s exceeded
- **EV-004** (`logs` / `logs/load_orders#4` @ 2026-12-21T03:15:00Z): try=2 inserting batch 2026-12-20
- **EV-005** (`logs` / `logs/load_orders#5` @ 2026-12-21T03:21:10Z): try=2 success 41200 rows
- **EV-006** (`metrics` / `metrics/load_orders/duration_s#1` @ 2026-12-21T03:10:00Z): duration_s=600 (baseline=380)
- **EV-007** (`metrics` / `metrics/fct_orders/duplicate_keys#2` @ 2026-12-21T04:10:00Z): duplicate_keys=41200 (baseline=0)
- **EV-008** (`lineage` / `lineage/dag_topology` @ 2026-12-27T11:18:12.904902Z): stg_orders --[feeds]--> load_orders; load_orders --[feeds]--> fct_orders; fct_orders --[feeds]--> revenue_dashboard
- **EV-009** (`git_diff` / `git/repo/dags/load_orders.py` @ 2026-12-20T14:00:00Z): Commit (id not provided) by unknown on repo/dags/load_orders.py: switch MERGE to plain INSERT, add retries
- MERGE INTO fct_orders USING stg_orders ON order_id
+ INSERT INTO fct_orders SELECT * FROM stg_orders
- retries=0
+ retries=2
- **EV-091** (`prior_incident` / `memory/INC-2027-003-1B4E` @ 2026-12-27T11:15:33.924955Z): RootCause=fct_revenue: Likely hypothesis, not yet verified: The removal of the 'c.is_current' filter in the join between 'fct_orders' and 'dim_customer' (EV-002) causes a Cartesian product when a customer has multiple historical records in 'di | Fix=Re-introduce the 'c.is_current' filter to the join condition in the fct_revenue model to ensure a 1:1 mapping between orders and current customer attributes. (conf=74%)