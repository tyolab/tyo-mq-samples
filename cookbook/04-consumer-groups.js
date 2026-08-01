/**
 * 04 — Consumer groups (load balancing)
 *
 * Subscribers that share a `group` name split the work: each message is
 * delivered to exactly ONE member of the group, round-robin. Subscribers
 * outside the group still receive every message.
 *
 * Run: node cookbook/04-consumer-groups.js
 */

'use strict';

const { Server } = require('tyo-mq');
const { Factory } = require('tyo-mq-client');

const PORT = 17364;

const server = new Server();
server.logger.set_level('ERROR');
server.start(PORT);

const quiet = { log() {}, info() {}, warn() {}, debug() {}, error: console.error };
const factory = new Factory({ host: '127.0.0.1', port: PORT, protocol: 'http', logger: quiet });

const sleep = (ms) => new Promise((resolve) => setTimeout(resolve, ms));

async function main() {
    const producer = await factory.createProducer('image-service');

    const counts = { 'worker-A': 0, 'worker-B': 0, observer: 0 };

    // Two workers share the load of the 'resize' event...
    const workerA = await factory.createConsumer('worker-A');
    workerA.subscribe('image-service', 'resize', (data) => {
        counts['worker-A']++;
        console.log(`[worker-A ] resizing ${data.file}`);
    }, { group: 'resize-workers' });

    const workerB = await factory.createConsumer('worker-B');
    workerB.subscribe('image-service', 'resize', (data) => {
        counts['worker-B']++;
        console.log(`[worker-B ] resizing ${data.file}`);
    }, { group: 'resize-workers' });

    // ...while an ungrouped observer still sees every message.
    const observer = await factory.createConsumer('metrics-observer');
    observer.subscribe('image-service', 'resize', (data) => {
        counts.observer++;
        console.log(`[observer ] noticed ${data.file}`);
    });

    await sleep(300);

    console.log('Producing 6 resize jobs...\n');
    for (let i = 1; i <= 6; i++)
        producer.produce('resize', { file: `photo-${i}.jpg` });

    await sleep(800);
    console.log(`\nworker-A handled ${counts['worker-A']}, worker-B handled ${counts['worker-B']} ` +
        `(each job went to exactly one group member);`);
    console.log(`the ungrouped observer saw all ${counts.observer}.`);
    process.exit(0);
}

main().catch((err) => { console.error(err); process.exit(1); });
