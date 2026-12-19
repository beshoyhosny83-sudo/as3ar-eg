// Storage: a private Vercel Blob store in production, one local JSON file when LOCAL_STATE_DIR is set (local tests only).
import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';

const HAS_BLOB = !!process.env.BLOB_READ_WRITE_TOKEN;
const LOCAL = process.env.LOCAL_STATE_DIR || '';
let sdk = null;
async function blob() {
  if (!sdk) sdk = await import('@vercel/blob');
  return sdk;
}

function localFile() {
  return path.join(LOCAL, 'state.json');
}
function localRead() {
  try {
    return JSON.parse(fs.readFileSync(localFile(), 'utf8'));
  } catch {
    return {};
  }
}
function localWrite(map) {
  fs.mkdirSync(LOCAL, { recursive: true });
  fs.writeFileSync(localFile(), JSON.stringify(map));
}

export async function readJson(pathname) {
  if (!HAS_BLOB) {
    if (!LOCAL) return null;
    const map = localRead();
    return Object.prototype.hasOwnProperty.call(map, pathname) ? map[pathname] : null;
  }
  const { get } = await blob();
  let got = null;
  try {
    got = await get(pathname, { access: 'private', useCache: false });
  } catch {
    return null;
  }
  if (!got || !got.stream) return null;
  const text = await new Response(got.stream).text();
  try {
    return JSON.parse(text);
  } catch {
    return null;
  }
}

export async function writeJson(pathname, obj) {
  if (!HAS_BLOB) {
    if (!LOCAL) throw new Error('no storage configured');
    const map = localRead();
    map[pathname] = obj;
    localWrite(map);
    return;
  }
  const { put } = await blob();
  await put(pathname, JSON.stringify(obj), {
    access: 'private',
    addRandomSuffix: false,
    allowOverwrite: true,
    contentType: 'application/json'
  });
}

export async function listJson(prefix) {
  if (!HAS_BLOB) {
    if (!LOCAL) return [];
    const map = localRead();
    return Object.keys(map)
      .filter(k => k.startsWith(prefix))
      .map(k => ({ pathname: k, data: map[k] }));
  }
  const { list, get } = await blob();
  const out = [];
  let cursor;
  do {
    const page = await list({ prefix, cursor, limit: 1000 });
    for (const b of page.blobs) {
      try {
        const got = await get(b.pathname, { access: 'private', useCache: false });
        if (!got || !got.stream) continue;
        const data = JSON.parse(await new Response(got.stream).text());
        out.push({ pathname: b.pathname, data });
      } catch {
        /* skip unreadable blob */
      }
    }
    cursor = page.cursor;
  } while (cursor);
  return out;
}

// Subscribers live at subs/<saltHash>/<token>.json: the path itself is unguessable, and the store is private.
const SALT = process.env.SUBS_SALT || 'local-dev-salt';
function saltHash() {
  return crypto.createHash('sha256').update('subs|' + SALT).digest('hex').slice(0, 16);
}
export function tokenFor(email) {
  return crypto.createHash('sha256').update(SALT + '|' + String(email || '').toLowerCase().trim()).digest('hex').slice(0, 24);
}
export function subPath(token) {
  return 'subs/' + saltHash() + '/' + token + '.json';
}
export function subPrefix() {
  return 'subs/' + saltHash() + '/';
}
export async function readSub(token) {
  return readJson(subPath(token));
}
export async function writeSub(sub) {
  return writeJson(subPath(sub.token), sub);
}
export async function listSubs() {
  const rows = await listJson(subPrefix());
  return rows.map(r => r.data).filter(Boolean);
}
