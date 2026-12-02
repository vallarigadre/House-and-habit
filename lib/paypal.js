// Shared PayPal helpers for the shop. Secrets live in Cloudflare Pages > Settings > Variables and secrets:
// PAYPAL_CLIENT_ID, PAYPAL_CLIENT_SECRET, and PAYPAL_ENV ("live" for real payments; anything else uses the sandbox).
export const base = (env) => (String(env.PAYPAL_ENV || "").trim() === "live" ? "https://api-m.paypal.com" : "https://api-m.sandbox.paypal.com");

export async function token(env) {
  const id = String(env.PAYPAL_CLIENT_ID || "").trim();
  const secret = String(env.PAYPAL_CLIENT_SECRET || "").trim();
  if (!id || !secret) throw new Error("PayPal is not set up yet");
  const r = await fetch(base(env) + "/v1/oauth2/token", {
    method: "POST",
    headers: { Authorization: "Basic " + btoa(id + ":" + secret), "Content-Type": "application/x-www-form-urlencoded" },
    body: "grant_type=client_credentials",
  });
  if (!r.ok) throw new Error("PayPal sign-in failed (" + r.status + ")");
  return (await r.json()).access_token;
}

// The published catalog and shop settings (built from shop/catalog.json and shop/config.json).
export async function shopData(request, env) {
  const r = await env.ASSETS.fetch(new Request(new URL("/shop/data.json", request.url)));
  return r.json();
}

export const json = (data, status = 200) => new Response(JSON.stringify(data), { status, headers: { "Content-Type": "application/json", "Cache-Control": "no-store" } });

export async function ensure(db) {
  await db.prepare(`CREATE TABLE IF NOT EXISTS shop_orders (
    id TEXT PRIMARY KEY, created TEXT NOT NULL, status TEXT, total TEXT, discount TEXT, lines TEXT,
    email TEXT, name TEXT, ship TEXT, captured TEXT, printify TEXT)`).run();
}

// Password check shared with the stats page (STATS_PASSWORD, or the built-in one).
const BUILT_IN_HASH = "9e4cc6ef26418abbca511e6a6535bfbe283ec0da63183f7b5595123cb8b8cbe0";
async function sha(s) {
  const buf = await crypto.subtle.digest("SHA-256", new TextEncoder().encode(s));
  return [...new Uint8Array(buf)].map((x) => x.toString(16).padStart(2, "0")).join("");
}
export async function allowed(key, env) {
  if (!key) return false;
  const want = env.STATS_PASSWORD ? await sha(env.STATS_PASSWORD) : BUILT_IN_HASH;
  const got = await sha(key);
  let diff = got.length ^ want.length;
  for (let i = 0; i < Math.min(got.length, want.length); i++) diff |= got.charCodeAt(i) ^ want.charCodeAt(i);
  return diff === 0;
}

// Prices always come from the catalog, never from the browser. Returns null if anything is off.
export function priceCart(data, lines) {
  if (!Array.isArray(lines) || !lines.length || lines.length > 30) return null;
  const out = [];
  for (const l of lines) {
    const p = data.products.find((x) => x.variants.some((v) => v.id === String(l.variant)));
    if (!p) return null;
    const v = p.variants.find((x) => x.id === String(l.variant));
    const qty = Math.min(20, Math.max(1, parseInt(l.qty, 10) || 1));
    const personalization = String(l.personalization || "").replace(/[^\p{L}\p{N} .,'&-]/gu, "").trim().slice(0, 24);
    if (p.personalize && !personalization) return null;
    out.push({ handle: p.handle, title: p.title.split(" | ")[0], variant: v.id, variantTitle: p.variants.length > 1 ? v.title : "", price: v.price, qty, personalization, collections: p.collections });
  }
  const sub = out.reduce((s, l) => s + l.price * l.qty, 0);
  const o = data.config.offer;
  let disc = 0;
  if (o && o.amount) {
    const n = out.filter((l) => !o.collection || l.collections.includes(o.collection)).reduce((s, l) => s + l.qty, 0);
    if (n >= o.minQty) disc = o.amount;
  }
  return { lines: out, sub, disc, total: Math.max(0, sub - disc) };
}
