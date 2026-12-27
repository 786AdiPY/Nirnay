# Approval Package — INC-2027-011-08C3: Daily sales totals about 20% low, all jobs green

```text
NIRNAY — INCIDENT REPORT  (INC-2027-011-08C3)

1. INCIDENT DETECTION
   Verdict:        Real incident
   Status:         Confirmed
   Severity:       SEV1
   Failure Domain: Data pipeline

2. ROOT CAUSE
   Probable root cause (74%): Daily sales report underreporting by 21% due to timezone-naive
     timestamp serialization in POS export.
   Causal chain:
     What failed: Timezone conversion error causing data truncation
     Why: The change in EV-006 to serialize event_ts as local IST time without offset causes the
       downstream load_sales_daily process to filter out or misinterpret records that fall outside
       the expected window, leading to a lower row count.
     Impact: The sales_daily_report shows a 21% decrease in daily sales totals compared to the 7-day
       average, despite pipeline jobs reporting success.
   Confidence: 74%
   Observed facts:
     - EV-001: load_sales_daily loaded 78940 rows vs 100000 baseline.
     - EV-002: Pipeline run r-55 reported SUCCESS with 78940 rows.
     - EV-006: Git change 7c1de90a modified event_ts serialization to local IST time.
   To confirm next:
     - Check whether the load_sales_daily job uses a time-based filter that excludes records
       serialized in local IST format without offset
     - Check whether the missing ~21k rows correspond to records that would have been processed if
       UTC offsets were preserved

3. INVESTIGATION EVIDENCE
   Key supporting evidence:
     - EV-001 [metrics: metrics/load_sales_daily/rows_loaded#1] load_sales_daily rows_loaded 78940
       vs 100000 rows (baseline)
     - EV-002 [metadata: execution_history/load_sales_daily/r-55] Pipeline run load_sales_daily
       (SUCCESS): Run r-55 status=SUCCESS, duration=?s, rows_read=?, rows_written=78940.
     - EV-003 [logs: logs/load_sales_daily#1] [INFO] load_sales_daily: Loaded 78940 rows for
       ds=2026-12-19. Status success.
   Timeline:
     2026-12-18 16:00:00  pos_export: Git change 7c1de90a in export/serialize.py: Serialize event_ts as local time (EV-006)
     2026-12-19 11:00:00  sales_daily_report: Git change 11aa22bb in theme.json: Change chart colours (EV-007)
     2026-12-20 01:30:00  pos_export: [INFO] pos_export: Export complete. event_ts written as local time Asia/Kolkata without offset. (EV-004)
     2026-12-20 02:00:00  load_sales_daily: Pipeline run load_sales_daily (SUCCESS) (EV-002)
     2026-12-20 02:00:40  load_sales_daily: [INFO] load_sales_daily: Loaded 78940 rows for ds=2026-12-19. Status success. (EV-003)
     2026-12-20 02:01:00  load_sales_daily: load_sales_daily rows_loaded 78940 vs 100000 rows (baseline) (EV-001)
   Dependency chain: pos_export → load_sales_daily → sales_daily_report
   Affected components: pos_export, load_sales_daily, sales_daily_report
   Surfaced at sales_daily_report; further downstream: load_sales_daily

4. INVESTIGATION STATUS
   Conclusion: Diagnosed
   Next step: Confirm first (read-only): Check whether the load_sales_daily job uses a time-based
     filter that excludes records serialized in local IST format without offset. If confirmed, then
     (after human approval): Revert event_ts serialization to UTC ISO format (proposed, NOT applied)
   Investigation loops:
     - Loop 1: 5 new evidence item(s); went back for: Missing: the change, configuration, provider
       status or source-data record that explains the trigger
     - Loop 2: 2 new evidence item(s)
   Claims rejected for lacking citations:
     - Symptom manifested on sales_daily_report: [sales_daily_report] sales_daily_report total is
       21% below 7-day average.
   LLM calls: detection: 2.3s (ok); hypotheses: 2.9s (ok); hypotheses: 3.5s (ok); rca: 3.5s (ok); resolution_design: 2.8s (ok); review: 2.1s (ok)

5. PROPOSED REMEDIATION (NOT APPLIED)
   Fix: Revert event_ts serialization to UTC ISO format
   Change: Revert the serialization logic in export/serialize.py to use UTC ISO format with offsets
     to ensure compatibility with downstream ingestion filters.
   File/resource: export/serialize.py
   Proposed patch:
     - ts = event.ts.astimezone(IST).strftime('%Y-%m-%d %H:%M:%S')
     + ts = event.ts.astimezone(UTC).isoformat()
   Data reload:
     - Reload or backfill the affected partitions after the fix is deployed (separate step, needs
       approval).
   Risk:
     - HIGH: Reverting serialization may cause schema mismatch if downstream jobs have already
       adapted to IST format.
   Validation:
     - Verify load_sales_daily job configuration for time-based filtering logic.
     - Check if downstream tables have schema constraints enforcing IST format.
     - Run pos_export in staging with the reverted code and validate output format against UTC ISO
       standards.
   Rollback:
     - Revert the code change in export/serialize.py to the IST serialization format.
     - Redeploy the pos_export component.
   Approval status: PENDING_APPROVAL (a human must approve; nothing is applied automatically)
```

