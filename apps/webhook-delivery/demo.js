/**
 * Webhook delivery demo
 *
 * Every SaaS eventually builds this: business events must be POSTed to
 * customer endpoints, retried while an endpoint is down, and parked somewhere
 * visible when an endpoint stays dead. tyo-mq provides the hard parts —
 * durable queues, per-message ACK, retry schedules, and a dead-letter queue —
 * so the delivery code is just "POST, then ack() on 2xx".
 *
 * The cast, all in this one process:
 *
 *   platform (producer)      emits invoice.paid / user.created events
 *   3 customer endpoints     local HTTP servers: one healthy, one that
 *                            recovers after two failures, one dead
 *   3 delivery couriers      one durable consumer per endpoint; a message is
 *                            ACKed only after the endpoint returns 2xx
 *
 * Run: node apps/webhook-delivery/demo.js
 */

'use strict';

const crypto = require('crypto');
const http = require('http');
const { Server } = require('tyo-mq');
const { Factory } = require('tyo-mq-client');

const PORT = 17373;

const server = new Server({
    storage: 'memory',
    http_api: { enabled: true } // operators inspect the DLQ + metrics over HTTP
});
server.logger.set_level('ERROR');
server.start(PORT);

const quiet = { log() {}, info() {}, warn() {}, debug() {}, error: console.error };
const factory = new Factory({ host: '127.0.0.1', port: PORT, protocol: 'http', logger: quiet });

const sleep = (ms) => new Promise((resolve) => setTimeout(resolve, ms));

// The endpoint registry — in a real system this lives in your customers table.
const ENDPOINTS = [
    { customer: 'acme',    port: 17381, behavior: 'healthy', secret: 'whsec_acme',
      events: ['invoice.paid', 'user.created'] },
    { customer: 'globex',  port: 17382, behavior: 'recovers-after-2-failures', secret: 'whsec_globex',
      events: ['invoice.paid', 'user.created'] },
    { customer: 'initech', port: 17383, behavior: 'dead', secret: 'whsec_initech',
      events: ['invoice.paid'] }
];

/** A simulated customer server receiving webhooks. */
function startEndpoint(ep) {
    let failures = 0;
    const httpServer = http.createServer((req, res) => {
        let body = '';
        req.on('data', (chunk) => { body += chunk; });
        req.on('end', () => {
            const evt = JSON.parse(body);
            if (ep.behavior === 'dead' || (ep.behavior !== 'healthy' && failures++ < 2)) {
                console.log(`  [${ep.customer.padEnd(7)} endpoint] 503 for ${evt.type} ${evt.id} (simulated outage)`);
                res.writeHead(503);
                return res.end();
            }
            console.log(`  [${ep.customer.padEnd(7)} endpoint] 200 for ${evt.type} ${evt.id} ✓`);
            res.writeHead(200);
            res.end();
        });
    });
    httpServer.listen(ep.port, '127.0.0.1');
    return httpServer;
}

/**
 * One durable "courier" per endpoint. The subscription options do all the
 * heavy lifting: the server holds each event until this courier ACKs it,
 * re-delivers on the retry schedule, and dead-letters it when attempts run out.
 */
async function startCourier(ep) {
    const courier = await factory.createConsumer('webhook-courier-' + ep.customer);
    const attempts = new Map();

    for (const type of ep.events) {
        courier.subscribe('platform', type, async (evt, from, ack, raw) => {
            const attempt = (attempts.get(raw.msgId) || 0) + 1;
            attempts.set(raw.msgId, attempt);

            const body = JSON.stringify(evt);
            try {
                const res = await fetch(`http://127.0.0.1:${ep.port}/hooks`, {
                    method: 'POST',
                    headers: {
                        'content-type': 'application/json',
                        // Sign the payload so the customer can verify it's really you.
                        'x-demo-signature': crypto.createHmac('sha256', ep.secret).update(body).digest('hex')
                    },
                    body: body
                });
                if (res.ok) {
                    console.log(`[courier→${ep.customer.padEnd(7)}] delivered ${evt.type} ${evt.id} on attempt ${attempt} — ACK`);
                    return ack();
                }
                const next = attempt >= 3 ? 'retries exhausted, server will dead-letter' : 'server will retry';
                console.log(`[courier→${ep.customer.padEnd(7)}] ${res.status} on attempt ${attempt} for ${evt.id} — no ACK, ${next}`);
            } catch (err) {
                console.log(`[courier→${ep.customer.padEnd(7)}] ${err.message} on attempt ${attempt} for ${evt.id} — no ACK`);
            }
        }, {
            durable: true,
            manual_ack: true,
            ack_timeout: '800ms',
            retry: { max_attempts: 3, delay: '300ms', backoff: 'exponential' }
        });
    }
    return courier;
}

async function main() {
    ENDPOINTS.forEach(startEndpoint);
    for (const ep of ENDPOINTS)
        await startCourier(ep);
    await sleep(400); // let the subscriptions register

    console.log('Endpoints: acme is healthy, globex recovers after 2 failures, initech is dead.');
    console.log('Retry policy: 3 attempts, 800ms ACK timeout, exponential backoff.\n');

    const platform = await factory.createProducer('platform');
    await sleep(300);

    console.log('[platform        ] emitting invoice.paid evt_1001 and user.created evt_1002\n');
    platform.produce('invoice.paid', { id: 'evt_1001', type: 'invoice.paid', amount: 4900, currency: 'AUD' });
    platform.produce('user.created', { id: 'evt_1002', type: 'user.created', email: 'new.user@example.com' });

    // Wait for initech's delivery to exhaust its retries and hit the DLQ.
    const base = `http://127.0.0.1:${PORT}`;
    let dlq = { entries: [] };
    for (let i = 0; i < 60 && !dlq.entries.length; i++) {
        await sleep(300);
        dlq = await (await fetch(`${base}/api/realms/default/dlq`)).json();
    }
    await sleep(500);

    console.log('\n[operator        ] GET /api/realms/default/dlq →\n');
    for (const entry of dlq.entries)
        console.log(`  ${entry.message.message.type} ${entry.message.message.id} for ${entry.consumer}: ${entry.reason}`);

    const metrics = await (await fetch(`${base}/api/metrics`)).text();
    console.log('\n[operator        ] GET /api/metrics (excerpt) →\n');
    console.log(metrics.split('\n')
        .filter((l) => /^tyo_mq_(messages_dlq|ack_timeout|messages_delivered)/.test(l))
        .map((l) => '  ' + l).join('\n'));

    console.log('\nDone. acme got everything first try; globex healed and its events arrived');
    console.log('without the platform noticing anything; initech\'s event is safe in the');
    console.log('DLQ for support to replay (dlq_replay) once the customer fixes their server.');
    process.exit(0);
}

main().catch((err) => { console.error(err); process.exit(1); });
