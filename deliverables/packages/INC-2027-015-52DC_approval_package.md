# Approval Package — INC-2027-015-52DC: Streaming data delayed

```text
NIRNAY — INCIDENT REPORT  (INC-2027-015-52DC)

1. INCIDENT DETECTION
   Verdict:        Real incident
   Status:         Confirmed
   Severity:       SEV2
   Failure Domain: Infrastructure

2. ROOT CAUSE
   Probable root cause (74%): Dataflow pipeline lag due to GCP resource exhaustion in us-central1-a
     preventing worker autoscaling.
   Causal chain:
     What failed: GCP Resource Exhaustion causing Dataflow worker scaling failure
     Why: The Dataflow pipeline failed to scale up to meet demand due to a regional resource
       exhaustion in us-central1-a, leading to a backlog in Pub/Sub and subsequent dashboard lag.
     Impact: Realtime dashboard is experiencing 55 minutes of data lag, caused by a growing Pub/Sub
       backlog.
   Confidence: 74%
   Observed facts:
     - Dataflow workers are at 2 instead of 20 (EV-001)
     - Pub/Sub oldest unacked message age is 3300s (EV-002)
     - ZONE_RESOURCE_POOL_EXHAUSTED error occurred in us-central1-a (EV-003)
     - GCP reported capacity disruption in us-central1 (EV-004)
   To confirm next:
     - Check whether the Dataflow job is currently attempting to scale up in alternative zones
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
   Next step: Confirm first (read-only): Check whether the Dataflow job is currently attempting to
     scale up in alternative zones. If confirmed, then (after human approval): Update Dataflow job
     to use regional or multi-zone placement (proposed, NOT applied)
   Investigation loops:
     - Loop 1: 5 new evidence item(s); went back for: Missing: the change, configuration, provider
       status or source-data record that explains the trigger
     - Loop 2: 1 new evidence item(s)
   Claims rejected for lacking citations:
     - Symptom manifested on realtime_dashboard: [realtime_dashboard] Dashboard lag 55 minutes
   LLM calls: detection: 1.3s (ok); hypotheses: 4.4s (ok); hypotheses: 2.6s (ok); rca: 2.1s (ok); resolution_design: 2.5s (ok); review: 4.8s (ok)

5. PROPOSED REMEDIATION (NOT APPLIED)
   Fix: Update Dataflow job to use regional or multi-zone placement
   Change: Modify the Dataflow job configuration to remove zone-specific constraints (e.g., us-
     central1-a) and enable regional or multi-zone worker placement to bypass localized capacity
     exhaustion.
   File/resource: dataflow_job_config
   Risk:
     - MEDIUM: Job restart may cause temporary data processing interruption.
     - LOW: Increased cross-zone latency affecting throughput.
   Validation:
     - Verify current Dataflow job configuration for explicit zone flags.
     - Confirm Pub/Sub backlog is still growing via EV-002.
     - Deploy configuration change to a non-production Dataflow job instance.
   Rollback:
     - Revert the Dataflow job configuration to the previous zone-specific setting.
     - Restart the Dataflow job to apply the original configuration.
   Approval status: PENDING_APPROVAL (a human must approve; nothing is applied automatically)
```

**Gate Status:** `PENDING_APPROVAL` | **Auto Execution Allowed:** `False (Human Gate Mandatory)`
**Severity:** `SEV2` | **Failure Class:** GCP Service Degradation or Misconfiguration | **Confidence:** `74%` (`MODERATE_CONFIDENCE`)
**Severity Justification:** Impact: no financial/customer data affected; business decisions at risk; still ongoing (The dashboard is stale by 55 minutes, impacting real-time operational decision-making.); high/critical alerts: 1; SLA breach: 0; Downstream spread: 1 component(s).

## One-Screen Executive Summary
- **What Broke (Symptom):** Realtime dashboard is experiencing 55 minutes of data lag, caused by a growing Pub/Sub backlog.
- **First Affected Component:** `dataflow_stream`
- **Why It Broke (Root Cause):** Likely hypothesis, not yet verified: The Dataflow job is constrained to the us-central1-a zone, which is experiencing a capacity disruption (EV-004), resulting in a ZONE_RESOURCE_POOL_EXHAUSTED error (EV-003) that prevents the pipeline from scaling up to its required 20 workers (EV-001), causing the Pub/Sub backlog to accumulate (EV-002).
- **Proposed Change (NOT APPLIED):** Modify the Dataflow job configuration to remove zone-specific constraints (e.g., us-central1-a) and enable regional or multi-zone worker placement to bypass localized capacity exhaustion.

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
- **EV-005** (`lineage` / `lineage/dag_topology` @ 2026-12-27T11:19:46.034864Z): pubsub_sub --[feeds]--> dataflow_stream; dataflow_stream --[feeds]--> realtime_dashboard
- **EV-006** (`git_diff` / `git/data-platform/README.md@0b5e9d14` @ 2027-01-31T14:00:00Z): Commit 0b5e9d14 by unknown on data-platform/README.md: Docs
+ add owner