# rides-api: notes

See INTEGRATION.md first: server.js and the route need small edits, because the
application source was not provided.

## Task 1: problems and fixes

| Problem | Fix and why |
|---|---|
| npm token in build arg, image history and `.npmrc` | BuildKit secret mount, never written to a layer |
| Token echoed in CI | Line removed; secrets passed as environment variables |
| `DATABASE_URL` password in the image | Removed; read from a Kubernetes Secret |
| Placeholder `JWT_SECRET` in the manifest | Read from a Kubernetes Secret |
| Pull requests ran push and deploy | PRs run tests only, with no secrets |
| No approval or deploy lock | `production` environment and a concurrency group |
| Broad token and long-lived `GHCR_TOKEN` | `permissions:` block and `GITHUB_TOKEN` |
| Kubeconfig left in the workspace | Written with mode 600 outside it, then removed |
| Action pinned to a movable tag | Pinned to a commit SHA |
| `latest` tag, so rollback could not work | Commit tag, deployed by digest |
| `rollout restart`, no verification | Removed; `rollout status` must succeed |
| `maxUnavailable: 2`, `maxSurge: 0` | 0 and 1, so capacity never drops during a rollout |
| No probes | Startup, readiness (`/ready`), liveness (`/healthz`) |
| No graceful shutdown | SIGTERM drain, `preStop` delay, 45s grace period |
| `npm start` as entry process | `node server.js`, so the signal reaches Node |
| `node:latest`, `npm install`, single stage | Node 26 slim, `npm ci`, two stages |
| `COPY . .` with no ignore file | `.dockerignore`; dependencies copied first |
| Root container, default token mounted | UID 1000, no capabilities, no service account token |
| No resources, disruption budget or spread | Requests, limits, PDB, spread rule |

