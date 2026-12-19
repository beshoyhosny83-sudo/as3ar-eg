// Public: today's watched prices + which ones dropped.
import { readJson } from '../lib/store.mjs';
import { mailEnabled } from '../lib/mail.mjs';

export default async function handler(req, res) {
  res.setHeader('Access-Control-Allow-Origin', '*');
  res.setHeader('Cache-Control', 'public, s-maxage=900, stale-while-revalidate=86400');
  let state = null;
  try {
    state = await readJson('prices/state.json');
  } catch (e) {
    state = null;
  }
  res.status(200).json({
    as_of: (state && state.as_of) || null,
    checked_at: (state && state.checked_at) || null,
    count: state && state.prices ? Object.keys(state.prices).length : 0,
    prices: (state && state.prices) || {},
    drops: (state && state.drops) || {},
    email: mailEnabled()
  });
}
