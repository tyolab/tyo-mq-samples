# Microservices events

Four separate Node processes integrate through events on a tyo-mq server —
no service calls another directly.

```bash
node apps/microservices/demo.js
```

![microservices demo output](../../docs/microservices-terminal.png)

```
storefront ──checkout──▶ order-service ──order-placed──▶ inventory-service
                               │                              │
                               └────────────▶ email-service ◀─┘
                                (order-placed)     (stock-reserved)
```

- `demo.js` starts the tyo-mq server, forks the three services in
  `services/` as real child processes, and plays the storefront.
- Each service is a few lines: create a producer for the events it announces,
  a consumer for the events it reacts to.
- `email-service` listens to two other services **without either of them
  knowing** — adding a new listener requires zero changes upstream.

From here it's a short step to production patterns shown elsewhere in this
repo: put each service's consumers in a `{ group }` to scale horizontally
(see the job-queue app), and make the subscriptions `{ durable: true, ack:
true }` so events survive a service being down (see cookbook 02).
