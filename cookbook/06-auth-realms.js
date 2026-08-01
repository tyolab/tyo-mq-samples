/**
 * 06 — Authentication and realms
 *
 * With auth enabled, clients present a token before they can register as a
 * producer or consumer. Each token is bound to a realm and a role
 * (producer / consumer / both / manager / admin). Producers, consumers, and
 * subscriptions are scoped to their realm, so the same names can exist
 * independently in different realms — a clean way to run multiple tenants or
 * environments on one server.
 *
 * Run: node cookbook/06-auth-realms.js
 */

'use strict';

const { Server } = require('tyo-mq');
const { Factory } = require('tyo-mq-client');

const PORT = 17366;

const server = new Server({
    auth: {
        enabled: true,
        auto_admin_token: false, // demo only: skip generating a persistent admin token
        tokens: [
            { token: 'acme-secret', realm: 'acme', role: 'both' },
            { token: 'beta-secret', realm: 'beta', role: 'both' }
        ]
    }
});
server.logger.set_level('ERROR');
server.start(PORT);

const quiet = { log() {}, info() {}, warn() {}, debug() {}, error: console.error };

// One factory per tenant: the token decides which realm the clients live in.
const acme = new Factory({ host: '127.0.0.1', port: PORT, protocol: 'http', logger: quiet,
    auth: { token: 'acme-secret' } });
const beta = new Factory({ host: '127.0.0.1', port: PORT, protocol: 'http', logger: quiet,
    auth: { token: 'beta-secret' } });

const sleep = (ms) => new Promise((resolve) => setTimeout(resolve, ms));

async function main() {
    // Identical names in both realms — they don't collide.
    const acmeBilling = await acme.createProducer('billing');
    const betaBilling = await beta.createProducer('billing');

    const acmeMailer = await acme.createConsumer('mailer');
    acmeMailer.subscribe('billing', 'invoice-created', (data) => {
        console.log(`[acme/mailer] emailing invoice ${data.invoice} to an acme customer`);
    });

    const betaMailer = await beta.createConsumer('mailer');
    betaMailer.subscribe('billing', 'invoice-created', (data) => {
        console.log(`[beta/mailer] emailing invoice ${data.invoice} to a beta customer`);
    });

    await sleep(300);

    console.log("Producing 'invoice-created' in realm acme...\n");
    acmeBilling.produce('invoice-created', { invoice: 'ACME-001' });
    await sleep(600);

    console.log("\nProducing 'invoice-created' in realm beta...\n");
    betaBilling.produce('invoice-created', { invoice: 'BETA-001' });
    await sleep(600);

    console.log('\nDone — same producer/consumer names, fully isolated by realm.');
    console.log('(Beyond static tokens, the server also supports HS256 JWTs, an external');
    console.log(' auth URL, per-realm pre-shared keys, and a manager-approved authorization');
    console.log(' request flow — see AUTHENTICATION.md in the tyo-mq repo.)');
    process.exit(0);
}

main().catch((err) => { console.error(err); process.exit(1); });
