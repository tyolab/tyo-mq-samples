# Multi-tenant SaaS event hub

One tyo-mq server, many customer organisations. Each org is a **realm**:
tokens are bound to a realm, and producers, consumers, events, and
subscriptions are invisible across realm boundaries.

```bash
npm run multi-tenant
```

![multi-tenant demo output](../../docs/multi-tenant-terminal.png)

## What the demo shows

1. **Isolation** — `acme-corp` and `globex-inc` both run a producer named
   `billing` emitting `invoice-created`. Identical names, zero crosstalk:
   each tenant's consumers see only their own realm's events.

2. **Onboarding a new integration** — a `reporting-bot` wants read access to
   `acme-corp`. Instead of someone pasting a shared secret into a chat:

   - the bot generates **its own** token and submits an authorization
     request (`Authorization.submitAuthorizationRequest`);
   - a platform admin polls the pending queue and approves it with a signed
     management command — an HMAC over the action, body, timestamp, and
     nonce, so the admin token itself never crosses the wire;
   - the bot's token starts working immediately, scoped to `acme-corp` with
     role `consumer`.

3. **Proof** — both tenants bill again; the bot records the acme-corp
   invoice and never sees globex-inc's.

## Beyond the demo

- Run the server with a settings file (`TYO_MQ_SETTINGS_FILE` or
  `server.loadSettings(path)`) and approved tokens persist across restarts.
- Revoke a token any time with the `revoke_token` management command, the
  interactive manager (`npm run manager` in the tyo-mq repo), or the web
  manager UI.
- Realms can also require pre-shared keys for consumers and manual
  acceptance for producers, and tokens can be HS256 JWTs or validated by an
  external auth URL — see AUTHENTICATION.md in the tyo-mq repo.
