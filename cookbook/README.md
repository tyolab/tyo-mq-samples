# Cookbook

One focused, runnable script per tyo-mq feature. Each script is self-contained:
it starts its own tyo-mq server in-process on its own port, runs the scenario
with real clients, prints annotated output, and exits.

```bash
node cookbook/01-hello-pubsub.js      # or: npm run cookbook:01
node cookbook/run-all.js              # or: npm run cookbook
```

| Script | Feature | Key API |
|--------|---------|---------|
| `01-hello-pubsub.js` | Basic produce/subscribe | `factory.createProducer()`, `consumer.subscribe(producer, event, handler)` |
| `02-durable-ack.js` | Offline replay, ACK, retry | `{ durable: true, ack: true }`, `{ manual_ack: true, ack_timeout, retry }` |
| `03-topics-wildcards.js` | Hierarchical topics, `+` and `#` wildcards | `{ mode: 'topic' }` |
| `04-consumer-groups.js` | Load balancing across workers | `{ group: 'name' }` |
| `05-broadcast.js` | One copy to every group/realm member | `produce(event, data, { broadcast: 'group' \| 'realm' })` |
| `06-auth-realms.js` | Tokens, roles, realm isolation | `new Server({ auth: ... })`, `new Factory({ auth: { token } })` |
| `07-http-api.js` | Read-only observability endpoints | `new Server({ http_api: { enabled: true } })` |

The scripts silence the server's operational logging (`server.logger.set_level('ERROR')`)
so the demo output stays readable — remove that line to watch the server work.
