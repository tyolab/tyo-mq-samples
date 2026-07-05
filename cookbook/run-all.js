/**
 * Runs every cookbook sample in sequence and stops at the first failure.
 *
 * Run: node cookbook/run-all.js
 */

'use strict';

const { spawnSync } = require('child_process');
const fs = require('fs');
const path = require('path');

const scripts = fs.readdirSync(__dirname)
    .filter((f) => /^\d\d-.*\.js$/.test(f))
    .sort();

for (const script of scripts) {
    console.log(`\n${'='.repeat(72)}\n  ${script}\n${'='.repeat(72)}\n`);
    const result = spawnSync(process.execPath, [path.join(__dirname, script)], {
        stdio: 'inherit',
        timeout: 60000
    });
    if (result.status !== 0) {
        console.error(`\n${script} exited with status ${result.status}`);
        process.exit(1);
    }
}

console.log(`\nAll ${scripts.length} cookbook samples completed successfully.`);
