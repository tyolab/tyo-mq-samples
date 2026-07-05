# Audit trail

A compliance service records every event in the realm through **one durable
wildcard subscription** — and the demo proves the trail survives both the
audit service going down *and the message server itself being killed*.

Requires Node 22+ (the SQLite backend uses the built-in `node:sqlite`).

```bash
npm run audit-trail
```

![audit trail demo output](../../docs/audit-trail-terminal.png)

## What happens

1. The server runs as a **separate child process** with
   `{ storage: 'sqlite' }`, persisting queued messages to a file.
2. The audit service subscribes once to everything:

   ```javascript
   audit.subscribe('#', record, { mode: 'topic', durable: true, ack: true });
   ```

3. Two payment events arrive live and are recorded.
4. The audit service disconnects; business continues — two more events are
   produced, and the server queues the audit service's copies in SQLite.
5. **The server process is killed** and restarted against the same SQLite
   file.
6. The audit service reconnects and re-subscribes: the two missed events
   replay from disk, in order, and are ACKed. Nothing was lost.

## Notes

- The same demo with the default in-memory storage would lose the queued
  events at step 5 — the storage line is the whole difference.
- Swap `{ storage: 'redis', storage_options: { url } }` to share the queue
  across a **cluster** of tyo-mq nodes (see docs/CLUSTERING.md in the tyo-mq
  repo).
- The demo deletes its `audit-queue.sqlite` at startup so every run starts
  clean.
