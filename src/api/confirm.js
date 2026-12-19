import { readSub, writeSub } from '../lib/store.mjs';
import { confirmPage } from '../lib/mail.mjs';

export default async function handler(req, res) {
  const t = String((req.query && req.query.t) || '').trim();
  res.setHeader('Content-Type', 'text/html; charset=utf-8');
  res.setHeader('Cache-Control', 'no-store');
  if (!/^[a-f0-9]{16,64}$/.test(t)) return res.status(400).send(confirmPage(false));
  const sub = await readSub(t).catch(() => null);
  if (!sub) return res.status(404).send(confirmPage(false));
  sub.confirmed = true;
  sub.confirmed_at = new Date().toISOString();
  await writeSub(sub);
  return res.status(200).send(confirmPage(true));
}