Not done: read-only root filesystem (the app's write paths are unknown), image
scanning, a smoke test (no public URL given), a short-lived cluster login (cloud unknown).

## Before the first deploy

1. Apply INTEGRATION.md.
2. Check the live replica count: `kubectl get deploy rides-api`. The manifest says 3
   (Task 1), but Task 2 describes 5. Set the right number, or applying may scale down.
3. Create the Secret from a file kept outside the repo, then delete the file:
   `kubectl create secret generic rides-api-secrets --from-env-file=/secure/rides.env`
   (keys `DATABASE_URL`, `JWT_SECRET`; no quotes around values).
4. In GitHub, add `NPM_TOKEN` and `KUBECONFIG`, protect the `production` environment,
   and give this repository write access to the GHCR package.
5. Confirm the cluster can already pull the image (no `imagePullSecrets` is set here).

## Leaked secrets

Treat all of these as compromised. Removing lines does not remove Git history or old images.

1. Rotate the database password, then update the Secret and restart the pods.
   The running old pods have the old password built in, so plan this with the first
   new deploy, or use a second database user to avoid an outage.
2. Revoke the npm token and issue a read-only one.
3. Replace the JWT secret with a long random value. Users must log in again.
4. Revoke the old `GHCR_TOKEN`. Replace the kubeconfig credential if logs or access
   records suggest exposure.
5. Delete old images from GHCR and old CI logs, after saving what an investigation needs.
6. Check database and registry access logs for unknown use.

## Rollback

    kubectl rollout undo deployment/rides-api
    kubectl rollout status deployment/rides-api --timeout=300s

For a specific version: `kubectl rollout history deployment/rides-api`, then add
`--to-revision=N`. Undo does not reverse database migrations or Secret changes.

The first new release cannot safely roll back to the old setup: that template uses
`latest` and relies on the password built into the old image. Rollback is dependable
from the second release onwards.

## Task 2

### 1. Root cause
The v2.14.0 receipt route takes a connection, runs `BEGIN`, and never releases it on
a 404 or an error. Evidence:
- idle in transaction: 0 → 94; total connections: 31 → 100
- idle sessions, about 19 minutes old, last ran `SELECT * FROM receipts ...`
- logs show receipt 404s and an `issued_at` render error
- other routes fail after 30s with `timeout exceeded when trying to connect`
- postgres: `too many clients already`

The 01:30 job is the likely trigger (first run since the 18:05 release), but the logs
do not name the caller. 5 pods × 20 = 100 = `max_connections` left no headroom.

### 2. Next 15 minutes
Assumes the job is a CronJob named `receipt-reminder` and the database role is `app`.

1. Stop the trigger:

       kubectl patch cronjob receipt-reminder -p '{"spec":{"suspend":true}}'
       kubectl get jobs
       kubectl delete job <running-receipt-reminder-job>

2. Save evidence:

       psql "$DB_ADMIN_URL" -f ops/db-checks.sql > incident-db.txt
       kubectl logs -l app=rides-api --since=45m --tail=-1 --prefix > incident-api.log

3. Check that revision 41 points to a fixed tag or digest, not `latest`:

       kubectl rollout history deployment/rides-api --revision=41

4. Free database slots, so new pods can connect:

       SELECT pg_terminate_backend(pid) FROM pg_stat_activity
       WHERE datname = 'rides' AND usename = 'app'
         AND state LIKE 'idle in transaction%'
         AND state_change < now() - interval '5 minutes';

   This may crash some old pods, and it does not repair their pools.
5. Roll back, which also restarts the pods:

       kubectl rollout undo deployment/rides-api --to-revision=41
       kubectl rollout status deployment/rides-api --timeout=180s

   If revision 41 uses `latest`, set a known good v2.13.2 image instead:
   `kubectl set image deployment/rides-api api=<image@digest>`.
6. Verify error rate, latency and idle sessions. Tell the team that the download
   endpoint is gone and receipt emails are paused.

If `psql` is refused for lack of slots, run `kubectl rollout restart deployment/rides-api`
to drop the connections, then continue.

### 3. Permanent fix
- Code: use `pool.query` for the single `SELECT`, with no explicit transaction, and
  render after the connection is returned (`routes/receipts.js`).
- Pool: max 10 per pod (40 at 3 replicas plus surge, 60 at 5), 5s connect timeout,
  statement and idle-transaction timeouts (`db.js`).
- Still needed: fix the bad `issued_at` data or parsing; limit the job's concurrency
  and record sent receipts, after reading its code.
- Before resuming the job, run it against the fix in staging. Then work out which
  emails were missed or duplicated.

### 4. Alerts and checks (`ops/alerts.yaml`)
Idle-in-transaction sessions, long transactions, connections above 80%, 5xx rate and
p95 latency. The idle-session alert would probably have fired within minutes of 01:42.
Also test a 404 and a render failure in CI, and run the job in staging before releases.

### 5. Reply to the teammate
"Let's not. The sessions are leaked, not busy: database CPU is 12%. Raising the limit
to 500 needs more database memory and may need a restart. Ten pods at 20 each means
more pools for the same bug to fill, and only delays the failure. Let's stop the job,
clear the stuck sessions and roll back."

### 6. Postmortem (draft)
1. Impact: slow and failing requests; at 02:00, 14% 5xx and p95 9.1s. End time: TBD.
2. Cause: the v2.14.0 receipt route leaked connections on 404s and errors.
3. Trigger (likely): the 01:30 receipt-reminder job; confirm from its logs.
4. Contributing: pools equalled the database limit; no transaction timeout.
5. Fix: stop the job, clear sessions, roll back; then release the corrected route.
6. Prevention: failure-path tests, timeouts, a connection budget, database alerts.
7. Follow-up (owners TBD): missed or duplicate emails, `issued_at` data, job limits.

## What was checked
- 5 unit tests pass (`node --test test/*.test.js`), on Node 22.
- Against local PostgreSQL 16: the old handler left 5 sessions stuck and ran out of
  connections; the new one released its connections.
- `hadolint`, `actionlint`, `kubeconform` and `promtool check rules` pass.
- **Not checked:** image build (Docker Hub was unreachable), a real cluster rollout,
  the workflow on GitHub, the alerts against real metrics, the real application.
