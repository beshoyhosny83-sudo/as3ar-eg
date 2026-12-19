// Brevo transactional email (free plan, verified sender, no domain needed).
const ENDPOINT = 'https://api.brevo.com/v3/smtp/email';

export function mailEnabled() {
  return !!process.env.BREVO_API_KEY;
}

const SITE = process.env.SITE_URL || 'https://as3ar-eg-9f3q7.vercel.app';
const SENDER = process.env.BREVO_SENDER || 'beshoyhosny83@gmail.com';
const SENDER_NAME = process.env.BREVO_SENDER_NAME || 'أسعار الأجهزة';
const REPLY_TO = process.env.BREVO_REPLY_TO || 'beshoyhosny83@gmail.com';

export async function sendMail({ to, subject, html, text }) {
  if (!mailEnabled()) throw new Error('BREVO_API_KEY is not set');
  const body = {
    sender: { name: SENDER_NAME, email: SENDER },
    replyTo: { name: SENDER_NAME, email: REPLY_TO },
    to: [{ email: to }],
    subject,
    htmlContent: html,
    textContent: text
  };
  const r = await fetch(ENDPOINT, {
    method: 'POST',
    headers: {
      'api-key': process.env.BREVO_API_KEY,
      'content-type': 'application/json',
      accept: 'application/json'
    },
    body: JSON.stringify(body)
  });
  if (!r.ok) {
    const t = await r.text();
    throw new Error('brevo ' + r.status + ': ' + t.slice(0, 400));
  }
  return true;
}

const fmt = n => Number(n).toLocaleString('en-US');

function shell(inner) {
  return `<!doctype html><html lang="ar" dir="rtl"><head><meta charset="utf-8">
<meta name="viewport" content="width=device-width,initial-scale=1"></head>
<body style="margin:0;padding:0;background:#f5f7fa;font-family:Tahoma,Arial,sans-serif;color:#0f172a">
<div style="max-width:560px;margin:0 auto;padding:24px 16px">
<div style="background:#fff;border:1px solid #e2e8f0;border-radius:16px;padding:22px">
<div style="font-weight:800;font-size:18px;margin-bottom:14px">أسعار الأجهزة</div>
${inner}
</div>
<div style="text-align:center;font-size:11px;color:#94a3b8;margin-top:14px">
الموقع من تصميم بيشوي حسني · <a href="${SITE}" style="color:#64748b">as3ar-eg-9f3q7.vercel.app</a>
</div>
</div></body></html>`;
}

export function confirmEmail({ token }) {
  const link = `${SITE}/api/confirm?t=${token}`;
  const html = shell(`
<p style="font-size:14px;line-height:1.8;margin:0 0 14px">سجّلت إيميلك عشان نبلغك لما سعر جهاز من المفضلة ينزل. دوس على الزرار ده عشان نأكد الإيميل ونبدأ.</p>
<p style="text-align:center;margin:18px 0"><a href="${link}" style="display:inline-block;background:#0f172a;color:#fff;text-decoration:none;font-weight:700;padding:12px 22px;border-radius:11px">أكّد الإيميل</a></p>
<p style="font-size:12px;color:#64748b;line-height:1.8;margin:0">لو مش انت اللي سجّلت، اتجاهل الرسالة دي ومش هيوصلك حاجة تاني.</p>
<p style="font-size:11px;color:#94a3b8;word-break:break-all;margin:14px 0 0">${link}</p>`);
  const text = `أكّد إيميلك عشان نبلغك بنزول السعر:\n${link}`;
  return { subject: 'أكّد إيميلك — تنبيهات نزول السعر | أسعار الأجهزة', html, text };
}

