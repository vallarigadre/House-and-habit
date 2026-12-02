// Creates a PayPal order for the whole cart. Prices and the multi-buy discount are worked out here from the catalog.
import { base, token, shopData, json, ensure, priceCart } from "../../../lib/paypal.js";
export async function onRequestPost({ request, env }) {
  try {
    const { lines } = await request.json();
    const data = await shopData(request, env);
    const c = priceCart(data, lines);
    if (!c) return json({ error: "Your cart has an item that isn't available. Please refresh the cart." }, 400);
    const cur = "USD", m = (n) => n.toFixed(2);
    const r = await fetch(base(env) + "/v2/checkout/orders", {
      method: "POST",
      headers: { Authorization: "Bearer " + (await token(env)), "Content-Type": "application/json" },
      body: JSON.stringify({
        intent: "CAPTURE",
        purchase_units: [{
          description: "House & Habit Home order",
          amount: { currency_code: cur, value: m(c.total), breakdown: {
            item_total: { currency_code: cur, value: m(c.sub) },
            discount: { currency_code: cur, value: m(c.disc) },
            shipping: { currency_code: cur, value: "0.00" } } },
          items: c.lines.map((l) => ({
            name: (l.title + (l.variantTitle ? " (" + l.variantTitle + ")" : "") + (l.personalization ? ", name: " + l.personalization : "")).slice(0, 127),
            sku: l.variant, quantity: String(l.qty), category: "PHYSICAL_GOODS", unit_amount: { currency_code: cur, value: m(l.price) } })),
        }],
        payment_source: { paypal: { experience_context: { brand_name: "House & Habit Home", shipping_preference: "GET_FROM_FILE", user_action: "PAY_NOW" } } },
      }),
    });
    const j = await r.json();
    if (!r.ok || !j.id) return json({ error: "PayPal couldn't start the order. Please try again." }, 502);
    if (env.DB) {
      await ensure(env.DB);
      await env.DB.prepare(`INSERT OR REPLACE INTO shop_orders (id, created, status, total, discount, lines) VALUES (?,?,?,?,?,?)`)
        .bind(j.id, new Date().toISOString(), "CREATED", m(c.total), m(c.disc), JSON.stringify(c.lines.map(({ collections, ...l }) => l))).run();
    }
    return json({ id: j.id });
  } catch (e) {
    return json({ error: String(e.message || e) }, 500);
  }
}
