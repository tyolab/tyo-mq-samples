# tyo-mq samples

Runnable, self-contained examples for **[tyo-mq](https://github.com/tyolab/tyo-mq)** —
a distributed pub/sub messaging service built on socket.io, with opt-in durable
delivery (ACK / retry / dead-letter queue), MQTT-style topic wildcards, consumer
groups, broadcast, multi-tenant auth realms, clustering, and a read-only HTTP
observability API.

Every sample starts its own tyo-mq server in-process, so there is nothing to set
up: clone, install, run.

```bash
git clone https://github.com/tyolab/tyo-mq-samples.git
cd tyo-mq-samples
npm install

npm run job-queue     # the 60-second tour: groups, durability, retry, DLQ
```

## Mini-apps

| App | Run | What it shows |
|-----|-----|---------------|
| [Job queue](apps/job-queue) | `npm run job-queue` | A dispatcher and a worker pool: consumer-group load balancing, durable delivery with ACK, retry of a poison job, and inspecting the dead-letter queue over the HTTP API |
| [Webhook delivery](apps/webhook-delivery) | `npm run webhook-delivery` | Stripe-style webhooks: signed POSTs to customer endpoints, ACK on 2xx, retry with backoff while an endpoint is down, DLQ when it stays dead |
| [Browser chat](apps/chat) | `npm run chat` | A real-time chat page using the browserified tyo-mq client — the backend is a plain tyo-mq server with zero chat-specific code |
| [IoT telemetry](apps/iot-telemetry) | `node apps/iot-telemetry/demo.js` | Simulated devices on hierarchical topics, one wildcard subscription monitoring the whole fleet, and targeted commands back to a hot device |
| [Microservices events](apps/microservices) | `node apps/microservices/demo.js` | Four separate Node processes (storefront → order → inventory → email) integrating through events, with no direct calls between services |

The chat app in action — two browser windows talking through tyo-mq:

![tyo-mq chat demo](docs/chat-screenshot.png)

## Cookbook

One focused, runnable script per feature. Run them all with `npm run cookbook`,
or individually:

| # | Run | Feature |
|---|-----|---------|
| 01 | `npm run cookbook:01` | Hello pub/sub — server, producer, consumer in ~30 lines |
| 02 | `npm run cookbook:02` | Durable delivery and ACK — offline replay, manual ACK, retry |
| 03 | `npm run cookbook:03` | Topic subscriptions with MQTT-style `+` / `#` wildcards |
| 04 | `npm run cookbook:04` | Consumer groups — round-robin load balancing |
| 05 | `npm run cookbook:05` | Broadcast to a group or a whole realm |
| 06 | `npm run cookbook:06` | Authentication and multi-tenant realms |
| 07 | `npm run cookbook:07` | HTTP observability API — /health, Prometheus metrics, stats |

## Requirements

- Node.js 18+
- No external services: all samples default to in-memory storage. tyo-mq also
  supports SQLite and Redis persistence, and multi-node clustering over Redis —
  see the [tyo-mq documentation](https://github.com/tyolab/tyo-mq).

## Ports

Each sample uses its own port in the 17361–17383 range so they never collide
with each other or with a real tyo-mq server on the default port (17352). The
chat app uses 17352 + 3000 by default; override with `MQ_PORT` / `PORT`.

## License

Apache-2.0, same as tyo-mq.
