const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const { Writable } = require('node:stream');
const {
  escapeCsvCell,
  streamCsvExport,
  streamNdjsonExport,
} = require('../dist/middleware/stream-export');

function createCollector() {
  const chunks = [];
  const writable = new Writable({
    write(chunk, _encoding, callback) {
      chunks.push(Buffer.from(chunk));
      callback();
    },
  });
  return {
    writable,
    text: () => Buffer.concat(chunks).toString('utf8'),
  };
}

async function main() {
  console.log('--- Group C Scale & Streaming Verification ---');

  // 1. Streaming NDJSON handles async generators cleanly without pre-buffering
  async function* generateOrders() {
    for (let i = 1; i <= 500; i += 1) {
      yield { orderId: `ord_${i}`, totalPaise: i * 100 };
    }
  }
  const ndjsonOut = createCollector();
  const ndjsonCount = await streamNdjsonExport(generateOrders(), ndjsonOut.writable);
  assert.equal(ndjsonCount, 500);
  const lines = ndjsonOut.text().trim().split('\n');
  assert.equal(lines.length, 500);
  assert.deepEqual(JSON.parse(lines[0]), { orderId: 'ord_1', totalPaise: 100 });
  assert.deepEqual(JSON.parse(lines[499]), { orderId: 'ord_500', totalPaise: 50000 });

  // 2. CSV escaping & formula injection neutralization
  assert.equal(escapeCsvCell('=SUM(A1:A5)'), "'=SUM(A1:A5)");
  assert.equal(escapeCsvCell('hello, "world"'), '"hello, ""world"""');
  assert.equal(escapeCsvCell(null), '');

  const csvOut = createCollector();
  const csvCount = await streamCsvExport(
    ['Order', 'Note', 'Amount'],
    [
      ['BHJ-1', 'Extra spicy, no onion', 240],
      ['BHJ-2', '=cmd|calc', 180],
    ],
    csvOut.writable,
  );
  assert.equal(csvCount, 2);
  const csvLines = csvOut.text().trim().split('\n');
  assert.equal(csvLines[0], 'Order,Note,Amount');
  assert.equal(csvLines[1], 'BHJ-1,"Extra spicy, no onion",240');
  assert.equal(csvLines[2], "BHJ-2,'=cmd|calc,180");

  // 3. Static Dockerfile & .dockerignore hygiene checks
  const dockerfile = fs.readFileSync(path.join(__dirname, '../../Dockerfile'), 'utf8');
  assert.ok(dockerfile.includes('AS builder'));
  assert.ok(dockerfile.includes('USER node'));
  assert.ok(dockerfile.includes('HEALTHCHECK'));
  assert.ok(!/COPY\s+[^\n]*\.env/i.test(dockerfile));

  const dockerignore = fs.readFileSync(path.join(__dirname, '../../.dockerignore'), 'utf8');
  assert.ok(dockerignore.includes('.env'));
  assert.ok(dockerignore.includes('node_modules'));

  console.log('✓ Group C streaming export (NDJSON/CSV) and Dockerfile checks passed.');
}

main().catch((err) => {
  console.error('Group C verification failed:', err);
  process.exit(1);
});
