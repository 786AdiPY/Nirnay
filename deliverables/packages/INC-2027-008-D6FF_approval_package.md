# Approval Package — INC-2027-008-D6FF: Store report missing many stores

```text
NIRNAY — INCIDENT REPORT  (INC-2027-008-D6FF)

1. INCIDENT DETECTION
   Verdict:        Real incident
   Status:         Confirmed
   Severity:       SEV1
   Failure Domain: Data pipeline

2. ROOT CAUSE
   Probable root cause (74%): Store report missing 218 stores due to truncated source file from
     vendor SFTP.
   Causal chain:
     What failed: Upstream data truncation at vendor source
     Why: The vendor provided a truncated file to the SFTP server, resulting in fewer rows being
       processed by the downstream pipeline.
     Impact: The store_report dashboard displays only 212 of the expected 430 stores, resulting in
       incomplete reporting.
   Confidence: 74%
   Observed facts:
     - sftp_fetch retrieved a file of 1048576 bytes (EV-004)
     - Baseline file size is 2150000 bytes (EV-002)
   To confirm next:
     - Check whether the file on the vendor SFTP server matches the size of the fetched file
       (1048576 bytes) to confirm if the truncation occurred before or during the fetch

3. INVESTIGATION EVIDENCE
   Key supporting evidence:
     - EV-002 [metrics: metrics/sftp_fetch/file_bytes#2] sftp_fetch file_bytes 1048576 vs 2150000
       (baseline)
     - EV-004 [logs: logs/sftp_fetch#2] [INFO] sftp_fetch: Fetched stores_20270131.csv size=1048576
       bytes (exactly 1 MiB)
   Timeline:
     2027-01-31 14:00:00  store_report: Git change 8c14f6d0 in dash/layout.json: Layout (EV-006)
     2027-02-01 02:50:00  sftp_fetch: sftp_fetch file_bytes 1048576 vs 2150000 (baseline) (EV-002)
     2027-02-01 02:50:00  sftp_fetch: [INFO] sftp_fetch: Fetched stores_20270131.csv size=1048576 bytes (exactly 1 MiB) (EV-004)
     2027-02-01 03:00:00  load_store_file: load_store_file rows 212 vs 430 (baseline) (EV-001)
     2027-02-01 03:00:00  load_store_file: [INFO] load_store_file: Loaded stores_20270131.csv successfully (EV-003)
   Dependency chain: vendor_sftp → sftp_fetch → load_store_file → store_report
   Affected components: vendor_sftp, sftp_fetch, store_report, load_store_file
   Surfaced at store_report; further downstream: sftp_fetch, load_store_file

4. INVESTIGATION STATUS
   Conclusion: Diagnosed
   Next step: Confirm first (read-only): Check whether the file on the vendor SFTP server matches
     the size of the fetched file (1048576 bytes) to confirm if the truncation occurred before or
     during the fetch. If confirmed, then (after human approval): Implement file size validation in
     sftp_fetch (proposed, NOT a…
   Investigation loops:
     - Loop 1: 5 new evidence item(s); went back for: Missing: the change, configuration, provider
       status or source-data record that explains the trigger
     - Loop 2: 1 new evidence item(s)
   Claims rejected for lacking citations:
     - The store_report is missing 218 stores.
   LLM calls: detection: 2.7s (ok); hypotheses: 2.6s (ok); hypotheses: 4.1s (ok); rca: 3.9s (ok); resolution_design: 2.6s (ok); review: 1.9s (ok)

5. PROPOSED REMEDIATION (NOT APPLIED)
   Fix: Implement file size validation in sftp_fetch
   Change: Add a post-fetch validation step to compare the downloaded file size against the expected
     baseline or a manifest file provided by the vendor. If the size does not match, the pipeline
     should fail and alert rather than proceeding with partial data.
   File/resource: sftp_fetch_config
   Data reload:
     - Reload or backfill the affected partitions after the fix is deployed (separate step, needs
       approval).
   Risk:
     - MEDIUM: False positives if vendor file sizes fluctuate naturally.
     - HIGH: Pipeline blockage due to strict validation.
   Validation:
     - Verify current file size on vendor_sftp matches the 1,048,576 bytes observed in EV-002.
     - Confirm baseline size of 2,150,000 bytes is the correct expected value for current data
       volume.
     - Run sftp_fetch with a mock file of 1,048,576 bytes to confirm pipeline failure.
   Rollback:
     - Revert sftp_fetch_config to previous version.
     - Restart sftp_fetch service to apply configuration.
   Approval status: PENDING_APPROVAL (a human must approve; nothing is applied automatically)
```

**Gate Status:** `PENDING_APPROVAL` | **Auto Execution Allowed:** `False (Human Gate Mandatory)`
**Severity:** `SEV1` | **Failure Class:** Data-Quality or Unexpected Source-Data Conditions | **Confidence:** `74%` (`MODERATE_CONFIDENCE`)
**Severity Justification:** Impact: financial or customer data affected; business decisions at risk (The report is missing store data, which impacts business visibility; the failure occurred on a single file load.); high/critical alerts: 1; SLA breach: 0; Downstream spread: 3 component(s).

## One-Screen Executive Summary
- **What Broke (Symptom):** The store_report dashboard displays only 212 of the expected 430 stores, resulting in incomplete reporting.
- **First Affected Component:** `store_report`
- **Why It Broke (Root Cause):** Likely a hypothesis, not yet verified: The source file 'stores_20270131.csv' was truncated at the vendor source or during transit, as the fetched file size is 1,048,576 bytes (exactly 1 MiB) compared to the baseline of 2,150,000 bytes. This truncation causes the downstream load_store_file process to ingest fewer records, leading to the missing data in the final report.
- **Proposed Change (NOT APPLIED):** Add a post-fetch validation step to compare the downloaded file size against the expected baseline or a manifest file provided by the vendor. If the size does not match, the pipeline should fail and alert rather than proceeding with partial data.

## P0 Dependency Trace
- **Upstream Chain:** load_store_file, sftp_fetch, vendor_sftp
- **Downstream Impact:** sftp_fetch, load_store_file, store_report
- **Causal Paths:** [['vendor_sftp', 'sftp_fetch', 'load_store_file', 'store_report']]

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
- **EV-001** (`metrics` / `metrics/load_store_file/rows#1` @ 2027-02-01T03:00:00Z): rows=212 (baseline=430)
- **EV-002** (`metrics` / `metrics/sftp_fetch/file_bytes#2` @ 2027-02-01T02:50:00Z): file_bytes=1048576 (baseline=2150000)
- **EV-003** (`logs` / `logs/load_store_file#1` @ 2027-02-01T03:00:00Z): Loaded stores_20270131.csv successfully
- **EV-004** (`logs` / `logs/sftp_fetch#2` @ 2027-02-01T02:50:00Z): Fetched stores_20270131.csv size=1048576 bytes (exactly 1 MiB)
- **EV-005** (`lineage` / `lineage/dag_topology` @ 2026-12-27T11:17:05.708288Z): vendor_sftp --[feeds]--> sftp_fetch; sftp_fetch --[feeds]--> load_store_file; load_store_file --[feeds]--> store_report
- **EV-006** (`git_diff` / `git/data-platform/dash/layout.json@8c14f6d0` @ 2027-01-31T14:00:00Z): Commit 8c14f6d0 by unknown on data-platform/dash/layout.json: Layout
+ new tile