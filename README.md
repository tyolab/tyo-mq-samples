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
| [Live ops dashboard](apps/ops-dashboard) | `npm run ops-dashboard` | A real-time order board in the browser fed by one `orders/#` wildcard subscription — KPI tiles, orders moving across stages, live event feed |
| [Multi-tenant event hub](apps/multi-tenant) | `npm run multi-tenant` | Realms as SaaS tenants: identical names with zero crosstalk, plus onboarding a new integration through the signed authorization approval flow |
| [Audit trail](apps/audit-trail) | `npm run audit-trail` | One durable `#` subscription records everything; SQLite persistence proves it by surviving a kill-and-restart of the server process (Node 22+) |
| [Browser chat](apps/chat) | `npm run chat` | A real-time chat page using the browserified tyo-mq client — the backend is a plain tyo-mq server with zero chat-specific code |
| [IoT telemetry](apps/iot-telemetry) | `node apps/iot-telemetry/demo.js` | Simulated devices on hierarchical topics, one wildcard subscription monitoring the whole fleet, and targeted commands back to a hot device |
| [Microservices events](apps/microservices) | `node apps/microservices/demo.js` | Four separate Node processes (storefront → order → inventory → email) integrating through events, with no direct calls between services |

The ops dashboard, live — every order event arrives through a single `orders/#` subscription:

![tyo-mq ops dashboard](docs/ops-dashboard.gif)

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
two browser apps also serve a web page: chat on 17352 + 3000, the ops
dashboard on 17354 + 3001; override with `MQ_PORT` / `PORT`.

## License

Apache-2.0. These samples use [tyo-mq-client](https://github.com/tyolab/tyo-mq-client)
(Apache-2.0) to connect, and a local [tyo-mq](https://github.com/tyolab/tyo-mq)
broker (AGPL-3.0-or-later) to run against — you only deal with AGPL if you
self-host or modify the broker itself.
