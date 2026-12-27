# Approval Package — INC-2027-005-C714: CRM sync stopped

```text
NIRNAY — INCIDENT REPORT  (INC-2027-005-C714)

1. INCIDENT DETECTION
   Verdict:        Real incident
   Status:         Confirmed
   Severity:       SEV1
   Failure Domain: Security / Access (authentication)

2. ROOT CAUSE
   Probable root cause (74%): CRM sync pipeline failing due to expired SSL certificate on crm-
     db.internal.
   Causal chain:
     What failed: Expired SSL certificate on crm-db
     Why: The crm_sync service is failing to establish a secure connection to crm_db due to an
       expired SSL certificate on the database server, preventing data synchronization.
     Impact: The crm_sync job is failing to update crm_contacts, with logs indicating SSL handshake
       failures since midnight.
   Confidence: 74%
   Observed facts:
     - crm_sync logs report SSL certificate expiration for crm-db.internal:5432 (EV-001)
     - TCP connectivity to crm-db.internal:5432 is functional (EV-002)
   To confirm next:
     - Check whether the crm-db.internal:5432 endpoint is currently presenting an expired
       certificate

3. INVESTIGATION EVIDENCE
   Key supporting evidence:
     - EV-001 [logs: logs/crm_sync#1] [ERROR] crm_sync: SSL: CERTIFICATE_VERIFY_FAILED: certificate
       has expired (crm-db.internal:5432)
     - EV-002 [logs: logs/crm_sync#2] [INFO] crm_sync: TCP connect to crm-db.internal:5432 ok,
       password=[REDACTED:CREDENTIAL]
   Timeline:
     2027-01-31 14:00:00  crm_sync: Git change 6fa3c2b9 in requirements.txt: Bump logging lib (EV-003)
     2027-02-01 00:05:00  crm_sync: [ERROR] crm_sync: SSL: CERTIFICATE_VERIFY_FAILED: certificate has expired (crm-db.internal:543… (EV-001)
     2027-02-01 00:05:30  crm_sync: [INFO] crm_sync: TCP connect to crm-db.internal:5432 ok, password=[REDACTED:CREDENTIAL] (EV-002)
   Dependency chain: crm_db → crm_sync → crm_contacts
   Affected components: crm_db, crm_sync, crm_contacts
   Surfaced at crm_sync; further downstream: crm_contacts

4. INVESTIGATION STATUS
   Conclusion: Diagnosed
   Next step: Confirm first (read-only): Check whether the crm-db.internal:5432 endpoint is
     currently presenting an expired certificate. If confirmed, then (after human approval): Renew
     SSL certificate on crm-db (proposed, NOT applied)
   Investigation loops:
     - Loop 1: 4 new evidence item(s)
     - No extra loop: the first pass gathered enough evidence.
   LLM calls: detection: 1.6s (ok); hypotheses: 2.9s (ok); rca: 1.9s (ok); resolution_design: 1.8s (ok); review: 1.2s (ok)

5. PROPOSED REMEDIATION (NOT APPLIED)
   Fix: Renew SSL certificate on crm-db
   Change: Renew the SSL certificate for the crm-db.internal database endpoint and restart the
     database service to apply the new certificate.
   File/resource: crm-db.internal:5432
   Risk:
     - HIGH: Database service downtime during restart.
     - MEDIUM: Certificate mismatch if client trust store is not updated.
   Validation:
     - Verify current certificate expiration date using openssl s_client -connect crm-
       db.internal:5432 -showcerts
     - Attempt connection to crm-db from a test client using the new certificate
   Rollback:
     - Revert to the previous certificate file if the new one is invalid
     - Restart crm-db service
   Approval status: PENDING_APPROVAL (a human must approve; nothing is applied automatically)
```

**Gate Status:** `PENDING_APPROVAL` | **Auto Execution Allowed:** `False (Human Gate Mandatory)`
**Severity:** `SEV1` | **Failure Class:** Authentication, Permissions, Connectivity | **Confidence:** `74%` (`MODERATE_CONFIDENCE`)
**Severity Justification:** Impact: financial or customer data affected; business decisions at risk; still ongoing (CRM data synchronization is halted, preventing updates to customer records used for business operations.); high/critical alerts: 1; SLA breach: 0; Downstream spread: 2 component(s).

## One-Screen Executive Summary
- **What Broke (Symptom):** The crm_sync job is failing to update crm_contacts, with logs indicating SSL handshake failures since midnight.
- **First Affected Component:** `crm_sync`
- **Why It Broke (Root Cause):** Likely hypothesis, not yet verified: The SSL certificate on the crm-db.internal:5432 endpoint has expired, causing the crm_sync client to reject the connection during the TLS handshake, preventing data synchronization.
- **Proposed Change (NOT APPLIED):** Renew the SSL certificate for the crm-db.internal database endpoint and restart the database service to apply the new certificate.

## P0 Dependency Trace
- **Upstream Chain:** crm_sync, crm_db
- **Downstream Impact:** crm_sync, crm_contacts
- **Causal Paths:** [['crm_db', 'crm_sync', 'crm_contacts']]

## Guardrail Compliance
- Read-Only Enforced: `True` (Blocked writes: 0)
- Redacted Before External LLM: `True`
- Secrets/PII Redacted: `3` (KEY_VALUE_SECRET)
- Prompt Injections Quarantined: `0`
- Uncited Claims Rejected: `0`

## Proposed Patch / Action (NOT APPLIED)
```diff

```

## Evidence Citations
- **EV-001** (`logs` / `logs/crm_sync#1` @ 2027-02-01T00:05:00Z): SSL: CERTIFICATE_VERIFY_FAILED: certificate has expired (crm-db.internal:5432)
- **EV-002** (`logs` / `logs/crm_sync#2` @ 2027-02-01T00:05:30Z): TCP connect to crm-db.internal:5432 ok, password=[REDACTED:CREDENTIAL]
- **EV-003** (`git_diff` / `git/data-platform/requirements.txt@6fa3c2b9` @ 2027-01-31T14:00:00Z): Commit 6fa3c2b9 by unknown on data-platform/requirements.txt: Bump logging lib
- structlog==24.1
+ structlog==24.2
- **EV-004** (`lineage` / `lineage/dag_topology` @ 2026-12-27T11:15:47.491329Z): crm_db --[feeds]--> crm_sync; crm_sync --[feeds]--> crm_contacts