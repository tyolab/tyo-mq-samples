/**
 * The tyo-mq server as its own process, so the demo can kill and restart it.
 * Messages are persisted to a SQLite file that outlives the process.
 */

'use strict';

const { Server } = require('tyo-mq');

const server = new Server({
    storage: 'sqlite',
    storage_options: { filename: process.env.AUDIT_DB }
});
server.logger.set_level('ERROR');
server.start(Number(process.env.MQ_PORT));

// A bind failure (e.g. port in use) surfaces as an async 'error' event just
// after start(); give it a beat before declaring ourselves ready.
process.on('uncaughtException', (err) => {
    console.error('[server-child] ' + err.message);
    process.exit(1);
});
setTimeout(() => {
    if (process.send)
        process.send('ready');
}, 300);
