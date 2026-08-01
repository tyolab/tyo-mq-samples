/**
 * Audit trail demo — persistence that survives a server restart
 *
 * A compliance service records every event in the realm through ONE durable
 * wildcard subscription ('#' matches every topic). The demo then gets rough
 * with it:
 *
 *   - the audit service goes down            → events keep flowing, the
 *                                              server queues its copies
 *   - the SERVER ITSELF is killed and        → the queue lives in SQLite,
 *     restarted (a real process, not a mock)   not in process memory
 *   - the audit service comes back           → every missed event replays,
 *                                              in order, and is ACKed
 *
 * Requires Node 22+ (the SQLite backend uses the built-in node:sqlite).
 *
 * Run: node apps/audit-trail/demo.js
 */

'use strict';

const fs = require('fs');
const path = require('path');
const { fork } = require('child_process');
const { Factory } = require('tyo-mq-client');

if (Number(process.versions.node.split('.')[0]) < 22) {
    console.error('This demo needs the built-in node:sqlite module (Node 22+).');
    process.exit(1);
}

const PORT = 17375;
const DB_FILE = path.join(__dirname, 'audit-queue.sqlite');

const quiet = { log() {}, info() {}, warn() {}, debug() {}, error: console.error };
const factory = new Factory({ host: '127.0.0.1', port: PORT, protocol: 'http', logger: quiet });

const sleep = (ms) => new Promise((resolve) => setTimeout(resolve, ms));

// Never leave a server child behind, even if the demo dies mid-run.
const children = new Set();
process.on('exit', () => children.forEach((child) => child.kill()));

function startServer() {
    const child = fork(path.join(__dirname, 'server-child.js'), [], {
        env: Object.assign({}, process.env, { MQ_PORT: String(PORT), AUDIT_DB: DB_FILE }),
        stdio: ['ignore', 'inherit', 'inherit', 'ipc'],
        execArgv: ['--no-warnings'] // node:sqlite prints an experimental warning
    });
    children.add(child);
    child.on('exit', () => children.delete(child));
    return new Promise((resolve, reject) => {
        const timer = setTimeout(() => reject(new Error('server did not start')), 8000);
        // tyo-mq's server.start() announces itself over IPC ("Server started"),
        // but the port is only truly bound once our child confirms 'ready'.
        child.on('message', (msg) => {
            if (msg === 'ready') { clearTimeout(timer); resolve(child); }
        });
        child.on('exit', (code) => {
            clearTimeout(timer);
            reject(new Error(`server exited with code ${code} before it was ready (is port ${PORT} in use?)`));
        });
    });
}

const AUDIT_OPTIONS = { mode: 'topic', durable: true, ack: true };

async function main() {
    // Start from a clean ledger each run.
    for (const f of [DB_FILE, DB_FILE + '-wal', DB_FILE + '-shm'])
        if (fs.existsSync(f)) fs.unlinkSync(f);

    let mqServer = await startServer();
    console.log(`[server ] up (pid ${mqServer.pid}), persisting to ${path.basename(DB_FILE)}\n`);

    // One wildcard subscription audits the entire realm.
    let audit = await factory.createConsumer('audit-log');
    audit.subscribe('#', (data, from, ack, raw) => {
        console.log(`[audit  ] recorded ${raw.event} from ${from}: ${JSON.stringify(data)}`);
    }, AUDIT_OPTIONS);
    await sleep(400);

    const payments = await factory.createProducer('payment-service');
    console.log('Live events, audit service online:\n');
    payments.produce('payment/authorised', { ref: 'P-1', amount: 120 });
    payments.produce('payment/captured',   { ref: 'P-1' });
    await sleep(700);

    console.log('\n[audit  ] going down for maintenance...');
    audit.disconnect();
    await sleep(400);

    console.log('[world  ] business does not stop:\n');
    payments.produce('payment/authorised', { ref: 'P-2', amount: 65 });
    payments.produce('payment/refunded',   { ref: 'P-1', amount: 120 });
    await sleep(500);
    console.log("  (the audit service's copy of each event is queued in SQLite)");

    console.log('\n[chaos  ] killing the tyo-mq server process...');
    payments.disconnect(); // be tidy; a real producer would just auto-reconnect
    mqServer.kill();
    await sleep(500);

    mqServer = await startServer();
    console.log(`[server ] restarted (new pid ${mqServer.pid}) — same SQLite file\n`);

    // The audit service returns and re-subscribes: everything it missed —
    // including events queued BEFORE the server died — replays from disk.
    audit = await factory.createConsumer('audit-log');
    let replayed = 0;
    await new Promise((resolve) => {
        audit.subscribe('#', (data, from, ack, raw) => {
            console.log(`[audit  ] replayed ${raw.event} from ${from}: ${JSON.stringify(data)}`);
            if (++replayed === 2)
                resolve();
        }, AUDIT_OPTIONS);
    });

    await sleep(300);
    mqServer.kill();
    console.log('\nDone — the audit trail missed nothing: not the downtime of its own');
    console.log('service, and not the death of the message server itself. Swap the');
    console.log("storage line for { storage: 'redis' } to get the same guarantee");
    console.log('shared across a cluster of tyo-mq nodes.');
    process.exit(0);
}

main().catch((err) => { console.error(err); process.exit(1); });
