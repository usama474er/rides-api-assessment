# Prompts

Tool: Claude (Anthropic), model Claude Sonnet 5.6.

The prompts are in order and as typed, typos included. In prompt 1, the upload path
of the attached assessment is shortened to its file name.

## 1
```text
@DevOps-Assessment.pdf Act as a senior DevOps Enginner.

I've reviewed the assessment and noticed several issues myself: exposed npm credentials, hardcoded database secrets, use of node:latest, unsafe rolling update settings (maxUnavailable: 2, maxSurge: 0), missing health probes and hardcoded JWT credentials. I also noticed the GitHub Actions workflow uses the latest image tag and the Node.js server has no visible graceful shutdown handling. Can you independently verify these findings against the supplied files and identify any additional security, deployment or reliability problems I've missed? Please challenge my observations where necessary, distinguish confirmed issues from potential risks, and explain the production impact of each finding. Don't modify any files yet, I want to complete the investigation first.
```

## 2
```text
I've noticed some questionable practices in the supplied Dockerfile, particularly the npm token handling, hardcoded DATABASE_URL, node:latest and COPY . . approach. Can you review these areas in detail and identify any additional Docker security, image optimisation or build reproducibility issues? Verify my observations and explain what else an experienced DevOps engineer would flag. Don't rewrite the Dockerfile yet.
```

## 3
```text
While reviewing the deployment workflow, I noticed the npm token is echoed, Docker uses a build argument for credentials, and images are tagged as latest. I'm also concerned about GHCR authentication, kubeconfig handling and deployment verification. Can you validate these concerns and identify other CI/CD security or reliability weaknesses in the existing workflow? Please explain the risks without implementing changes yet.
```

## 4
```text
The Kubernetes configuration has three replicas, maxUnavailable set to 2, maxSurge set to 0, no health probes and a hardcoded JWT secret. I'm concerned this configuration cannot guarantee zero-downtime deployments. Can you verify this and investigate other problems involving pod availability, startup readiness, resource management, graceful termination, security contexts and rollback behaviour? Identify anything I've missed without changing the manifests.
```

## 5
```text
I also noticed that server.js only calls app.listen() and doesn't show any shutdown handling. I'm concerned about what happens to active requests and database connections when Kubernetes terminates a pod. Can you investigate the application lifecycle requirements for this deployment and identify any additional reliability issues that should be addressed? Keep this as a technical review for now, without writing replacement code.
```

## 6
```text
I've reviewed the 2 AM incident metrics and logs. My initial suspicion is that the new PDF endpoint introduced in v2.14.0 is leaking PostgreSQL connections, particularly because 94 out of 100 connections are idle in transaction. I also noticed the nightly receipt-reminder job started shortly before the latency increase. Can you verify this diagnosis against the evidence, challenge any assumptions and identify other possible contributing factors? Don't suggest fixes yet; I want to establish the actual root cause first.
```

## 7
```text
I've inspected the new PDF endpoint and noticed that client.release() isn't called when a receipt is missing or PDF rendering fails. The transaction also stays open during PDF generation. Can you examine every execution path
```

## 8
```text
One thing that concerns me is the database connection capacity: five pods each have a pool maximum of 20, while PostgreSQL allows only 100 connections. This leaves no obvious headroom for background jobs or administration. Can you investigate how this configuration contributes to the incident and identify any other database-side risks? Please use the actual assessment figures .
```

## 9
```text
The receipt-reminder job has been running nightly for months, but the slowdown started after v2.14.0 introduced PDF generation. I suspect the new endpoint exposed a weakness in how the background job processes requests. Can you investigate the relationship between the job and the incident, including concurrency, request volume, database usage and PDF rendering? Clearly distinguish what the assessment proves from what needs further investigation.
```

## 10
```text
I’m ready to move into implementation based on the investigation we’ve completed. Create the actual files needed for both Task 1 and Task 2 of the assessment.
For Task 1, implement the agreed Dockerfile, GitHub Actions workflow, Kubernetes manifests, and application lifecycle improvements. Address secret handling, safe deployments, readiness/liveness probes, graceful shutdown, resource limits, and reliable rollback.
For Task 2, implement the PostgreSQL client cleanup and transaction-handling fix for the PDF endpoint, appropriate pool configuration, and the operational checks and alerts we discussed. Also create the required incident postmortem and operational documentation.
Before creating anything, inspect the existing project structure and preserve working functionality. Don't invent missing application details or credentials. Clearly identify any assumptions or placeholders.
Create complete, production-conscious files rather than snippets. Explain each file created or changed and why. Do not claim anything has been tested unless you actually run the relevant checks.
Finally, update PROMPTS.md with this exact prompt and the prompts we actually used
```
