# IoT telemetry

Simulated devices publish readings to hierarchical topics and obey commands on
their own command topic — the classic MQTT shape, over tyo-mq.

```bash
node apps/iot-telemetry/demo.js
```

![iot telemetry demo output](../../docs/iot-telemetry-terminal.png)

Topic layout:

```
org/tyolab/<site>/<device>/telemetry     device → cloud
org/tyolab/<site>/<device>/cmd           cloud  → device
```

- A fleet monitor covers **every device on every site** with a single
  wildcard subscription: `org/tyolab/+/+/telemetry` with `{ mode: 'topic' }`
  (`+` matches one level, `#` matches any trailing levels).
- When a device reports a temperature over the limit, the monitor produces a
  `cool-down` command to that device's own `cmd` topic; the device fans down.
- Devices and the monitor know nothing about each other — the topic tree is
  the whole contract. Add sites and devices freely; nothing else changes.

Topic subscriptions compose with the reliability options, e.g.
`{ mode: 'topic', durable: true, ack: true }` for telemetry that must survive
a monitor restart.
