/**
 * inventory-service — consumes 'order-placed', reserves stock, and announces
 * 'stock-reserved'. It never talks to the other services directly.
 */

'use strict';

const { Factory } = require('tyo-mq-client');

const PORT = Number(process.env.MQ_PORT) || 17372;
const quiet = { log() {}, info() {}, warn() {}, debug() {}, error: console.error };
const factory = new Factory({ host: '127.0.0.1', port: PORT, protocol: 'http', logger: quiet });

async function main() {
    const events = await factory.createProducer('inventory-service');
    const inbox = await factory.createConsumer('inventory-service-inbox');

    inbox.subscribe('order-service', 'order-placed', (order) => {
        console.log(`[inventory-service] reserved ${order.items.length} item(s) for order ${order.orderId}`);
        events.produce('stock-reserved', { orderId: order.orderId, warehouse: 'syd-1' });
    });

    if (process.send)
        process.send('ready');
}

main().catch((err) => { console.error(err); process.exit(1); });
