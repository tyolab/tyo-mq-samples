# Live ops dashboard

A real-time order operations board in the browser: KPI tiles, orders moving
across a placed → packed → shipped → delivered board, and a live event feed —
all fed by **one wildcard subscription**.

```bash
node apps/ops-dashboard/server.js
# then open http://localhost:3001
```

![ops dashboard screenshot](../../docs/ops-dashboard-screenshot.png)

## How it works

- `server.js` runs a tyo-mq server (port 17354), a static file server
  (port 3001), and an order simulator: an `order-service` producer walks each
  order through its lifecycle, publishing every change to
  `orders/<region>/<orderId>/status`.
- The dashboard page creates one consumer and subscribes once:

  ```javascript
  consumer.subscribe('orders/#', onOrderEvent, { mode: 'topic' });
  ```

  Every status change from every region arrives through that single
  subscription; the concrete topic comes back on `raw.event`.
- The backend and the dashboard never reference each other. Add regions,
  order volume, or new event types under `orders/` — the dashboard code does
  not change.

The tiles count events since the page opened; the board columns show orders
currently in each stage. Override ports with `MQ_PORT` / `PORT`.
