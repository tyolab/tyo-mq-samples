/**
 * 02 — Durable delivery and ACK
 *
 * Plain pub/sub is fire-and-forget: if a consumer is offline, the message is
 * gone. A durable subscription stores matching messages while the consumer is
 * away and replays them when it reconnects (same consumer name/id).
 *
 * Adding `ack: true` makes delivery reliable: the server attaches a `msgId`
 * and waits for an ACK. With auto-ACK the client acknowledges as soon as the
 * handler's returned promise resolves; with `manual_ack: true` you call
 * `ack()` yourself, and unacknowledged messages are retried on the configured
 * schedule.
 *
 * Run: node cookbook/02-durable-ack.js
 */

'use strict';

const { Server } = require('tyo-mq');
const { Factory } = require('tyo-mq-client');

const PORT = 17362;

const server = new Server({ storage: 'memory' });
server.logger.set_level('ERROR');
server.start(PORT);

const quiet = { log() {}, info() {}, warn() {}, debug() {}, error: console.error };
const factory = new Factory({ host: '127.0.0.1', port: PORT, protocol: 'http', logger: quiet });

const sleep = (ms) => new Promise((resolve) => setTimeout(resolve, ms));

async function main() {
    const producer = await factory.createProducer('task-master');

    // ── Part 1: durable replay with auto-ACK ────────────────────────────────
    console.log('Part 1: messages produced while the consumer is OFFLINE are replayed\n');

    // Register the durable subscription, then take the worker offline.
    let worker = await factory.createConsumer('worker-1');
    worker.subscribe('task-master', 'task', () => {}, { durable: true, ack: true });
    await sleep(300);

    worker.disconnect();
    await sleep(300);
    console.log('[worker-1   ] offline');

    producer.produce('task', { id: 1, action: 'resize image' });
    producer.produce('task', { id: 2, action: 'send receipt' });
    console.log('[task-master] produced task 1 and task 2 while worker-1 was offline');
    await sleep(300);

    // Reconnect under the same name: the stored messages replay, and the
    // client auto-ACKs each one once the handler resolves.
    worker = await factory.createConsumer('worker-1');
    await new Promise((resolve) => {
        let replayed = 0;
        worker.subscribe('task-master', 'task', (data, from, ack, raw) => {
            console.log(`[worker-1   ] replayed task ${data.id} (msgId ${raw.msgId}) — auto-ACKed`);
            if (++replayed === 2)
                resolve();
        }, { durable: true, ack: true });
    });

    // ── Part 2: manual ACK with retry ───────────────────────────────────────
    console.log('\nPart 2: with manual_ack, unacknowledged messages are RETRIED\n');

    let flaky = await factory.createConsumer('worker-2');
    flaky.subscribe('task-master', 'payment', () => {}, { durable: true, ack: true });
    await sleep(300);

    flaky.disconnect();
    await sleep(300);
    producer.produce('payment', { id: 3, amount: 42 });
    await sleep(300);

    flaky = await factory.createConsumer('worker-2');
    await new Promise((resolve) => {
        let attempt = 0;
        flaky.subscribe('task-master', 'payment', (data, from, ack) => {
            attempt++;
            if (attempt === 1) {
                console.log(`[worker-2   ] attempt ${attempt}: simulating a crash — NOT calling ack()`);
                return; // no ack: the server re-delivers after ack_timeout
            }
            console.log(`[worker-2   ] attempt ${attempt}: processed payment ${data.id} — calling ack()`);
            ack();
            resolve();
        }, {
            durable: true,
            manual_ack: true,
            ack_timeout: '400ms',
            retry: { max_attempts: 3, delay: '200ms' }
        });
    });

    await sleep(300);
    console.log('\nDone — messages that must not be lost survive both downtime and crashes.');
    console.log('(When retries are exhausted, the message moves to the realm\'s dead-letter');
    console.log(' queue — see apps/job-queue for a DLQ demo.)');
    process.exit(0);
}

main().catch((err) => { console.error(err); process.exit(1); });
