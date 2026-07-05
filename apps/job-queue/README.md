# Job queue

A background-job system in one file: a dispatcher produces jobs, a pool of
workers consumes them.

```bash
npm run job-queue
```

![job queue demo output](../../docs/job-queue-terminal.png)

The demo walks through three scenarios:

1. **Consumer group** — two workers subscribe with `{ group: 'workers' }`;
   each live job is delivered to exactly one of them, round-robin.
2. **Durable + ACK** — a worker registers a durable subscription and then
   "crashes". Jobs dispatched while it is down are stored by the server and
   replayed (with ACK) when it reconnects under the same name.
3. **Retry + dead-letter queue** — a poison job's handler never ACKs. The
   server retries on the configured schedule (`ack_timeout`, `retry`), then
   moves the job to the realm's DLQ with a reason, where the demo inspects it
   through the read-only HTTP API (`GET /api/realms/{realm}/dlq`).

Everything runs in one process for convenience. In production the server,
dispatcher, and each worker would be separate processes — the code stays the
same, only the connection host/port changes.