export function dropEmail({ items, token }) {
  const one = items.length === 1;
  const subject = one
    ? `نزل سعر ${items[0].name} — بقى ${fmt(items[0].to)} ج.م`
    : `نزل سعر ${items.length} أجهزة من المفضلة`;
  const rows = items
    .map(
      it => `<tr>
  <td style="padding:10px 0;border-top:1px solid #f1f5f9;font-size:13.5px;line-height:1.6">
    <a href="${it.url}" style="color:#0f172a;text-decoration:none;font-weight:700">${it.name}</a><br>
    <span style="color:#94a3b8;font-size:12px">كان ${fmt(it.from)} ج.م</span>
    <span style="color:#15803d;font-weight:800;font-size:14px"> &nbsp;بقى ${fmt(it.to)} ج.م</span>
    <span style="background:#dcfce7;color:#15803d;font-size:11px;font-weight:800;border-radius:7px;padding:2px 6px">نزل ${fmt(it.from - it.to)}</span>
  </td>
</tr>`
    )
    .join('');
  const link = `${SITE}/#fav=${items.map(i => i.id).join(',')}`;
  const html = shell(`
<p style="font-size:14px;line-height:1.8;margin:0 0 6px">${one ? 'جهاز من المفضلة سعره نزل:' : 'أجهزة من المفضلة سعرها نزل:'}</p>
<table style="width:100%;border-collapse:collapse">${rows}</table>
<p style="text-align:center;margin:18px 0 6px"><a href="${link}" style="display:inline-block;background:#0f172a;color:#fff;text-decoration:none;font-weight:700;padding:11px 20px;border-radius:11px">افتح المفضلة</a></p>
<p style="font-size:11px;color:#94a3b8;text-align:center;margin:10px 0 0">الأسعار بتتغير من المتاجر في أي وقت، اتأكد من صفحة المتجر قبل ما تشتري.</p>
<p style="font-size:11px;color:#94a3b8;text-align:center;margin:6px 0 0"><a href="${SITE}/api/unsub?t=${token}" style="color:#94a3b8">إلغاء التنبيهات</a></p>`);
  const text =
    (one ? 'جهاز من المفضلة سعره نزل:\n\n' : 'أجهزة من المفضلة سعرها نزل:\n\n') +
    items.map(i => `- ${i.name}: كان ${fmt(i.from)} ج.م، بقى ${fmt(i.to)} ج.م\n${i.url}`).join('\n') +
    `\n\nالمفضلة: ${link}\nإلغاء التنبيهات: ${SITE}/api/unsub?t=${token}`;
  return { subject, html, text };
}

export function unsubPage(ok) {
  return `<!doctype html><html lang="ar" dir="rtl"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>إلغاء التنبيهات</title></head>
<body style="margin:0;background:#f5f7fa;font-family:Tahoma,Arial,sans-serif;color:#0f172a">
<div style="max-width:520px;margin:60px auto;background:#fff;border:1px solid #e2e8f0;border-radius:16px;padding:26px;text-align:center">
<div style="font-size:18px;font-weight:800;margin-bottom:10px">${ok ? 'اتلغت التنبيهات' : 'اللينك مش صالح'}</div>
<p style="font-size:14px;color:#475569;line-height:1.8;margin:0 0 18px">${ok ? 'مش هيوصلك أي إيميل تاني من الموقع.' : 'مقدرناش نلاقي التسجيل ده. جرّب تسجل من صفحة المفضلة تاني.'}</p>
<a href="${SITE}" style="display:inline-block;background:#0f172a;color:#fff;text-decoration:none;font-weight:700;padding:11px 20px;border-radius:11px">رجوع للموقع</a>
</div></body></html>`;
}

export function confirmPage(ok) {
  return `<!doctype html><html lang="ar" dir="rtl"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>تأكيد الإيميل</title></head>
<body style="margin:0;background:#f5f7fa;font-family:Tahoma,Arial,sans-serif;color:#0f172a">
<div style="max-width:520px;margin:60px auto;background:#fff;border:1px solid #e2e8f0;border-radius:16px;padding:26px;text-align:center">
<div style="font-size:18px;font-weight:800;margin-bottom:10px">${ok ? 'إيميلك اتأكد ✓' : 'اللينك مش صالح'}</div>
<p style="font-size:14px;color:#475569;line-height:1.8;margin:0 0 18px">${ok ? 'من هنا ورايح، لو سعر جهاز في المفضلة نزل، هيوصلك إيميل واحد بالخبر.' : 'مقدرناش نلاقي التسجيل ده. جرّب تسجل من صفحة المفضلة تاني.'}</p>
<a href="${SITE}" style="display:inline-block;background:#0f172a;color:#fff;text-decoration:none;font-weight:700;padding:11px 20px;border-radius:11px">افتح الموقع</a>
</div></body></html>`;
}

export { SITE };
