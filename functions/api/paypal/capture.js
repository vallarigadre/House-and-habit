// Captures an approved PayPal order and saves the buyer and shipping details, ready to place in Printify by hand.
// GET (with the stats password in the x-key header) lists every order for the admin page.
import { base, token, json, ensure, allowed } from "../../../lib/paypal.js";
export async function onRequestPost({ request, env }) {
  try {
    const { orderID } = await request.json();
    if (!/^[A-Z0-9]{10,25}$/.test(orderID || "")) return json({ error: "Bad order" }, 400);
    const r = await fetch(base(env) + `/v2/checkout/orders/${orderID}/capture`, {
      method: "POST",
      headers: { Authorization: "Bearer " + (await token(env)), "Content-Type": "application/json" },
    });
    const j = await r.json();
    const status = j.status || (j.details && j.details[0] && j.details[0].issue) || "ERROR";
    if (env.DB) {
      await ensure(env.DB);
      const pu = (j.purchase_units || [])[0] || {};
      const sh = pu.shipping || {};
      await env.DB.prepare(`UPDATE shop_orders SET status = ?, email = ?, name = ?, ship = ?, captured = ? WHERE id = ?`).bind(
        status, (j.payer && j.payer.email_address) || "", (sh.name && sh.name.full_name) || "", JSON.stringify(sh.address || {}), new Date().toISOString(), orderID
      ).run();
    }
    return json({ status });
  } catch (e) {
    return json({ error: String(e.message || e) }, 500);
  }
}
export async function onRequestGet({ request, env }) {
  if (!(await allowed(request.headers.get("x-key") || "", env))) return json({ error: "wrong password" }, 401);
  await ensure(env.DB);
  const { results } = await env.DB.prepare(`SELECT * FROM shop_orders WHERE status <> 'CREATED' ORDER BY created DESC LIMIT 200`).all();
  return json({ orders: results });
}
