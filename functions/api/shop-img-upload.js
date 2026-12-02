// One-time upload of shop photos into the D1 database (used while moving off Shopify).
// Needs the upload token in the x-upload header. Remove this file once the photos are in.
const TOKEN_HASH = "6d7445ff13af67c1b8cb36d83d332162fb8bcb637b67ac9316222ad251764d92";
async function sha(s) {
  const buf = await crypto.subtle.digest("SHA-256", new TextEncoder().encode(s));
  return [...new Uint8Array(buf)].map((x) => x.toString(16).padStart(2, "0")).join("");
}
export async function onRequestPost({ request, env }) {
  if ((await sha(request.headers.get("x-upload") || "")) !== TOKEN_HASH) return new Response("no", { status: 403 });
  const p = new URL(request.url).searchParams.get("path") || "";
  if (!/^[a-z0-9-]+\/\d+(-600)?\.jpg$/.test(p)) return new Response("bad path", { status: 400 });
  const data = await request.arrayBuffer();
  if (!data.byteLength || data.byteLength > 1900000) return new Response("bad size", { status: 400 });
  await env.DB.prepare("CREATE TABLE IF NOT EXISTS shop_images (path TEXT PRIMARY KEY, type TEXT, data BLOB, size INTEGER)").run();
  await env.DB.prepare("INSERT OR REPLACE INTO shop_images (path, type, data, size) VALUES (?,?,?,?)").bind(p, "image/jpeg", data, data.byteLength).run();
  return Response.json({ ok: true, path: p, size: data.byteLength });
}
