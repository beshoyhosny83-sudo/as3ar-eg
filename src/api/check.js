// Daily price check (Vercel cron). Also runnable by hand with the CRON_SECRET bearer.
import { scanAll } from '../lib/scan.mjs';
import { readJson, writeJson, listSubs, writeSub } from '../lib/store.mjs';
import { sendMail, dropEmail, mailEnabled } from '../lib/mail.mjs';
import { DREAM, BIKES } from '../lib/catalog.mjs';

const TZ = 'Africa/Cairo';
const arDate = (d = new Date()) =>
  new Intl.DateTimeFormat('ar-EG-u-nu-latn', { timeZone: TZ, weekday: 'long', day: 'numeric', month: 'long', year: 'numeric' })
    .format(d)
    .replace(/،/g, '')
    .replace(/\s+/g, ' ')
    .trim();

const ITEM = new Map();
DREAM.forEach(d => ITEM.set(d.id, { name: d.name, url: 'https://dream2000.com/products/' + d.h }));
BIKES.forEach(b => ITEM.set(b.id, { name: b.name, url: b.page }));

export default async function handler(req, res) {
  const secret = process.env.CRON_SECRET;
  if (secret && req.headers.authorization !== 'Bearer ' + secret) {
    return res.status(401).json({ error: 'unauthorized' });
  }
  const started = Date.now();
  let scan;
  try {
    scan = await scanAll();
  } catch (e) {
    return res.status(502).json({ error: 'scan failed', detail: String(e) });
  }
  const dreamCount = Object.keys(scan.dream).length;
  if (dreamCount < 140) {
    // Never overwrite yesterday's prices with a half-finished scan: that would fake a price rise.
    return res.status(502).json({ error: 'dream2000 scan incomplete', dreamCount, pagesRead: scan.pagesRead });
  }
  const now = { ...scan.dream, ...scan.bikes };
  const prev = (await readJson('prices/state.json')) || {};
  const prevPrices = prev.prices || {};
  const firstRun = !Object.keys(prevPrices).length;
  const drops = { ...(prev.drops || {}) };
  const prices = {};
  for (const [id, p] of Object.entries(now)) {
    prices[id] = p;
    const old = prevPrices[id];
    const d = drops[id];
    if (!(old > 0)) continue;
    if (p < old) {
      drops[id] = { ref: d && d.ref > old ? d.ref : old, p };
    } else if (p === old) {
      if (d) d.p = p;
    } else if (d) {
      if (p >= d.ref) delete drops[id];
      else d.p = p;
    }
  }
  const state = {
    as_of: arDate(),
    checked_at: new Date().toISOString(),
    prices,
    drops,
    watched: Object.keys(prices).length
  };
  await writeJson('prices/state.json', state);

  let mailed = 0;
  const failures = [];
  if (!firstRun && mailEnabled()) {
    let subs = [];
    try {
      subs = await listSubs();
    } catch (e) {
      failures.push('listSubs: ' + e.message);
    }
    for (const sub of subs) {
      if (!sub || !sub.confirmed || !Array.isArray(sub.ids)) continue;
      const hits = [];
      for (const id of sub.ids) {
        const p = prices[id];
        const seen = sub.seen && sub.seen[id];
        if (p > 0 && seen > 0 && p < seen) {
          const meta = ITEM.get(id) || { name: id, url: '' };
          hits.push({ id, name: meta.name, url: meta.url, from: seen, to: p });
        }
      }
      if (!hits.length) continue;
      try {
        await sendMail({ to: sub.email, ...dropEmail({ items: hits, token: sub.token }) });
        sub.seen = { ...(sub.seen || {}) };
        hits.forEach(h => {
          sub.seen[h.id] = h.to;
        });
        sub.last_sent = new Date().toISOString();
        await writeSub(sub);
        mailed++;
      } catch (e) {
        failures.push('mail ' + sub.token + ': ' + e.message);
      }
    }
  }
  return res.status(200).json({
    ok: true,
    first_run: firstRun,
    as_of: state.as_of,
    watched: state.watched,
    dream: dreamCount,
    bikes: Object.keys(scan.bikes).length,
    pages: scan.pagesRead,
    drops: Object.keys(drops).length,
    mailed,
    failures,
    ms: Date.now() - started
  });
}
