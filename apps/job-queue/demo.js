/**
 * Job queue demo
 *
 * A dispatcher hands work to a pool of workers over tyo-mq, showing the
 * building blocks of a reliable background-job system:
 *
 *   1. Consumer groups   — live jobs are load-balanced across the pool
 *   2. Durable delivery  — jobs dispatched while a worker is down are
 *                          replayed (and ACKed) when it returns
 *   3. Retry + DLQ       — a poison job is retried on a schedule, then
 *                          dead-lettered where an operator can inspect it
 *                          over the read-only HTTP API
 *
 * Everything runs in this one process for convenience; in production the
 * server, dispatcher, and each worker would be separate processes/machines.
 *
 * Run: node apps/job-queue/demo.js
 */

'use strict';

const { Server } = require('tyo-mq');
const { Factory } = require('tyo-mq-client');

const PORT = 17368;

const server = new Server({
    storage: 'memory',
    http_api: { enabled: true } // lets us inspect the DLQ over HTTP at the end
});
server.logger.set_level('ERROR');
server.start(PORT);

const quiet = { log() {}, info() {}, warn() {}, debug() {}, error: console.error };
const factory = new Factory({ host: '127.0.0.1', port: PORT, protocol: 'http', logger: quiet });

const sleep = (ms) => new Promise((resolve) => setTimeout(resolve, ms));
const banner = (title) => console.log(`\n${'─'.repeat(68)}\n  ${title}\n${'─'.repeat(68)}\n`);

async function main() {
    const dispatcher = await factory.createProducer('dispatcher');

    // ── 1. Load balancing across a worker pool ──────────────────────────────
    banner('1. Consumer group: live jobs are load-balanced across the pool');

    const pool = [];
    for (const name of ['worker-1', 'worker-2']) {
        const worker = await factory.createConsumer(name);
        worker.subscribe('dispatcher', 'jobs', async (job) => {
            await sleep(50); // pretend to work
            console.log(`[${name}] done: ${job.what}`);
        }, { group: 'workers' });
        pool.push(worker);
    }
    await sleep(300);

    console.log('[dispatcher] dispatching 4 jobs to the pool...\n');
    for (let i = 1; i <= 4; i++)
        dispatcher.produce('jobs', { id: i, what: `thumbnail video-${i}.mp4` });
    await sleep(800);

    // ── 2. Durability: jobs survive worker downtime ─────────────────────────
    banner('2. Durable + ACK: jobs dispatched while a worker is DOWN are replayed');

    // The batch worker registers a durable subscription, then goes offline.
    let batchWorker = await factory.createConsumer('batch-worker');
    batchWorker.subscribe('dispatcher', 'nightly-report', () => {}, { durable: true, ack: true });
    await sleep(300);
    batchWorker.disconnect();
    await sleep(300);
    console.log('[batch-worker] crashed / offline');

    dispatcher.produce('nightly-report', { id: 5, what: 'aggregate Monday stats' });
    dispatcher.produce('nightly-report', { id: 6, what: 'aggregate Tuesday stats' });
    console.log('[dispatcher  ] dispatched jobs 5 and 6 anyway — the queue holds them\n');
    await sleep(300);

    batchWorker = await factory.createConsumer('batch-worker');
    await new Promise((resolve) => {
        let done = 0;
        batchWorker.subscribe('dispatcher', 'nightly-report', (job) => {
            console.log(`[batch-worker] back online, replayed job ${job.id}: ${job.what} — ACKed`);
            if (++done === 2)
                resolve();
        }, { durable: true, ack: true });
    });

    // ── 3. Poison job: retry, then dead-letter ──────────────────────────────
    banner('3. Retry + DLQ: a job that keeps failing is dead-lettered, not lost');

    let importWorker = await factory.createConsumer('import-worker');
    importWorker.subscribe('dispatcher', 'import', () => {}, { durable: true, ack: true });
    await sleep(300);
    importWorker.disconnect();
    await sleep(300);

    dispatcher.produce('import', { id: 7, what: 'import corrupted-batch.csv' });
    await sleep(300);

    importWorker = await factory.createConsumer('import-worker');
    let attempts = 0;
    importWorker.subscribe('dispatcher', 'import', (job) => {
        attempts++;
        console.log(`[import-worker] attempt ${attempts} on job ${job.id}: parse error — no ACK`);
        // never acks: after max_attempts the server moves the job to the DLQ
    }, {
        durable: true,
        manual_ack: true,
        ack_timeout: '400ms',
        retry: { max_attempts: 2, delay: '200ms' }
    });

    // Poll the read-only HTTP API until the job lands in the realm's DLQ.
    const dlqUrl = `http://127.0.0.1:${PORT}/api/realms/default/dlq`;
    let dlq = { entries: [] };
    for (let i = 0; i < 40 && !dlq.entries.length; i++) {
        await sleep(250);
        dlq = await (await fetch(dlqUrl)).json();
    }

    console.log(`\n[operator] GET /api/realms/default/dlq →`);
    console.log(JSON.stringify(dlq, null, 2));

    console.log('\nDone. The poison job was retried, dead-lettered with a reason, and is');
    console.log('waiting for a human — nothing was silently dropped. (DLQ entries can be');
    console.log('replayed or discarded with the dlq_replay / dlq_discard management commands.)');
    process.exit(0);
}

main().catch((err) => { console.error(err); process.exit(1); });
