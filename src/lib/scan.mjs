// Price scanning: dream2000 bulk Shopify feed + fasterwheeler brand pages.
import { DREAM, BIKES } from './catalog.mjs';

const UA = 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Safari/537.36';

// dream2000 answers 403 unless the request looks like a browser navigation, so send the full header set.
const DREAM_HEADERS = {
  Accept: 'application/json, text/plain, */*',
  'Accept-Language': 'ar-EG,ar;q=0.9,en;q=0.8',
  Referer: 'https://dream2000.com/',
  'sec-ch-ua': '"Chromium";v="131", "Not_A Brand";v="24"',
  'sec-ch-ua-platform': '"Windows"',
  'Sec-Fetch-Dest': 'empty',
  'Sec-Fetch-Mode': 'cors',
  'Sec-Fetch-Site': 'same-origin',
  'User-Agent': UA
};

const FW_HEADERS = {
  Accept: 'text/html,application/xhtml+xml,application/xml;q=0.9,*/*;q=0.8',
  'Accept-Language': 'ar-EG,ar;q=0.9,en;q=0.8',
  'User-Agent': UA
};

async function getJson(url, headers, tries = 3) {
  let last;
  for (let i = 0; i < tries; i++) {
    try {
      const r = await fetch(url, { headers });
      if (r.ok) return await r.json();
      last = new Error('HTTP ' + r.status + ' ' + url);
    } catch (e) {
      last = e;
    }
    if (i < tries - 1) await new Promise(s => setTimeout(s, 800));
  }
  throw last;
}

async function getText(url, headers, tries = 2) {
  let last;
  for (let i = 0; i < tries; i++) {
    try {
      const r = await fetch(url, { headers });
      if (r.ok) return await r.text();
      last = new Error('HTTP ' + r.status + ' ' + url);
    } catch (e) {
      last = e;
    }
    if (i < tries - 1) await new Promise(s => setTimeout(s, 800));
  }
  throw last;
}

// Returns { itemId: price } for every catalogue item still found in the store.
export async function scanDream(maxPages = 30) {
  const wanted = new Set(DREAM.map(d => d.id));
  const prices = {};
  let pagesRead = 0;
  for (let n = 1; n <= maxPages; n += 3) {
    const batch = await Promise.all(
      [0, 1, 2].map(async k => {
        try {
          return await getJson(`https://dream2000.com/products.json?limit=250&page=${n + k}`, DREAM_HEADERS);
        } catch {
          return { products: [] };
        }
      })
    );
    let any = false;
    for (const page of batch) {
      if (!page || !Array.isArray(page.products) || !page.products.length) continue;
      any = true;
      pagesRead++;
      for (const p of page.products) {
        const pid = String(p.id);
        if (!wanted.has(pid)) continue;
        const vs = p.variants || [];
        // The site's published price is the first variant's price, so keep comparing that one:
        // taking the cheapest variant would show a "drop" whenever a cheaper config exists.
        const first = vs.length ? Number(vs[0].price) : 0;
        const vals = vs.map(v => Number(v.price)).filter(x => x > 0);
        if (first > 0) prices[pid] = first;
        else if (vals.length) prices[pid] = Math.min(...vals);
      }
    }
    if (!any) break;
  }
  return { prices, pagesRead };
}

function htmlToText(html) {
  return html
    .replace(/<script[\s\S]*?<\/script>/gi, ' ')
    .replace(/<style[\s\S]*?<\/style>/gi, ' ')
    .replace(/<[^>]+>/g, ' ')
    .replace(/&nbsp;/g, ' ')
    .replace(/&amp;/g, '&')
    .replace(/&#\d+;/g, ' ')
    .replace(/\s+/g, ' ');
}

// Returns { itemId: price } for bikes found on the brand pages.
export async function scanBikes() {
  const pages = [...new Set(BIKES.map(b => b.page))];
  const prices = {};
  for (const url of pages) {
    let html;
    try {
      html = await getText(url, FW_HEADERS);
    } catch {
      continue;
    }
    const text = htmlToText(html);
    const found = new Map();
    const re = /([A-Za-z][A-Za-z0-9 .+/-]{1,44}?)\s*EGP\s*([0-9][0-9,]{2,12})/g;
    let m;
    while ((m = re.exec(text))) {
      const name = m[1].trim().replace(/\s+/g, ' ');
      const price = Number(m[2].replace(/,/g, ''));
      if (price > 500 && !found.has(name)) found.set(name, price);
    }
    const keys = [...found.keys()];
    for (const b of BIKES) {
      if (b.page !== url) continue;
      const want = b.name.toLowerCase();
      let price = found.get(b.name);
      if (!price) {
        // page text often glues the previous model onto the name; accept a key that ends with it
        const hit = keys
          .filter(k => k.toLowerCase() === want || k.toLowerCase().endsWith(' ' + want) || k.toLowerCase().endsWith(want))
          .sort((a, c) => a.length - c.length)[0];
        if (hit) price = found.get(hit);
      }
      if (price) prices[b.id] = price;
    }
  }
  return prices;
}

export async function scanAll() {
  const [dream, bikes] = await Promise.all([scanDream(), scanBikes().catch(() => ({}))]);
  return { dream: dream.prices, pagesRead: dream.pagesRead, bikes };
}
