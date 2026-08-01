/**
 * 03 — Topic subscriptions with MQTT-style wildcards
 *
 * With `{ mode: 'topic' }` a subscription matches produced event names as
 * hierarchical topics, from ANY producer:
 *
 *   +   matches exactly one level      factory/+/temperature
 *   #   matches any trailing levels    factory/#
 *
 * This is the natural fit for IoT-style telemetry and command routing.
 *
 * Run: node cookbook/03-topics-wildcards.js
 */

'use strict';

const { Server } = require('tyo-mq');
const { Factory } = require('tyo-mq-client');

const PORT = 17363;

const server = new Server();
server.logger.set_level('ERROR');
server.start(PORT);

const quiet = { log() {}, info() {}, warn() {}, debug() {}, error: console.error };
const factory = new Factory({ host: '127.0.0.1', port: PORT, protocol: 'http', logger: quiet });

const sleep = (ms) => new Promise((resolve) => setTimeout(resolve, ms));

async function main() {
    const gateway = await factory.createProducer('sensor-gateway');

    // A monitor that only cares about temperature, from any production line.
    const monitor = await factory.createConsumer('temperature-monitor');
    monitor.subscribe('factory/+/temperature', (data, from, ack, raw) => {
        console.log(`[monitor] ${raw.event.padEnd(28)} ${data.value}°C`);
    }, { mode: 'topic' });

    // An auditor that records everything under factory/.
    const audit = await factory.createConsumer('audit-log');
    audit.subscribe('factory/#', (data, from, ack, raw) => {
        console.log(`[audit  ] ${raw.event.padEnd(28)} ${JSON.stringify(data)}`);
    }, { mode: 'topic' });

    await sleep(300);

    console.log('Producing telemetry on three different topics...\n');
    gateway.produce('factory/line-1/temperature', { value: 21.5 });
    gateway.produce('factory/line-2/temperature', { value: 23.1 });
    gateway.produce('factory/line-1/vibration',   { rms: 0.02 });

    await sleep(700);
    console.log('\nDone — the monitor saw only */temperature; the audit log saw everything.');
    console.log('(Topic subscriptions compose with durable/ack/retry like any other');
    console.log(' subscription, e.g. { mode: "topic", durable: true }.)');
    process.exit(0);
}

main().catch((err) => { console.error(err); process.exit(1); });
