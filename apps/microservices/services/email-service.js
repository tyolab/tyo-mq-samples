/**
 * email-service — listens to events from two other services and "sends"
 * emails. Adding this service required zero changes to the services it
 * listens to: that's the point of event-driven integration.
 */

'use strict';

const { Factory } = require('tyo-mq-client');

const PORT = Number(process.env.MQ_PORT) || 17372;
const quiet = { log() {}, info() {}, warn() {}, debug() {}, error: console.error };
const factory = new Factory({ host: '127.0.0.1', port: PORT, protocol: 'http', logger: quiet });

async function main() {
    const inbox = await factory.createConsumer('email-service-inbox');

    inbox.subscribe('order-service', 'order-placed', (order) => {
        console.log(`[email-service    ] → "${order.customer}, we received your order ${order.orderId}"`);
    });

    inbox.subscribe('inventory-service', 'stock-reserved', (info) => {
        console.log(`[email-service    ] → "order ${info.orderId} is packed at ${info.warehouse} and ready to ship"`);
    });

    if (process.send)
        process.send('ready');
}

main().catch((err) => { console.error(err); process.exit(1); });
