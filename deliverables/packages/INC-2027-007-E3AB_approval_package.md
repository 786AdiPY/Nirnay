# Approval Package — INC-2027-007-E3AB: Support tickets missing

```text
NIRNAY — INCIDENT REPORT  (INC-2027-007-E3AB)

1. INCIDENT DETECTION
   Verdict:        Real incident
   Status:         Confirmed
   Severity:       SEV1
   Failure Domain: Application

2. ROOT CAUSE
   Probable root cause (74%): Support ticket ingestion job terminates prematurely on HTTP 429 rate
     limits due to improper error handling.
   Causal chain:
     What failed: Rate limit triggered premature job termination
     Why: The pull_tickets job encountered an HTTP 429 rate limit from helpdesk_api, and due to a
       recent code change, it incorrectly treated the error as a terminal condition rather than a
       retryable one, resulting in partial data ingestion.
     Impact: The support_kpis dataset shows significantly lower ticket counts (1000 rows) compared
       to the expected baseline (6400 rows).
   Confidence: 74%
   Observed facts:
     - pull_tickets received HTTP 429 from helpdesk_api (EV-001)
     - pull_tickets stopped pagination and marked run as success (EV-002)
     - pull_tickets ingested 1000 rows vs 6400 baseline (EV-003)
     - Code change 2e90ab55 introduced a break on HTTPError (EV-004)
   To confirm next:
     - Check whether the pull_tickets job is currently failing to ingest the full dataset due to the
       'break' logic in the error handler

3. INVESTIGATION EVIDENCE
   Key supporting evidence:
     - EV-001 [logs: logs/pull_tickets#1] [WARN] pull_tickets: HTTP 429 Retry-After=60 on page 11;
       X-RateLimit-Limit: 10
     - EV-003 [metrics: metrics/pull_tickets/rows#1] pull_tickets rows 1000 vs 6400 (baseline)
     - EV-004 [git_diff: git/data-platform/jobs/pull.py@2e90ab55] Git change 2e90ab55 in
       jobs/pull.py: Error handling
   Timeline:
     2027-01-02 10:00:00  pull_tickets: Git change 2e90ab55 in jobs/pull.py: Error handling (EV-004)
     2027-02-01 01:00:10  pull_tickets: [WARN] pull_tickets: HTTP 429 Retry-After=60 on page 11; X-RateLimit-Limit: 10 (EV-001)
     2027-02-01 01:00:11  pull_tickets: [INFO] pull_tickets: Pagination stopped. Run marked success. (EV-002)
     2027-02-01 01:00:11  pull_tickets: pull_tickets rows 1000 vs 6400 (baseline) (EV-003)
   Dependency chain: pull_tickets → support_kpis
   Affected components: pull_tickets, support_kpis
   Surfaced at pull_tickets; further downstream: support_kpis

4. INVESTIGATION STATUS
   Conclusion: Diagnosed
   Next step: Confirm first (read-only): Check whether the pull_tickets job is currently failing to
     ingest the full dataset due to the 'break' logic in the error handler. If confirmed, then
     (after human approval): Implement exponential backoff and retry for HTTP 429 errors (proposed,
     NOT applied)
   Investigation loops:
     - Loop 1: 5 new evidence item(s)
     - No extra loop: the first pass gathered enough evidence.
   Claims rejected for lacking citations:
     - The ingestion count is significantly lower than the baseline.
   LLM calls: detection: 2.5s (ok); hypotheses: 2.6s (ok); rca: 2.4s (ok); resolution_design: 2.3s (ok); review: 47.6s, 1 retry (ok)

5. PROPOSED REMEDIATION (NOT APPLIED)
   Fix: Implement exponential backoff and retry for HTTP 429 errors
   Change: Replace the 'break' statement in the HTTPError handler with a retry mechanism that
     respects the 'Retry-After' header or implements exponential backoff.
   File/resource: jobs/pull.py
   Proposed patch:
     - except HTTPError:
     -     break
     + except HTTPError as e:
     +     if e.response.status_code == 429:
     +         time.sleep(int(e.response.headers.get('Retry-After', 60)))
     +         # continue pagination logic
     +     else:
     +         raise
   Risk:
     - MEDIUM: Infinite retry loop if Retry-After header is malformed or missing.
     - MEDIUM: Increased load on helpdesk_api due to retries.
   Validation:
     - Verify current pull_tickets job status and logs for HTTP 429 errors.
     - Check if the helpdesk_api is currently reachable and returning expected headers.
     - Run pull_tickets in a staging environment with a mocked helpdesk_api that returns 429 status
       codes.
   Rollback:
     - Revert the code change in jobs/pull.py to the previous version (EV-004).
     - Redeploy the previous version of the pull_tickets job.
   Approval status: PENDING_APPROVAL (a human must approve; nothing is applied automatically)
```

