// POST { email, ids[] } -> double opt-in confirmation email.
import { readJson, tokenFor, readSub, writeSub } from '../lib/store.mjs';
import { sendMail, confirmEmail, mailEnabled } from '../lib/mail.mjs';
import { DREAM, BIKES } from '../lib/catalog.mjs';

const KNOWN = new Set([...DREAM.map(d => d.id), ...BIKES.map(b => b.id)]);
const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[a-z]{2,}$/i;

export default async function handler(req, res) {
  if (req.method !== 'POST') return res.status(405).json({ ok: false, message: 'POST only' });
  if (!mailEnabled()) return res.status(503).json({ ok: false, message: 'التنبيهات بالإيميل مش متاحة دلوقتي.' });
  let body = req.body;
  if (typeof body === 'string') {
    try {
      body = JSON.parse(body);
    } catch {
      body = {};
    }
  }
  body = body || {};
  const email = String(body.email || '').trim().toLowerCase();
  const ids = Array.isArray(body.ids) ? body.ids.map(String).filter(id => KNOWN.has(id)).slice(0, 60) : [];
  if (!EMAIL_RE.test(email) || email.length > 120) {
    return res.status(400).json({ ok: false, message: 'اكتب إيميل صحيح.' });
  }
  if (!ids.length) {
    return res.status(400).json({ ok: false, message: 'احفظ أجهزة في المفضلة الأول.' });
  }
  const token = tokenFor(email);
  const existing = await readSub(token).catch(() => null);
  const state = await readJson('prices/state.json').catch(() => null);
  const prices = (state && state.prices) || {};
  const seen = { ...((existing && existing.seen) || {}) };
  ids.forEach(id => {
    if (prices[id] > 0) seen[id] = prices[id];
  });
  const sub = {
    email,
    token,
    ids,
    confirmed: existing ? !!existing.confirmed : false,
    created: (existing && existing.created) || new Date().toISOString(),
    updated: new Date().toISOString(),
    seen
  };
  await writeSub(sub);
  if (!sub.confirmed) {
    try {
      await sendMail({ to: email, ...confirmEmail({ token }) });
    } catch (e) {
      return res.status(502).json({ ok: false, message: 'مقدرناش نبعت الإيميل دلوقتي. جرّب تاني بعد شوية.' });
    }
  }
  return res.status(200).json({
    ok: true,
    pending: !sub.confirmed,
    message: sub.confirmed
      ? 'اتسجلت ✓ هنبلغك لو سعر جهاز من المفضلة نزل.'
      : 'بعتنالك إيميل فيه لينك تأكيد، افتحه عشان التنبيهات تشتغل.'
  });
}
