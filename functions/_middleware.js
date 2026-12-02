// Old shop links (shop.houseandhabit.blog, from pins, posts and ads) go to the same page in the new shop at /shop/.
export async function onRequest({ request, next }) {
  const url = new URL(request.url);
  if (url.hostname !== "shop.houseandhabit.blog") return next();
  let p = url.pathname.replace(/\/+$/, "");
  let to = "/shop/";
  let m;
  if ((m = p.match(/\/products\/([^/]+)$/))) to = `/shop/products/${m[1]}/`;
  else if ((m = p.match(/^\/collections\/([^/]+)$/))) to = `/shop/collections/${m[1] === "shop-all" ? "all" : m[1]}/`;
  else if (p === "/cart") to = "/shop/cart/";
  return Response.redirect(`https://houseandhabit.blog${to}${url.search}`, 301);
}