**Gate Status:** `PENDING_APPROVAL` | **Auto Execution Allowed:** `False (Human Gate Mandatory)`
**Severity:** `SEV1` | **Failure Class:** Framework or Application-Code Defects | **Confidence:** `74%` (`MODERATE_CONFIDENCE`)
**Severity Justification:** Impact: financial or customer data affected; business decisions at risk; still ongoing (The job continues to mark itself as successful despite partial data ingestion, leading to stale and incomplete support KPIs.); high/critical alerts: 1; SLA breach: 0; Downstream spread: 1 component(s).

## One-Screen Executive Summary
- **What Broke (Symptom):** The support_kpis dataset shows significantly lower ticket counts (1000 rows) compared to the expected baseline (6400 rows).
- **First Affected Component:** `pull_tickets`
- **Why It Broke (Root Cause):** Leading hypothesis (not yet verified): Likely caused by a code change in jobs/pull.py (EV-004) which introduced a 'break' statement upon encountering an HTTPError. When the helpdesk_api returns an HTTP 429 (Rate Limit) (EV-001), the job terminates the pagination loop and incorrectly marks the run as a success (EV-002), resulting in partial data ingestion (EV-003).
- **Proposed Change (NOT APPLIED):** Replace the 'break' statement in the HTTPError handler with a retry mechanism that respects the 'Retry-After' header or implements exponential backoff.

## P0 Dependency Trace
- **Upstream Chain:** pull_tickets, helpdesk_api
- **Downstream Impact:** support_kpis
- **Causal Paths:** [['pull_tickets', 'support_kpis']]

## Guardrail Compliance
- Read-Only Enforced: `True` (Blocked writes: 0)
- Redacted Before External LLM: `True`
- Secrets/PII Redacted: `0` (none)
- Prompt Injections Quarantined: `0`
- Uncited Claims Rejected: `1`

## Proposed Patch / Action (NOT APPLIED)
```diff
- except HTTPError:
-     break
+ except HTTPError as e:
+     if e.response.status_code == 429:
+         time.sleep(int(e.response.headers.get('Retry-After', 60)))
+         # continue pagination logic
+     else:
+         raise
```

## Evidence Citations
- **EV-001** (`logs` / `logs/pull_tickets#1` @ 2027-02-01T01:00:10Z): HTTP 429 Retry-After=60 on page 11; X-RateLimit-Limit: 10
- **EV-002** (`logs` / `logs/pull_tickets#2` @ 2027-02-01T01:00:11Z): Pagination stopped. Run marked success.
- **EV-003** (`metrics` / `metrics/pull_tickets/rows#1` @ 2027-02-01T01:00:11Z): rows=1000 (baseline=6400)
- **EV-004** (`git_diff` / `git/data-platform/jobs/pull.py@2e90ab55` @ 2027-01-02T10:00:00Z): Commit 2e90ab55 by unknown on data-platform/jobs/pull.py: Error handling
+ except HTTPError:
+     break
- **EV-005** (`lineage` / `lineage/dag_topology` @ 2026-12-27T11:16:07.982850Z): helpdesk_api --[feeds]--> pull_tickets; pull_tickets --[feeds]--> support_kpis