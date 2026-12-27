# Approval Package — INC-2027-010-72D6: Rows disappeared from customer table

```text
NIRNAY — INCIDENT REPORT  (INC-2027-010-72D6)

1. INCIDENT DETECTION
   Verdict:        Real incident
   Status:         Confirmed
   Severity:       SEV1
   Failure Domain: Security / Access (authentication)

2. ROOT CAUSE
   Probable root cause (74%): 120,000 rows deleted from dim_customer via manual BigQuery console
     query.
   Causal chain:
     What failed: Manual deletion of records
     Why: A user manually executed a DELETE query on the dim_customer table, removing 120,000 rows
       associated with country='IN'.
     Impact: The dim_customer table experienced a reduction of 120,000 rows, dropping from a
       baseline of 900,000 to 780,000.
   Confidence: 74%
   Observed facts:
     - EV-001 confirms a loss of 120,000 rows from the baseline of 900,000.
     - EV-002 records a specific DELETE query execution for 120,000 rows.
   To confirm next:
     - Check whether the principal identified in EV-002 had authorization to perform this deletion
     - Check whether the rows deleted in EV-002 are the only rows missing from the table

3. INVESTIGATION EVIDENCE
   Key supporting evidence:
     - EV-001 [metrics: metrics/dim_customer/rows#1] dim_customer rows 780000 vs 900000 (baseline)
     - EV-002 [logs: logs/bq_audit#1] [INFO] bq_audit: principal=[REDACTED:EMAIL] job=DELETE FROM
       dim_customer WHERE country='IN' rows=120000
     - EV-003 [logs: logs/load_dim_customer#2] [INFO] load_dim_customer: Success, 900000 rows
   Timeline:
     2027-01-31 14:00:00  load_dim_customer: Git change f5a0c981 in dags/dim.py: Add alert email (EV-005)
     2027-02-01 02:00:00  load_dim_customer: [INFO] load_dim_customer: Success, 900000 rows (EV-003)
     2027-02-01 08:12:00  bq_audit: [INFO] bq_audit: principal=[REDACTED:EMAIL] job=DELETE FROM dim_customer WHERE country='IN' ro… (EV-002)
     2027-02-01 09:00:00  dim_customer: dim_customer rows 780000 vs 900000 (baseline) (EV-001)
   Dependency chain: dim_customer → churn_model
   Affected components: bq_audit, dim_customer, load_dim_customer, churn_model
   Surfaced at dim_customer; further downstream: churn_model

4. INVESTIGATION STATUS
   Conclusion: Diagnosed
   Next step: Confirm first (read-only): Check whether the principal identified in EV-002 had
     authorization to perform this deletion. If confirmed, then (after human approval): Restrict
     manual write access to production tables (proposed, NOT applied)
   Investigation loops:
     - Loop 1: 5 new evidence item(s); went back for: stronger evidence
     - Loop 2: 1 new evidence item(s)
   LLM calls: detection: 2.0s (ok); hypotheses: 2.7s (ok); hypotheses: 3.0s (ok); rca: 4.7s (ok); resolution_design: 3.0s (ok); review: 2.5s (ok)

5. PROPOSED REMEDIATION (NOT APPLIED)
   Fix: Restrict manual write access to production tables
   Change: Revoke direct DELETE/UPDATE permissions from human users on production tables and enforce
     all modifications through automated, version-controlled CI/CD pipelines. Restore missing data
     from the latest available snapshot.
   File/resource: dim_customer
   Risk:
     - HIGH: Restoration of 120,000 rows may cause primary key collisions if not handled via
       snapshot recovery.
   Validation:
     - Verify current IAM roles for principals identified in EV-002.
     - Confirm existence of BigQuery table snapshot prior to 2027-02-01T08:12:00Z.
     - Restore snapshot to a test dataset and verify row count matches 900,000.
   Rollback:
     - Revert IAM policy changes to restore previous access levels.
     - Drop temporary restoration tables if data merge failed.
   Approval status: PENDING_APPROVAL (a human must approve; nothing is applied automatically)
```

**Gate Status:** `PENDING_APPROVAL` | **Auto Execution Allowed:** `False (Human Gate Mandatory)`
**Severity:** `SEV1` | **Failure Class:** Authentication, Permissions, Connectivity | **Confidence:** `74%` (`MODERATE_CONFIDENCE`)
**Severity Justification:** Impact: financial or customer data affected; business decisions at risk (The deletion event is complete, but the missing customer data impacts downstream models like churn_model which rely on dim_customer.); high/critical alerts: 1; SLA breach: 0; Downstream spread: 2 component(s).

## One-Screen Executive Summary
- **What Broke (Symptom):** The dim_customer table experienced a reduction of 120,000 rows, dropping from a baseline of 900,000 to 780,000.
- **First Affected Component:** `dim_customer`
- **Why It Broke (Root Cause):** Likely hypothesis, not yet verified: A user executed a manual DELETE query via the BigQuery console targeting rows where country='IN', resulting in the immediate removal of 120,000 records from the production table.
- **Proposed Change (NOT APPLIED):** Revoke direct DELETE/UPDATE permissions from human users on production tables and enforce all modifications through automated, version-controlled CI/CD pipelines. Restore missing data from the latest available snapshot.

## P0 Dependency Trace
- **Upstream Chain:** load_dim_customer
- **Downstream Impact:** dim_customer, churn_model
- **Causal Paths:** [['dim_customer', 'churn_model']]

## Guardrail Compliance
- Read-Only Enforced: `True` (Blocked writes: 0)
- Redacted Before External LLM: `True`
- Secrets/PII Redacted: `3` (PII_EMAIL)
- Prompt Injections Quarantined: `0`
- Uncited Claims Rejected: `0`

## Proposed Patch / Action (NOT APPLIED)
```diff

```

## Evidence Citations
- **EV-001** (`metrics` / `metrics/dim_customer/rows#1` @ 2027-02-01T09:00:00Z): rows=780000 (baseline=900000)
- **EV-002** (`logs` / `logs/bq_audit#1` @ 2027-02-01T08:12:00Z): principal=[REDACTED:EMAIL] job=DELETE FROM dim_customer WHERE country='IN' rows=120000 (console query)
- **EV-003** (`logs` / `logs/load_dim_customer#2` @ 2027-02-01T02:00:00Z): Success, 900000 rows
- **EV-004** (`lineage` / `lineage/dag_topology` @ 2026-12-27T11:17:37.568566Z): load_dim_customer --[feeds]--> dim_customer; dim_customer --[feeds]--> churn_model
- **EV-091** (`prior_incident` / `memory/INC-2027-003-1B4E` @ 2026-12-27T11:15:33.924955Z): RootCause=fct_revenue: Likely hypothesis, not yet verified: The removal of the 'c.is_current' filter in the join between 'fct_orders' and 'dim_customer' (EV-002) causes a Cartesian product when a customer has multiple historical records in 'di | Fix=Re-introduce the 'c.is_current' filter to the join condition in the fct_revenue model to ensure a 1:1 mapping between orders and current customer attributes. (conf=74%)
- **EV-005** (`git_diff` / `git/data-platform/dags/dim.py@f5a0c981` @ 2027-01-31T14:00:00Z): Commit f5a0c981 by unknown on data-platform/dags/dim.py: Add alert email
+ email_on_failure=True