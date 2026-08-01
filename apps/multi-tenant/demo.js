/**
 * Multi-tenant SaaS event hub demo
 *
 * One tyo-mq server serves many customer organisations. Each org is a
 * *realm*: tokens are bound to a realm, and producers, consumers, events,
 * and subscriptions are invisible across realm boundaries — two orgs can
 * use identical names and never collide.
 *
 * The demo then onboards a brand-new integration the way a real platform
 * would: the integration submits an authorization request, a platform admin
 * reviews and approves it (with a signed management command — no shared
 * secrets travel to the requester), and the integration's own token starts
 * working immediately.
 *
 * Run: node apps/multi-tenant/demo.js
 */

'use strict';

const { Server } = require('tyo-mq');
const { Factory, Authorization } = require('tyo-mq-client');

const PORT = 17374;
const ADMIN_TOKEN = 'demo-admin-token';

const server = new Server({
    auth: {
        enabled: true,
        tokens: [
            { token: ADMIN_TOKEN, realm: '*', role: 'admin' },
            { token: 'acme-corp-secret', realm: 'acme-corp', role: 'both' },
            { token: 'globex-inc-secret', realm: 'globex-inc', role: 'both' }
        ]
    }
});
server.logger.set_level('ERROR');
server.start(PORT);

const quiet = { log() {}, info() {}, warn() {}, debug() {}, error: console.error };
const connOpts = { host: '127.0.0.1', port: PORT, protocol: 'http' };
const tenant = (token) => new Factory(Object.assign({ logger: quiet, auth: { token } }, connOpts));

const sleep = (ms) => new Promise((resolve) => setTimeout(resolve, ms));
const banner = (title) => console.log(`\n${'─'.repeat(68)}\n  ${title}\n${'─'.repeat(68)}\n`);

async function main() {
    // ── 1. Two tenants, identical names, zero crosstalk ─────────────────────
    banner('1. Realms: two tenants share the server, isolated by token');

    const acme = tenant('acme-corp-secret');
    const globex = tenant('globex-inc-secret');

    const acmeBilling = await acme.createProducer('billing');
    const globexBilling = await globex.createProducer('billing');

    const acmeApp = await acme.createConsumer('webapp');
    acmeApp.subscribe('billing', 'invoice-created', (inv) => {
        console.log(`[acme-corp/webapp ] showing invoice ${inv.id} to an acme-corp user`);
    });
    const globexApp = await globex.createConsumer('webapp');
    globexApp.subscribe('billing', 'invoice-created', (inv) => {
        console.log(`[globex-inc/webapp] showing invoice ${inv.id} to a globex-inc user`);
    });
    await sleep(300);

    console.log('Both tenants produce billing/invoice-created at the same time...\n');
    acmeBilling.produce('invoice-created', { id: 'ACME-0042', total: 129.0 });
    globexBilling.produce('invoice-created', { id: 'GLBX-7001', total: 550.0 });
    await sleep(600);

    // ── 2. Onboarding a new integration via the authorization flow ──────────
    banner('2. Onboarding: a new integration requests access, an admin approves');

    // The integration generates ITS OWN token and asks to join acme-corp.
    // Nothing secret is shared with the platform operator.
    const BOT_TOKEN = 'reporting-bot-generated-secret';
    const submitted = await Authorization.submitAuthorizationRequest({
        realm: 'acme-corp',
        role: 'consumer',
        client_id: 'reporting-bot',
        client_name: 'Quarterly Reporting Bot',
        client_token: BOT_TOKEN
    }, connOpts);
    console.log(`[reporting-bot    ] submitted request ${submitted.request_id} for realm acme-corp`);

    // A platform admin polls the queue and decides. The decision is sent as a
    // signed management command (HMAC over action, body, timestamp, nonce) —
    // the admin token itself never crosses the wire.
    const next = await Authorization.nextAuthorizationRequest(ADMIN_TOKEN, {}, connOpts);
    const req = next.request;
    console.log(`[platform admin   ] pending: '${req.client_name}' wants role '${req.role}' in '${req.realm}'`);

    await Authorization.decideAuthorizationRequest(ADMIN_TOKEN, {
        request_id: req.request_id,
        approved: true,
        role: 'consumer'
    }, connOpts);
    console.log('[platform admin   ] approved ✓\n');

    // ── 3. The integration's token works immediately ────────────────────────
    const bot = tenant(BOT_TOKEN);
    const botClient = await bot.createConsumer('reporting-bot');
    botClient.subscribe('billing', 'invoice-created', (inv) => {
        console.log(`[reporting-bot    ] recorded ${inv.id} ($${inv.total}) for the quarterly report`);
    });
    await sleep(300);

    console.log('Both tenants bill again — the bot sees ONLY acme-corp:\n');
    acmeBilling.produce('invoice-created', { id: 'ACME-0043', total: 79.0 });
    globexBilling.produce('invoice-created', { id: 'GLBX-7002', total: 12.5 });
    await sleep(700);

    console.log('\nDone. One server, many orgs: tokens scope every client to its realm,');
    console.log('and new integrations onboard through an approval queue instead of');
    console.log('someone pasting shared secrets around. Approved tokens persist across');
    console.log('restarts when the server runs with a settings file, and can be revoked');
    console.log("with the 'revoke_token' management command or the manager UI.");
    process.exit(0);
}

main().catch((err) => { console.error(err); process.exit(1); });
