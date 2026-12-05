// Download every photo from the Supabase "photos" bucket (thumbnails skipped, they can be rebuilt).
// Usage: SUPABASE_URL=… SUPABASE_SERVICE_ROLE_KEY=… node scripts/backup-photos.mjs backup/photos
import { mkdir, writeFile } from 'node:fs/promises';
import { dirname, join } from 'node:path';
import { Buffer } from 'node:buffer';
import process from 'node:process';

const BUCKET = 'photos';
const base = (process.env.SUPABASE_URL ?? '').replace(/\/+$/, '');
const key = process.env.SUPABASE_SERVICE_ROLE_KEY ?? '';
const outDir = process.argv[2] ?? 'backup/photos';
if (!base || !key) {
  console.error('Set SUPABASE_URL and SUPABASE_SERVICE_ROLE_KEY');
  process.exit(1);
}

// New-style keys (sb_secret_…) go only in `apikey`; legacy JWT keys also go in Authorization.
const headers = key.startsWith('sb_') ? { apikey: key } : { apikey: key, Authorization: `Bearer ${key}` };

async function list(prefix) {
  const files = [];
  for (let offset = 0; ; offset += 1000) {
    const res = await fetch(`${base}/storage/v1/object/list/${BUCKET}`, {
      method: 'POST',
      headers: { ...headers, 'Content-Type': 'application/json' },
      body: JSON.stringify({ prefix, limit: 1000, offset, sortBy: { column: 'name', order: 'asc' } }),
    });
    if (!res.ok) throw new Error(`List "${prefix}" failed: ${res.status} ${await res.text()}`);
    const page = await res.json();
    for (const item of page) {
      const path = prefix ? `${prefix}/${item.name}` : item.name;
      if (item.id === null) files.push(...(await list(path))); // a folder
      else if (!item.name.includes('.thumb.')) files.push(path);
    }
    if (page.length < 1000) return files;
  }
}

const files = await list('');
console.log(`Found ${files.length} photos`);

let done = 0;
let bytes = 0;
const failed = [];
const queue = [...files];
async function worker() {
  for (let path = queue.shift(); path; path = queue.shift()) {
    try {
      const url = `${base}/storage/v1/object/authenticated/${BUCKET}/${path.split('/').map(encodeURIComponent).join('/')}`;
      const res = await fetch(url, { headers });
      if (!res.ok) throw new Error(`HTTP ${res.status}`);
      const buf = Buffer.from(await res.arrayBuffer());
      const target = join(outDir, path);
      await mkdir(dirname(target), { recursive: true });
      await writeFile(target, buf);
      bytes += buf.length;
    } catch (e) {
      failed.push(`${path}: ${e.message}`);
    }
    if (++done % 50 === 0) console.log(`  ${done}/${files.length}`);
  }
}
await Promise.all(Array.from({ length: 6 }, worker));

console.log(`Downloaded ${files.length - failed.length} photos, ${(bytes / 1024 / 1024).toFixed(1)} MB`);
if (failed.length) {
  console.error(`Failed (${failed.length}):\n${failed.join('\n')}`);
  process.exit(1);
}
