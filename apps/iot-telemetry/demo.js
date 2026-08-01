/**
 * IoT telemetry demo
 *
 * Simulated devices publish readings to hierarchical topics and listen for
 * commands on their own command topic — the classic MQTT shape, over tyo-mq:
 *
 *   org/tyolab/<site>/<device>/telemetry     device → cloud
 *   org/tyolab/<site>/<device>/cmd           cloud  → device
 *
 * A monitor subscribes with wildcards (`+` = one level, `#` = the rest),
 * watches every site at once, and sends a targeted command back to any
 * device that runs hot. No device knows the monitor exists, and the monitor
 * doesn't know how many devices there are — the topic tree is the contract.
 *
 * Run: node apps/iot-telemetry/demo.js
 */

'use strict';

const { Server } = require('tyo-mq');
const { Factory } = require('tyo-mq-client');

const PORT = 17371;
const TEMP_LIMIT = 30;

const server = new Server();
server.logger.set_level('ERROR');
server.start(PORT);

const quiet = { log() {}, info() {}, warn() {}, debug() {}, error: console.error };
const factory = new Factory({ host: '127.0.0.1', port: PORT, protocol: 'http', logger: quiet });

const sleep = (ms) => new Promise((resolve) => setTimeout(resolve, ms));

/**
 * A simulated device: publishes a temperature reading every `intervalMs`,
 * and obeys 'cool-down' commands sent to its own cmd topic.
 */
async function startDevice(site, id, baseTemp, intervalMs) {
    const topicBase = `org/tyolab/${site}/${id}`;
    const label = `${site}/${id}`.padEnd(14);

    const out = await factory.createProducer(`device-${site}-${id}`);
    const inbox = await factory.createConsumer(`device-${site}-${id}-inbox`);

    let coolingDown = false;
    inbox.subscribe(`${topicBase}/cmd`, (cmd) => {
        console.log(`[device ${label}] received command: ${cmd.action} — fan ON`);
        coolingDown = true;
    }, { mode: 'topic' });

    const timer = setInterval(() => {
        const drift = coolingDown ? -4 : Math.random() * 3;
        const value = Math.round((baseTemp + drift) * 10) / 10;
        out.produce(`${topicBase}/telemetry`, { temperature: value, unit: 'C' });
    }, intervalMs);

    return () => { clearInterval(timer); inbox.disconnect(); out.disconnect(); };
}

async function main() {
    // The monitor: one wildcard subscription covers every device on every site.
    const monitor = await factory.createConsumer('fleet-monitor');
    const commander = await factory.createProducer('fleet-commander');
    const alerted = new Set();

    monitor.subscribe('org/tyolab/+/+/telemetry', (data, from, ack, raw) => {
        const [, , site, device] = raw.event.split('/');
        const hot = data.temperature > TEMP_LIMIT;
        console.log(`[monitor       ] ${raw.event.padEnd(38)} ${data.temperature}°C${hot ? '  ⚠ OVER LIMIT' : ''}`);

        if (hot && !alerted.has(raw.event)) {
            alerted.add(raw.event);
            console.log(`[monitor       ] sending cool-down command to ${site}/${device}`);
            commander.produce(`org/tyolab/${site}/${device}/cmd`, { action: 'cool-down' });
        }
    }, { mode: 'topic' });

    await sleep(300);

    console.log(`Starting 3 devices on 2 sites (temperature limit ${TEMP_LIMIT}°C)...\n`);
    const stops = [
        await startDevice('sydney', 'pump-1', 22, 900),
        await startDevice('sydney', 'oven-1', 31, 1100), // runs hot on purpose
        await startDevice('tokyo', 'pump-7', 24, 1000)
    ];
    await sleep(300);

    // Let the simulation run for a few seconds.
    await sleep(6000);

    stops.forEach((stop) => stop());
    console.log('\nDone — one wildcard subscription monitored every device, and the hot');
    console.log('device was commanded back down over its own cmd topic. Add devices and');
    console.log('sites freely; nothing else needs to change.');
    process.exit(0);
}

main().catch((err) => { console.error(err); process.exit(1); });
