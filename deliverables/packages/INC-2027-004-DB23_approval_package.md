# Approval Package — INC-2027-004-DB23: Streaming data delayed

```text
NIRNAY — INCIDENT REPORT  (INC-2027-004-DB23)

1. INCIDENT DETECTION
   Verdict:        Real incident
   Status:         Confirmed
   Severity:       SEV2
   Failure Domain: Infrastructure

2. ROOT CAUSE
   Probable root cause (74%): Dataflow streaming pipeline lag due to GCP regional resource
     exhaustion in us-central1-a.
   Causal chain:
     What failed: GCP Regional Resource Exhaustion
     Why: Dataflow worker scaling is blocked by a regional capacity shortage in us-central1-a,
       causing Pub/Sub backlog and dashboard lag.
     Impact: The realtime_dashboard is experiencing a 55-minute data lag caused by a significant
       backlog in the Pub/Sub subscription.
   Confidence: 74%
   Observed facts:
     - Dataflow workers are at 2 instead of 20 (EV-001)
     - Pub/Sub oldest unacked message age is 3300s (EV-002)
     - Dataflow logs report ZONE_RESOURCE_POOL_EXHAUSTED (EV-003)
     - GCP status reports capacity disruption in us-central1 (EV-004)
   To confirm next:
     - Check whether the Dataflow job has successfully scaled up to its baseline worker count since
       the initial error
     - Check whether the Pub/Sub backlog is currently decreasing

3. INVESTIGATION EVIDENCE
   Key supporting evidence:
     - EV-001 [metrics: metrics/dataflow_stream/workers#1] dataflow_stream workers 2 vs 20
       (baseline)
     - EV-003 [logs: logs/dataflow_stream#1] [ERROR] dataflow_stream: ZONE_RESOURCE_POOL_EXHAUSTED:
       unable to create workers in us-central1-a
     - EV-002 [metrics: metrics/pubsub_sub/oldest_unacked_age_s#2] pubsub_sub oldest_unacked_age_s
       3300 vs 30 (baseline)
   Timeline:
     2027-01-31 14:00:00  dataflow_stream: Git change 0b5e9d14 in README.md: Docs (EV-006)
     2027-02-01 08:00:00  gcp_status: [WARN] gcp_status: Compute Engine capacity disruption reported in us-central1 (EV-004)
     2027-02-01 08:05:00  dataflow_stream: [ERROR] dataflow_stream: ZONE_RESOURCE_POOL_EXHAUSTED: unable to create workers in us-central1… (EV-003)
     2027-02-01 08:30:00  dataflow_stream: dataflow_stream workers 2 vs 20 (baseline) (EV-001)
     2027-02-01 08:30:00  pubsub_sub: pubsub_sub oldest_unacked_age_s 3300 vs 30 (baseline) (EV-002)
   Dependency chain: dataflow_stream → realtime_dashboard
   Affected components: dataflow_stream, pubsub_sub, realtime_dashboard
   Surfaced at dataflow_stream; further downstream: realtime_dashboard

4. INVESTIGATION STATUS
   Conclusion: Diagnosed
   Next step: Confirm first (read-only): Check whether the Dataflow job has successfully scaled up
     to its baseline worker count since the initial error. If confirmed, then (after human
     approval): Wait for GCP capacity restoration or trigger manual zone migration (proposed, NOT
     applied)
   Investigation loops:
     - Loop 1: 5 new evidence item(s); went back for: stronger evidence
     - Loop 2: 1 new evidence item(s)
   Claims rejected for lacking citations:
     - Symptom manifested on realtime_dashboard: [realtime_dashboard] Dashboard lag 55 minutes
   LLM calls: detection: 1.1s (ok); hypotheses: 2.3s (ok); hypotheses: 2.2s (ok); rca: 2.5s (ok); resolution_design: 2.1s (ok); review: 1.6s (ok)

5. PROPOSED REMEDIATION (NOT APPLIED)
   Fix: Wait for GCP capacity restoration or trigger manual zone migration
   Change: Monitor GCP status for capacity restoration. If the issue persists, update the Dataflow
     job configuration to use a different zone (e.g., us-central1-b or c) to bypass the exhausted
     resource pool in us-central1-a.
   File/resource: Dataflow Job Configuration
   Risk:
     - MEDIUM: Migration to a new zone may also face resource exhaustion.
     - MEDIUM: Dataflow job restart may cause temporary processing gaps.
   Validation:
     - Verify current worker count via Dataflow API.
     - Check GCP status dashboard for capacity in us-central1-b/c.
     - Deploy a test Dataflow job with identical configuration in the target zone.
   Rollback:
     - Revert Dataflow job configuration to original zone (us-central1-a).
     - Restart Dataflow job if necessary.
   Approval status: APPROVED (a human must approve; nothing is applied automatically)
```

**Gate Status:** `APPROVED` | **Auto Execution Allowed:** `False (Human Gate Mandatory)`
**Severity:** `SEV2` | **Failure Class:** GCP Service Degradation or Misconfiguration | **Confidence:** `74%` (`MODERATE_CONFIDENCE`)
**Severity Justification:** Impact: no financial/customer data affected; business decisions at risk; still ongoing (The pipeline is currently under-provisioned and the Pub/Sub backlog remains high, causing stale data in the dashboard.); high/critical alerts: 1; SLA breach: 0; Downstream spread: 1 component(s).

## One-Screen Executive Summary
- **What Broke (Symptom):** The realtime_dashboard is experiencing a 55-minute data lag caused by a significant backlog in the Pub/Sub subscription.
- **First Affected Component:** `dataflow_stream`
- **Why It Broke (Root Cause):** Likely hypothesis, not yet verified: The Dataflow job is unable to scale to its required worker count (20) because of a ZONE_RESOURCE_POOL_EXHAUSTED error in us-central1-a, which prevents the pipeline from processing the Pub/Sub backlog at the necessary throughput.
- **Proposed Change (NOT APPLIED):** Monitor GCP status for capacity restoration. If the issue persists, update the Dataflow job configuration to use a different zone (e.g., us-central1-b or c) to bypass the exhausted resource pool in us-central1-a.

## P0 Dependency Trace
- **Upstream Chain:** dataflow_stream, pubsub_sub
- **Downstream Impact:** realtime_dashboard
- **Causal Paths:** [['dataflow_stream', 'realtime_dashboard']]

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
- **EV-001** (`metrics` / `metrics/dataflow_stream/workers#1` @ 2027-02-01T08:30:00Z): workers=2 (baseline=20)
- **EV-002** (`metrics` / `metrics/pubsub_sub/oldest_unacked_age_s#2` @ 2027-02-01T08:30:00Z): oldest_unacked_age_s=3300 (baseline=30)
- **EV-003** (`logs` / `logs/dataflow_stream#1` @ 2027-02-01T08:05:00Z): ZONE_RESOURCE_POOL_EXHAUSTED: unable to create workers in us-central1-a
- **EV-004** (`logs` / `logs/gcp_status#2` @ 2027-02-01T08:00:00Z): Compute Engine capacity disruption reported in us-central1
- **EV-005** (`lineage` / `lineage/dag_topology` @ 2026-12-27T11:15:35.067975Z): pubsub_sub --[feeds]--> dataflow_stream; dataflow_stream --[feeds]--> realtime_dashboard
- **EV-006** (`git_diff` / `git/data-platform/README.md@0b5e9d14` @ 2027-01-31T14:00:00Z): Commit 0b5e9d14 by unknown on data-platform/README.md: Docs
+ add owner