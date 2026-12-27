# Approval Package — INC-2027-003-1B4E: Revenue roughly doubled for some customers

```text
NIRNAY — INCIDENT REPORT  (INC-2027-003-1B4E)

1. INCIDENT DETECTION
   Verdict:        Real incident
   Status:         Confirmed
   Severity:       SEV1
   Failure Domain: Data pipeline

2. ROOT CAUSE
   Probable root cause (74%): Revenue report inflated due to Cartesian product in fct_revenue model
     caused by removal of join filter.
   Causal chain:
     What failed: Cartesian product in fct_revenue due to join condition change
     Why: The removal of the 'c.is_current' filter in the join between fct_orders and dim_customer
       (EV-002) caused multiple records from dim_customer to match a single order, resulting in
       duplicated revenue rows.
     Impact: Revenue report shows values 38% higher than the finance ledger, indicating duplicated
       records in the revenue model.
   Confidence: 74%
   Observed facts:
     - Git change 41de8b72 removed 'c.is_current' filter from join (EV-002)
     - fct_revenue model built with 1,380,000 rows (EV-001)
     - Revenue report alert triggered (AL-1)
   To confirm next:
     - Check whether the current fct_revenue table contains multiple rows for the same order_id due
       to non-unique customer joins

3. INVESTIGATION EVIDENCE
   Key supporting evidence:
     - EV-002 [git_diff: git/data-platform/models/fct_revenue.sql@41de8b72] Git change 41de8b72 in
       models/fct_revenue.sql: Simplify customer join
     - EV-001 [logs: logs/fct_revenue#1] [INFO] fct_revenue: Model built successfully, 1380000 rows
   Timeline:
     2027-01-31 14:00:00  fct_revenue: Git change 41de8b72 in models/fct_revenue.sql: Simplify customer join (EV-002)
     2027-02-01 02:00:00  fct_revenue: [INFO] fct_revenue: Model built successfully, 1380000 rows (EV-001)
   Dependency chain: fct_revenue → revenue_report
   Affected components: fct_revenue, revenue_report

4. INVESTIGATION STATUS
   Conclusion: Diagnosed
   Next step: Confirm first (read-only): Check whether the current fct_revenue table contains
     multiple rows for the same order_id due to non-unique customer joins. If confirmed, then (after
     human approval): Restore join filter in fct_revenue (proposed, NOT applied)
   Investigation loops:
     - Loop 1: 3 new evidence item(s)
     - No extra loop: the first pass gathered enough evidence.
   LLM calls: detection: 1.9s (ok); hypotheses: 2.1s (ok); rca: 2.0s (ok); resolution_design: 1.8s (ok); review: 1.0s (ok)

5. PROPOSED REMEDIATION (NOT APPLIED)
   Fix: Restore join filter in fct_revenue
   Change: Re-introduce the 'c.is_current' filter to the join condition in the fct_revenue model to
     ensure a 1:1 mapping between orders and current customer attributes.
   File/resource: models/fct_revenue.sql
   Proposed patch:
     - join dim_customer c on o.customer_id=c.customer_id
     + join dim_customer c on o.customer_id=c.customer_id and c.is_current
   Data reload:
     - Reload or backfill the affected partitions after the fix is deployed (separate step, needs
       approval).
   Risk:
     - MEDIUM: Deployment of the fix may cause temporary data inconsistency if downstream reports
       refresh mid-deployment.
   Validation:
     - Verify current row count in fct_revenue exceeds expected order volume per EV-001.
     - Check for duplicate order_id entries in fct_revenue using a count group by query.
     - Run dbt test on fct_revenue to ensure unique order_id constraint is met.
   Rollback:
     - Revert the git commit 41de8b72 to remove the c.is_current filter.
     - Trigger a full refresh of the fct_revenue model.
   Approval status: PENDING_APPROVAL (a human must approve; nothing is applied automatically)
```

**Gate Status:** `PENDING_APPROVAL` | **Auto Execution Allowed:** `False (Human Gate Mandatory)`
**Severity:** `SEV1` | **Failure Class:** SQL or Transformation Errors | **Confidence:** `74%` (`MODERATE_CONFIDENCE`)
**Severity Justification:** Impact: financial or customer data affected; business decisions at risk; still ongoing (Revenue reporting is currently inaccurate, impacting financial reporting and business decision-making.); high/critical alerts: 1; SLA breach: 0; Downstream spread: 1 component(s).

## One-Screen Executive Summary
- **What Broke (Symptom):** Revenue report shows values 38% higher than the finance ledger, indicating duplicated records in the revenue model.
- **First Affected Component:** `revenue_report`
- **Why It Broke (Root Cause):** Likely hypothesis, not yet verified: The removal of the 'c.is_current' filter in the join between 'fct_orders' and 'dim_customer' (EV-002) causes a Cartesian product when a customer has multiple historical records in 'dim_customer', resulting in duplicated revenue rows for the same order_id.
- **Proposed Change (NOT APPLIED):** Re-introduce the 'c.is_current' filter to the join condition in the fct_revenue model to ensure a 1:1 mapping between orders and current customer attributes.

## P0 Dependency Trace
- **Upstream Chain:** fct_revenue, fct_orders, dim_customer
- **Downstream Impact:** revenue_report
- **Causal Paths:** [['fct_revenue', 'revenue_report']]

## Guardrail Compliance
- Read-Only Enforced: `True` (Blocked writes: 0)
- Redacted Before External LLM: `True`
- Secrets/PII Redacted: `0` (none)
- Prompt Injections Quarantined: `0`
- Uncited Claims Rejected: `0`

## Proposed Patch / Action (NOT APPLIED)
```diff
- join dim_customer c on o.customer_id=c.customer_id
+ join dim_customer c on o.customer_id=c.customer_id and c.is_current
```

## Evidence Citations
- **EV-001** (`logs` / `logs/fct_revenue#1` @ 2027-02-01T02:00:00Z): Model built successfully, 1380000 rows
- **EV-002** (`git_diff` / `git/data-platform/models/fct_revenue.sql@41de8b72` @ 2027-01-31T14:00:00Z): Commit 41de8b72 by unknown on data-platform/models/fct_revenue.sql: Simplify customer join
- join dim_customer c on o.customer_id=c.customer_id and c.is_current
+ join dim_customer c on o.customer_id=c.customer_id
- **EV-003** (`lineage` / `lineage/dag_topology` @ 2026-12-27T11:15:26.852807Z): fct_orders --[feeds]--> fct_revenue; dim_customer --[feeds]--> fct_revenue; fct_revenue --[feeds]--> revenue_report