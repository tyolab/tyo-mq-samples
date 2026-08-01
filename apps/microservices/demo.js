/**
 * Microservices events demo
 *
 * Three real, separate Node processes integrate through events on a tyo-mq
 * server — no service calls another directly:
 *
 *   storefront ──checkout──▶ order-service ──order-placed──▶ inventory-service
 *                                   │                              │
 *                                   └────────────▶ email-service ◀─┘
 *                                    (order-placed)     (stock-reserved)
 *
 * This launcher starts the server, spawns the three services, and plays the
 * storefront: it fires two checkout events and lets the event chain run.
 *
 * Run: node apps/microservices/demo.js
 */

'use strict';

const path = require('path');
const { fork } = require('child_process');
const { Server } = require('tyo-mq');
const { Factory } = require('tyo-mq-client');

const PORT = 17372;

const server = new Server();
server.logger.set_level('ERROR');
server.start(PORT);

const quiet = { log() {}, info() {}, warn() {}, debug() {}, error: console.error };
const factory = new Factory({ host: '127.0.0.1', port: PORT, protocol: 'http', logger: quiet });

const sleep = (ms) => new Promise((resolve) => setTimeout(resolve, ms));

function startService(name) {
    const child = fork(path.join(__dirname, 'services', name), [], {
        env: Object.assign({}, process.env, { MQ_PORT: String(PORT) }),
        stdio: ['ignore', 'inherit', 'inherit', 'ipc']
    });
    return new Promise((resolve, reject) => {
        const timer = setTimeout(() => reject(new Error(`${name} did not start`)), 8000);
        child.once('message', (msg) => {
            if (msg === 'ready') {
                clearTimeout(timer);
                console.log(`[launcher         ] ${name} is up (pid ${child.pid})`);
                resolve(child);
            }
        });
    });
}

async function main() {
    console.log('Starting three services as separate processes...\n');
    const services = await Promise.all([
        startService('order-service.js'),
        startService('inventory-service.js'),
        startService('email-service.js')
    ]);
    await sleep(500); // let their subscriptions settle

    const storefront = await factory.createProducer('storefront');
    await sleep(300);

    console.log('\n[storefront       ] two customers check out:\n');
    storefront.produce('checkout', { customer: 'Ada', items: ['keyboard', 'trackball'] });
    storefront.produce('checkout', { customer: 'Grace', items: ['compiler handbook'] });

    await sleep(2500);

    services.forEach((child) => child.kill());
    console.log('\nDone — four processes, zero direct calls between services. Any service');
    console.log('can be redeployed, scaled with a consumer group, or joined by a new');
    console.log('listener without touching the others.');
    process.exit(0);
}

main().catch((err) => { console.error(err); process.exit(1); });
