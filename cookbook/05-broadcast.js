/**
 * 05 — Broadcast
 *
 * A normal produce to a consumer group is load-balanced: one member gets the
 * message. A broadcast delivers one copy to EVERY member:
 *
 *   producer.produce(event, data, { broadcast: 'group', group: 'name' })
 *   producer.produce(event, data, { broadcast: 'realm' })
 *
 * Realm broadcast goes further still: it reaches every connected member of
 * the producer's realm, even ones with no matching subscription (useful for
 * "system going down" style announcements). Broadcast is fire-and-forget —
 * it does not enqueue for offline durable subscribers.
 *
 * Run: node cookbook/05-broadcast.js
 */

'use strict';

const { Server } = require('tyo-mq');
const { Factory } = require('tyo-mq-client');

const PORT = 17365;

const server = new Server();
server.logger.set_level('ERROR');
server.start(PORT);

const quiet = { log() {}, info() {}, warn() {}, debug() {}, error: console.error };
const factory = new Factory({ host: '127.0.0.1', port: PORT, protocol: 'http', logger: quiet });

const sleep = (ms) => new Promise((resolve) => setTimeout(resolve, ms));

async function main() {
    const control = await factory.createProducer('deploy-control');

    // Two agents in a group, plus a dashboard outside the group.
    const agentA = await factory.createConsumer('agent-A');
    agentA.subscribe('deploy-control', 'command', (data) => {
        console.log(`[agent-A  ] executing: ${data.cmd}`);
    }, { group: 'deploy-agents' });

    const agentB = await factory.createConsumer('agent-B');
    agentB.subscribe('deploy-control', 'command', (data) => {
        console.log(`[agent-B  ] executing: ${data.cmd}`);
    }, { group: 'deploy-agents' });

    const dashboard = await factory.createConsumer('dashboard');
    dashboard.subscribe('deploy-control', 'command', (data) => {
        console.log(`[dashboard] logged:    ${data.cmd}`);
    });

    await sleep(300);

    console.log('Normal produce — the group load-balances (one agent gets it):\n');
    control.produce('command', { cmd: 'migrate database' });
    await sleep(600);

    console.log('\nGroup broadcast — EVERY agent gets a copy:\n');
    control.produce('command', { cmd: 'reload config' }, { broadcast: 'group', group: 'deploy-agents' });
    await sleep(600);

    console.log('\nDone. (The dashboard, outside the group, always receives normal produces');
    console.log(' but is not targeted by the group broadcast.)');
    process.exit(0);
}

main().catch((err) => { console.error(err); process.exit(1); });
