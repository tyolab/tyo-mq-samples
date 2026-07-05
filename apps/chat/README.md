# Browser chat

A real-time chat page built on the browserified tyo-mq client. The backend is
a **plain tyo-mq server** — there is no chat-specific server code at all.

```bash
npm run chat
# then open http://localhost:3000 in two browser windows
```

![chat screenshot](../../docs/chat-screenshot.png)

## How it works

- `server.js` starts a tyo-mq server (port 17352) and a tiny static file
  server (port 3000) that serves the page and the client bundle straight from
  `node_modules/tyo-mq/web/client/tyo-mq-client.js`.
- The bundle exposes `window.mq` with the same `Factory` API used in Node.
- Every browser window creates its own producer and produces `chat` events;
  everyone consumes `chat` from *any* producer with a topic-mode subscription:

  ```javascript
  consumer.subscribe('chat', onMessage, { mode: 'topic' });
  producer.produce('chat', { type: 'msg', user, text });
  ```

- The page is served on a different port than the socket server, so the
  server enables CORS: `new Server({ cors: { origin: '*' } })`.

Override the ports with `MQ_PORT` and `PORT` if the defaults are taken:

```bash
MQ_PORT=17353 PORT=3100 npm run chat
```
