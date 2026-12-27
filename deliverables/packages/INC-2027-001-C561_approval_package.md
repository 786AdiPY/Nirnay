# Approval Package — INC-2027-001-C561: Marketing mart not built

```text
NIRNAY — INCIDENT REPORT  (INC-2027-001-C561)

1. INCIDENT DETECTION
   Verdict:        Real incident
   Status:         Confirmed
   Severity:       SEV2
   Failure Domain: Data pipeline

2. ROOT CAUSE
   Probable root cause (74%): mart_marketing partition missing due to build_mart sensor waiting for
     an outdated 01:00 ingest_ads schedule.
   Causal chain:
     What failed: Upstream schedule mismatch causing sensor timeout
     Why: The build_mart sensor is hardcoded to wait for the 01:00 ingest_ads run, but the
       ingest_ads schedule was shifted to 03:00, causing the sensor to time out waiting for a
       partition that never arrives.
     Impact: The mart_marketing table is missing its latest partition because the build_mart DAG
       sensor timed out waiting for an ingest_ads execution at 01:00, which no longer exists.
   Confidence: 74%
   Observed facts:
     - EV-001: build_mart sensor timed out waiting for ingest_ads run at 01:00
     - EV-004: ingest_ads schedule changed from 01:00 to 03:00
   To confirm next:
     - Check whether the build_mart sensor configuration is statically looking for the 01:00
       execution date instead of the latest available partition

3. INVESTIGATION EVIDENCE
   Key supporting evidence:
     - EV-001 [logs: logs/build_mart#1] [ERROR] build_mart: Sensor wait_for_ingest timed out after
       7200s waiting for ingest_ads run at 01:00
     - EV-004 [git_diff: git/data-platform/dags/ingest_ads.py@a1f09c3e] Git change a1f09c3e in
       dags/ingest_ads.py: Shift schedule
   Timeline:
     2027-01-31 14:00:00  ingest_ads: Git change a1f09c3e in dags/ingest_ads.py: Shift schedule (EV-004)
     2027-01-31 14:00:00  build_mart: Git change 77bd01aa in dags/build_mart.py: Rename task label (EV-005)
     2027-02-01 03:20:00  ingest_ads: [INFO] ingest_ads: Run scheduled 03:00 succeeded, 91000 rows (EV-002)
     2027-02-01 04:00:00  build_mart: [ERROR] build_mart: Sensor wait_for_ingest timed out after 7200s waiting for ingest_ads run at… (EV-001)
   Dependency chain: build_mart → mart_marketing
   Affected components: build_mart, ingest_ads, mart_marketing

4. INVESTIGATION STATUS
   Conclusion: Diagnosed
   Next step: Confirm first (read-only): Check whether the build_mart sensor configuration is
     statically looking for the 01:00 execution date instead of the latest available partition. If
     confirmed, then (after human approval): Update build_mart sensor to use dynamic partition
     sensing (proposed, NOT applied)
   Investigation loops:
     - Loop 1: 5 new evidence item(s)
     - No extra loop: the first pass gathered enough evidence.
   Claims rejected for lacking citations:
     - Symptom manifested on mart_marketing: [mart_marketing] mart_marketing partition missing
   LLM calls: detection: 1.4s (ok); hypotheses: 5.3s (ok); rca: 6.2s (ok); resolution_design: 8.3s (ok); review: 9.2s (ok)

5. PROPOSED REMEDIATION (NOT APPLIED)
   Fix: Update build_mart sensor to use dynamic partition sensing
   Change: Modify the sensor logic in build_mart.py to poll for the latest available partition of
     ingest_ads instead of a fixed execution time, ensuring it adapts to upstream schedule changes.
   File/resource: dags/build_mart.py
   Data reload:
     - Reload or backfill the affected partitions after the fix is deployed (separate step, needs
       approval).
   Risk:
     - MEDIUM: Sensor might trigger on incomplete or incorrect partitions if logic is too broad.
     - MEDIUM: Dynamic sensing could cause race conditions if ingest_ads is still writing.
   Validation:
     - Verify current sensor configuration in dags/build_mart.py matches the static 01:00
       expectation.
     - Check ingest_ads partition availability for the 03:00 run.
     - Run build_mart in a dry-run mode against the 03:00 ingest_ads partition.
   Rollback:
     - Revert dags/build_mart.py to the previous commit hash.
   Approval status: PENDING_APPROVAL (a human must approve; nothing is applied automatically)
```

**Gate Status:** `PENDING_APPROVAL` | **Auto Execution Allowed:** `False (Human Gate Mandatory)`
**Severity:** `SEV2` | **Failure Class:** SQL or Transformation Errors | **Confidence:** `74%` (`MODERATE_CONFIDENCE`)
**Severity Justification:** Impact: no financial/customer data affected; business decisions at risk; still ongoing (The mart_marketing table is not being updated, which impacts downstream business reporting relying on this mart.); high/critical alerts: 1; SLA breach: 0; Downstream spread: 1 component(s).

## One-Screen Executive Summary
- **What Broke (Symptom):** The mart_marketing table is missing its latest partition because the build_mart DAG sensor timed out waiting for an ingest_ads execution at 01:00, which no longer exists.
- **First Affected Component:** `mart_marketing`
- **Why It Broke (Root Cause):** Likely hypothesis, not yet verified: The build_mart sensor is configured with a static dependency on the 01:00 execution time of ingest_ads. When the ingest_ads schedule was shifted to 03:00 in EV-004, the sensor continued to poll for the 01:00 partition, causing a timeout and preventing the downstream mart_marketing build.
- **Proposed Change (NOT APPLIED):** Modify the sensor logic in build_mart.py to poll for the latest available partition of ingest_ads instead of a fixed execution time, ensuring it adapts to upstream schedule changes.

## P0 Dependency Trace
- **Upstream Chain:** build_mart, ingest_ads
- **Downstream Impact:** mart_marketing
- **Causal Paths:** [['build_mart', 'mart_marketing']]

## Guardrail Compliance
- Read-Only Enforced: `True` (Blocked writes: 0)
- Redacted Before External LLM: `True`
- Secrets/PII Redacted: `0` (none)
- Prompt Injections Quarantined: `0`
- Uncited Claims Rejected: `1`

## Proposed Patch / Action (NOT APPLIED)
```diff

```

## Evidence Citations
- **EV-001** (`logs` / `logs/build_mart#1` @ 2027-02-01T04:00:00Z): Sensor wait_for_ingest timed out after 7200s waiting for ingest_ads run at 01:00
- **EV-002** (`logs` / `logs/ingest_ads#2` @ 2027-02-01T03:20:00Z): Run scheduled 03:00 succeeded, 91000 rows
- **EV-003** (`lineage` / `lineage/dag_topology` @ 2026-12-27T11:14:39.131480Z): ingest_ads --[feeds]--> build_mart; build_mart --[feeds]--> mart_marketing
- **EV-004** (`git_diff` / `git/data-platform/dags/ingest_ads.py@a1f09c3e` @ 2027-01-31T14:00:00Z): Commit a1f09c3e by unknown on data-platform/dags/ingest_ads.py: Shift schedule
- schedule='0 1 * * *'
+ schedule='0 3 * * *'
- **EV-005** (`git_diff` / `git/data-platform/dags/build_mart.py@77bd01aa` @ 2027-01-31T14:00:00Z): Commit 77bd01aa by unknown on data-platform/dags/build_mart.py: Rename task label
- label='load'
+ label='load_marts'