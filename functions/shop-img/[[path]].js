// Serves the shop photos stored in D1 (table shop_images), cached hard at Cloudflare's edge and in browsers.
export async function onRequestGet({ request, env, params, waitUntil }) {
  const p = (params.path || []).join("/");
  if (!/^[a-z0-9-]+\/\d+(-600)?\.jpg$/.test(p)) return new Response("Not found", { status: 404 });
  const cache = caches.default;
  const hit = await cache.match(request);
  if (hit) return hit;
  const row = await env.DB.prepare("SELECT type, data FROM shop_images WHERE path = ?").bind(p).first();
  if (!row) return new Response("Not found", { status: 404 });
  const res = new Response(new Uint8Array(row.data), { headers: { "Content-Type": row.type || "image/jpeg", "Cache-Control": "public, max-age=31536000, immutable" } });
  waitUntil(cache.put(request, res.clone()));
  return res;
}
