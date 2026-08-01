/**
 * order-service — consumes 'checkout' from the storefront, records the order,
 * and announces 'order-placed' for anyone downstream who cares.
 */

'use strict';

const { Factory } = require('tyo-mq-client');

const PORT = Number(process.env.MQ_PORT) || 17372;
const quiet = { log() {}, info() {}, warn() {}, debug() {}, error: console.error };
const factory = new Factory({ host: '127.0.0.1', port: PORT, protocol: 'http', logger: quiet });

async function main() {
    const events = await factory.createProducer('order-service');
    const inbox = await factory.createConsumer('order-service-inbox');

    let nextOrderId = 1000;

    inbox.subscribe('storefront', 'checkout', (cart) => {
        const order = { orderId: ++nextOrderId, customer: cart.customer, items: cart.items };
        console.log(`[order-service    ] order ${order.orderId} created for ${order.customer}`);
        events.produce('order-placed', order);
    });

    if (process.send)
        process.send('ready');
}

main().catch((err) => { console.error(err); process.exit(1); });
