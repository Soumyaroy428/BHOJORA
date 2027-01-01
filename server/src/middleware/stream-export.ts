import { Readable } from 'node:stream';
import { pipeline } from 'node:stream/promises';
import type { Writable } from 'node:stream';

export function escapeCsvCell(value: unknown): string {
  const raw = value === null || value === undefined ? '' : String(value);
  // Prevent spreadsheet formula injection (=, +, -, @, tab, CR)
  const neutralized = /^[=+\-@\t\r]/.test(raw) ? `'${raw}` : raw;
  if (/[",\r\n]/.test(neutralized)) {
    return `"${neutralized.replace(/"/g, '""')}"`;
  }
  return neutralized;
}

export async function streamNdjsonExport<T>(
  source: AsyncIterable<T> | Iterable<T>,
  destination: Writable,
): Promise<number> {
  let count = 0;
  async function* generate() {
    for await (const item of source) {
      count += 1;
      yield `${JSON.stringify(item)}\n`;
    }
  }
  await pipeline(Readable.from(generate()), destination);
  return count;
}

export async function streamCsvExport(
  headers: readonly string[],
  rows: AsyncIterable<readonly unknown[]> | Iterable<readonly unknown[]>,
  destination: Writable,
): Promise<number> {
  let count = 0;
  async function* generate() {
    yield `${headers.map(escapeCsvCell).join(',')}\n`;
    for await (const row of rows) {
      count += 1;
      yield `${row.map(escapeCsvCell).join(',')}\n`;
    }
  }
  await pipeline(Readable.from(generate()), destination);
  return count;
}
