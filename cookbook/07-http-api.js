/**
 * 07 — HTTP observability API
 *
 * An opt-in, read-only HTTP surface served on the SAME port as the socket
 * server:
 *
 *   GET /health                    liveness (no auth)
 *   GET /api/metrics               Prometheus text format
 *   GET /api/stats                 per-realm producer/consumer/subscription state
 *   GET /api/realms/{realm}/dlq    dead-letter queue contents
 *
 * When auth is enabled, /api/* require a Bearer admin token; with auth off
 * (as in this demo) no token is needed. Management (write) operations stay on
 * the signed socket command channel — the HTTP surface is read-only by design.
 *
 * Run: node cookbook/07-http-api.js
 */

'use strict';

const { Server } = require('tyo-mq');
const { Factory } = require('tyo-mq-client');

const PORT = 17367;

const server = new Server({ http_api: { enabled: true } });
server.logger.set_level('ERROR');
server.start(PORT);

const quiet = { log() {}, info() {}, warn() {}, debug() {}, error: console.error };
const factory = new Factory({ host: '127.0.0.1', port: PORT, protocol: 'http', logger: quiet });

const sleep = (ms) => new Promise((resolve) => setTimeout(resolve, ms));

async function main() {
    // Generate a little traffic so the metrics have something to show.
    const producer = await factory.createProducer('orders');
    const consumer = await factory.createConsumer('fulfilment');
    consumer.subscribe('orders', 'order-placed', () => {});
    await sleep(300);
    for (let i = 1; i <= 3; i++)
        producer.produce('order-placed', { order: i });
    await sleep(500);

    const base = `http://127.0.0.1:${PORT}`;

    console.log('GET /health\n');
    console.log(JSON.stringify(await (await fetch(`${base}/health`)).json(), null, 2));

    console.log('\nGET /api/stats\n');
    console.log(JSON.stringify(await (await fetch(`${base}/api/stats`)).json(), null, 2));

    console.log('\nGET /api/metrics (excerpt)\n');
    const metrics = await (await fetch(`${base}/api/metrics`)).text();
    console.log(metrics.split('\n').filter((l) => l.startsWith('tyo_mq_')).join('\n'));

    console.log('\nDone — point Prometheus at /api/metrics and a load balancer at /health.');
    process.exit(0);
}

main().catch((err) => { console.error(err); process.exit(1); });
