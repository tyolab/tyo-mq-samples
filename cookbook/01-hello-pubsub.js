/**
 * 01 — Hello pub/sub
 *
 * The smallest possible tyo-mq program: a server, a producer, and a consumer,
 * all in one process. The consumer subscribes to the `greeting` event from the
 * producer named `greeter`; the producer then fires two events.
 *
 * Run: node cookbook/01-hello-pubsub.js
 */

'use strict';

const { Server } = require('tyo-mq');
const { Factory } = require('tyo-mq-client');

const PORT = 17361;

// One in-process server keeps the demo self-contained. In a real deployment
// the server runs standalone (node server.js / Docker) and clients connect
// to it over the network.
const server = new Server();
server.logger.set_level('ERROR'); // keep the demo output readable
server.start(PORT);

// A quiet logger for the clients, for the same reason.
const quiet = { log() {}, info() {}, warn() {}, debug() {}, error: console.error };
const factory = new Factory({ host: '127.0.0.1', port: PORT, protocol: 'http', logger: quiet });

const sleep = (ms) => new Promise((resolve) => setTimeout(resolve, ms));

async function main() {
    const producer = await factory.createProducer('greeter');
    const consumer = await factory.createConsumer('listener');

    // subscribe(producerName, eventName, handler)
    consumer.subscribe('greeter', 'greeting', (data, from) => {
        console.log(`[listener] got a greeting from '${from}':`, data);
    });
    await sleep(300); // let the subscription register on the server

    console.log('[greeter ] producing two greetings...');
    producer.produce('greeting', 'hello, tyo-mq!');
    producer.produce('greeting', { to: 'world', note: 'structured data works too' });

    await sleep(600);
    console.log('\nDone — server, producer, and consumer all ran in this one process.');
    process.exit(0);
}

main().catch((err) => { console.error(err); process.exit(1); });
