/**
 * Chat demo server
 *
 * Starts two things:
 *   - a tyo-mq message server on MQ_PORT (browsers connect to it directly)
 *   - a tiny static file server on HTTP_PORT that serves the chat page and
 *     the browserified tyo-mq client bundle straight from node_modules
 *
 * Run:   node apps/chat/server.js
 * Then:  open http://localhost:3000 in two browser windows and chat.
 */

'use strict';

const fs = require('fs');
const http = require('http');
const path = require('path');
const { Server } = require('tyo-mq');

const MQ_PORT = Number(process.env.MQ_PORT) || 17352;
const HTTP_PORT = Number(process.env.PORT) || 3000;

// The chat page is served on a different port than the socket server, so the
// socket server needs CORS to accept the browser's connection.
const mq = new Server({
    cors: { origin: '*', methods: ['GET', 'POST'] }
});
mq.logger.set_level('WARN');
mq.start(MQ_PORT);

const PUBLIC_DIR = path.join(__dirname, 'public');
const CLIENT_BUNDLE = require.resolve('tyo-mq-client/web/client/tyo-mq-client.js');

const TYPES = {
    '.html': 'text/html; charset=utf-8',
    '.js': 'text/javascript; charset=utf-8',
    '.css': 'text/css; charset=utf-8',
    '.png': 'image/png',
    '.ico': 'image/x-icon'
};

http.createServer((req, res) => {
    const url = (req.url || '/').split('?')[0];

    if (url === '/tyo-mq-client.js')
        return sendFile(res, CLIENT_BUNDLE);

    if (url === '/config.js') {
        // Tell the page where the message server lives.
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
    console.log(`\n  Chat page:      http://localhost:${HTTP_PORT}`);
    console.log(`  Message server: ws://localhost:${MQ_PORT}\n`);
    console.log('  Open the chat page in two browser windows and start talking.');
    console.log('  Press Ctrl-C to stop.\n');
});

function sendFile(res, file) {
    res.writeHead(200, { 'content-type': TYPES[path.extname(file)] || 'application/octet-stream' });
    fs.createReadStream(file).pipe(res);
}
