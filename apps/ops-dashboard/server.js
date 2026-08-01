/**
 * Live ops dashboard — server + order simulator
 *
 * Starts three things in one process:
 *   - a tyo-mq server (browsers connect to it directly, CORS enabled)
 *   - a static file server for the dashboard page
 *   - an order simulator: an 'order-service' producer that creates orders and
 *     walks each one through placed → packed → shipped → delivered, publishing
 *     every change to a hierarchical topic:
 *
 *       orders/<region>/<orderId>/status
 *
 * The dashboard subscribes once to `orders/#` and sees everything. Add
 * regions, order volume, or new event types — the dashboard code never
 * changes.
 *
 * Run:   node apps/ops-dashboard/server.js
 * Then:  open http://localhost:3001
 */

'use strict';

const fs = require('fs');
const http = require('http');
const path = require('path');
const { Server } = require('tyo-mq');
const { Factory } = require('tyo-mq-client');

const MQ_PORT = Number(process.env.MQ_PORT) || 17354;
const HTTP_PORT = Number(process.env.PORT) || 3001;

const mq = new Server({ cors: { origin: '*', methods: ['GET', 'POST'] } });
mq.logger.set_level('WARN');
mq.start(MQ_PORT);

// ── Order simulator ──────────────────────────────────────────────────────────

const REGIONS = ['syd', 'mel', 'bne'];
const STAGES = ['placed', 'packed', 'shipped', 'delivered'];
const quiet = { log() {}, info() {}, warn() {}, debug() {}, error: console.error };

const factory = new Factory({ host: '127.0.0.1', port: MQ_PORT, protocol: 'http', logger: quiet });
let orderSeq = 4100;

factory.createProducer('order-service').then((producer) => {
    function advance(order, stageIndex) {
        producer.produce(`orders/${order.region}/${order.id}/status`, {
            orderId: order.id,
            region: order.region,
            status: STAGES[stageIndex],
            items: order.items,
            at: Date.now()
        });
        if (stageIndex + 1 < STAGES.length)
            setTimeout(() => advance(order, stageIndex + 1), 2000 + Math.random() * 5000);
    }

    setInterval(() => {
        const order = {
            id: 'A' + (++orderSeq),
            region: REGIONS[Math.floor(Math.random() * REGIONS.length)],
            items: 1 + Math.floor(Math.random() * 4)
        };
        advance(order, 0);
    }, 1800);
});

// ── Static file server ───────────────────────────────────────────────────────

const PUBLIC_DIR = path.join(__dirname, 'public');
const CLIENT_BUNDLE = require.resolve('tyo-mq/web/client/tyo-mq-client.js');
const TYPES = { '.html': 'text/html; charset=utf-8', '.js': 'text/javascript; charset=utf-8' };

http.createServer((req, res) => {
    const url = (req.url || '/').split('?')[0];
    if (url === '/tyo-mq-client.js')
        return sendFile(res, CLIENT_BUNDLE);
    if (url === '/config.js') {
        res.writeHead(200, { 'content-type': TYPES['.js'] });
        return res.end(`window.MQ_PORT = ${MQ_PORT};`);
    }
    const file = path.join(PUBLIC_DIR, url === '/' ? 'index.html' : url);
    if (!file.startsWith(PUBLIC_DIR) || !fs.existsSync(file)) {
        res.writeHead(404);
        return res.end('not found');
    }
    sendFile(res, file);
}).listen(HTTP_PORT, () => {
    console.log(`\n  Dashboard:      http://localhost:${HTTP_PORT}`);
    console.log(`  Message server: ws://localhost:${MQ_PORT}\n`);
    console.log('  Orders are flowing. Press Ctrl-C to stop.\n');
});

function sendFile(res, file) {
    res.writeHead(200, { 'content-type': TYPES[path.extname(file)] || 'application/octet-stream' });
    fs.createReadStream(file).pipe(res);
}
