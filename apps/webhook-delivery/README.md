# Webhook delivery

Stripe-style webhook delivery on tyo-mq: business events are POSTed to
customer endpoints, retried with backoff while an endpoint is down, and
dead-lettered — visibly, with a reason — when an endpoint stays dead.

```bash
npm run webhook-delivery
```

![webhook delivery demo output](../../docs/webhook-delivery-terminal.png)

## The moving parts

- **platform** — a producer emitting `invoice.paid` / `user.created` events.
  It knows nothing about customers, HTTP, or retries.
- **3 customer endpoints** — local HTTP servers standing in for customer
  infrastructure: `acme` is healthy, `globex` recovers after two failures,
  `initech` is dead.
- **3 couriers** — one durable consumer per endpoint. Each POSTs the event
  (with an HMAC signature header) and calls `ack()` **only on a 2xx**:

  ```javascript
  courier.subscribe('platform', 'invoice.paid', async (evt, from, ack) => {
      const res = await fetch(endpointUrl, { method: 'POST', body: JSON.stringify(evt) });
      if (res.ok) ack();               // anything else → server retries
  }, {
      durable: true,
      manual_ack: true,
      ack_timeout: '800ms',
      retry: { max_attempts: 3, delay: '300ms', backoff: 'exponential' }
  });
  ```

The queueing, per-endpoint isolation, retry schedule, and dead-lettering all
come from the subscription options — the delivery code stays a dozen lines.

## What the demo shows

1. `acme` receives both events on attempt 1.
2. `globex` fails twice; the server re-delivers on the backoff schedule and
   both events arrive — the platform never noticed.
3. `initech` exhausts its 3 attempts; its event lands in the realm's
   dead-letter queue with the reason `ack timeout after 3 attempt(s)`.
4. An "operator" reads `GET /api/realms/default/dlq` and the Prometheus
   metrics (`tyo_mq_messages_dlq_total`, `tyo_mq_ack_timeout_total`) from the
   read-only HTTP API.

From the DLQ, support can replay the message with the `dlq_replay` management
command once the customer fixes their server. To scale a busy endpoint, run
several couriers for it in a consumer group (see cookbook 04). Because each
courier's subscription is durable, delivery also survives *your* side going
down — events emitted while a courier is offline replay when it returns
(cookbook 02).
