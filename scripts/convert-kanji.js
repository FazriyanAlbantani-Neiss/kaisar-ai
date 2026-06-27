/**
 * Konversi src/data/kanji/nX.js → nX.json
 */
const fs = require('fs');
const path = require('path');

const DIR = path.join(__dirname, '..', 'src', 'data', 'kanji');
const LEVELS = ['n1', 'n2', 'n3', 'n4', 'n5'];

let totalRecords = 0;
const summary = [];

for (const level of LEVELS) {
    const jsPath = path.join(DIR, level + '.js');
    const jsonPath = path.join(DIR, level + '.json');

    if (!fs.existsSync(jsPath)) {
        console.warn('Skip ' + level + '.js (not found)');
        continue;
    }

    const raw = fs.readFileSync(jsPath, 'utf-8');
    const stripped = raw.replace(/^\s*window\.kanji_N\d+\s*=\s*/, '').trim();
    const cleaned = stripped.replace(/;?\s*$/, '').trim();

    let parsed;
    try {
        parsed = JSON.parse(cleaned);
    } catch (err) {
        console.error('Gagal parse ' + level + '.js:', err.message);
        process.exit(1);
    }

    if (!Array.isArray(parsed)) {
        console.error(level + '.js bukan array');
        process.exit(1);
    }

    fs.writeFileSync(jsonPath, JSON.stringify(parsed, null, 2), 'utf-8');
    fs.unlinkSync(jsPath);

    const count = parsed.length;
    totalRecords += count;
    summary.push({ level: level, count: count, jsonSize: fs.statSync(jsonPath).size });

    console.log('OK ' + level + '.js -> ' + level + '.json  (' + count + ' entries, ' + (fs.statSync(jsonPath).size / 1024).toFixed(1) + ' KB)');
}

console.log('---');
console.log('Total: ' + totalRecords + ' entries');
console.log(JSON.stringify(summary, null, 2));