**Gate Status:** `PENDING_APPROVAL` | **Auto Execution Allowed:** `False (Human Gate Mandatory)`
**Severity:** `SEV1` | **Failure Class:** Schema or Data-Contract Changes | **Confidence:** `74%` (`MODERATE_CONFIDENCE`)
**Severity Justification:** Impact: financial or customer data affected; business decisions at risk; still ongoing (Sales totals are missing approximately 21% of daily volume, directly impacting financial reporting and business decision-making.); high/critical alerts: 1; SLA breach: 0; Downstream spread: 2 component(s).

## One-Screen Executive Summary
- **What Broke (Symptom):** The sales_daily_report shows a 21% decrease in daily sales totals compared to the 7-day average, despite pipeline jobs reporting success.
- **First Affected Component:** `sales_daily_report`
- **Why It Broke (Root Cause):** Likely hypothesis, not yet verified: The change in EV-006 modified the event_ts serialization to local IST time without an offset. The downstream load_sales_daily job likely uses a time-based filter or partition logic that expects UTC-compliant ISO timestamps; records serialized in local IST format are being incorrectly filtered out or dropped, resulting in the observed 21% data loss.
- **Proposed Change (NOT APPLIED):** Revert the serialization logic in export/serialize.py to use UTC ISO format with offsets to ensure compatibility with downstream ingestion filters.

## P0 Dependency Trace
- **Upstream Chain:** load_sales_daily, pos_export
- **Downstream Impact:** load_sales_daily, sales_daily_report
- **Causal Paths:** [['pos_export', 'load_sales_daily', 'sales_daily_report']]

## Guardrail Compliance
- Read-Only Enforced: `True` (Blocked writes: 0)
- Redacted Before External LLM: `True`
- Secrets/PII Redacted: `0` (none)
- Prompt Injections Quarantined: `0`
- Uncited Claims Rejected: `1`

## Proposed Patch / Action (NOT APPLIED)
```diff
- ts = event.ts.astimezone(IST).strftime('%Y-%m-%d %H:%M:%S')
+ ts = event.ts.astimezone(UTC).isoformat()
```

## Evidence Citations
- **EV-001** (`metrics` / `metrics/load_sales_daily/rows_loaded#1` @ 2026-12-20T02:01:00Z): rows_loaded=78940rows (baseline=100000rows)
- **EV-002** (`metadata` / `execution_history/load_sales_daily/r-55` @ 2026-12-20T02:00:00Z): Run r-55 status=SUCCESS, duration=?s, rows_read=?, rows_written=78940.
- **EV-003** (`logs` / `logs/load_sales_daily#1` @ 2026-12-20T02:00:40Z): Loaded 78940 rows for ds=2026-12-19. Status success.
- **EV-004** (`logs` / `logs/pos_export#2` @ 2026-12-20T01:30:00Z): Export complete. event_ts written as local time Asia/Kolkata without offset.
- **EV-005** (`lineage` / `lineage/dag_topology` @ 2026-12-27T11:17:55.856063Z): pos_export --[feeds]--> load_sales_daily; load_sales_daily --[feeds]--> sales_daily_report
- **EV-006** (`git_diff` / `git/pos-exporter/export/serialize.py@7c1de90a` @ 2026-12-18T16:00:00Z): Commit 7c1de90a by unknown on pos-exporter/export/serialize.py: Serialize event_ts as local time
- ts = event.ts.astimezone(UTC).isoformat()
+ ts = event.ts.astimezone(IST).strftime('%Y-%m-%d %H:%M:%S')
- **EV-007** (`git_diff` / `git/bi-dashboards/theme.json@11aa22bb` @ 2026-12-19T11:00:00Z): Commit 11aa22bb by unknown on bi-dashboards/theme.json: Change chart colours
- blue
+ teal