// Minimal zip reader (stored and deflated entries), no dependencies. Enough for submissions from
// Windows "Send to > Compressed folder", GitHub "Download ZIP", 7-Zip and macOS Archive Utility.
import { inflateRawSync } from 'node:zlib';

/** Returns [{ path, data: Buffer }] for every file in the archive (folders are skipped). */
export function readZip(buf) {
  let eocd = -1;
  for (let i = buf.length - 22; i >= Math.max(0, buf.length - 65557); i--) {
    if (buf.readUInt32LE(i) === 0x06054b50) { eocd = i; break; }
  }
  if (eocd < 0) throw new Error('Not a zip file');
  const count = buf.readUInt16LE(eocd + 10);
  let p = buf.readUInt32LE(eocd + 16);
  const files = [];
  for (let n = 0; n < count; n++) {
    if (buf.readUInt32LE(p) !== 0x02014b50) throw new Error('Damaged zip (central directory)');
    const method = buf.readUInt16LE(p + 10);
    const size = buf.readUInt32LE(p + 20);
    const nameLen = buf.readUInt16LE(p + 28);
    const extraLen = buf.readUInt16LE(p + 30);
    const commentLen = buf.readUInt16LE(p + 32);
    const local = buf.readUInt32LE(p + 42);
    const path = buf.subarray(p + 46, p + 46 + nameLen).toString('utf8').replace(/\\/g, '/');
    p += 46 + nameLen + extraLen + commentLen;
    if (path.endsWith('/')) continue;
    const start = local + 30 + buf.readUInt16LE(local + 26) + buf.readUInt16LE(local + 28);
    const raw = buf.subarray(start, start + size);
    if (method === 0) files.push({ path, data: Buffer.from(raw) });
    else if (method === 8) files.push({ path, data: inflateRawSync(raw) });
    else files.push({ path, data: null, error: `unsupported compression ${method}` });
  }
  return files;
}

/**
 * Picks, for each required path (e.g. "projects/capture/src/app/capture/trade-capture.ts"), the zip entry
 * that ends with the longest part of it. Works whether the zip holds the whole repo, a top folder such as
 * "lumen-ui-main/", or only "src/app". Ignores node_modules, dist and .angular.
 */
export function pickRequired(entries, required) {
  const usable = entries.filter((e) => e.data && !/(^|\/)(node_modules|dist|\.angular|\.git)\//.test(e.path));
  return required.map((req) => {
    const want = req.split('/');
    let best = null;
    let bestLen = 0;
    for (const e of usable) {
      const have = e.path.split('/');
      let k = 0;
      while (k < want.length && k < have.length && want[want.length - 1 - k] === have[have.length - 1 - k]) k++;
      // the file name and at least its folder must match, so "app.ts" alone never matches
      if (k >= Math.min(2, want.length) && k > bestLen) { best = e; bestLen = k; }
      else if (k === bestLen && best && k > 0 && e.path.length < best.path.length) best = e;
    }
    return { path: req, from: best?.path ?? null, data: best?.data ?? null };
  });
}
