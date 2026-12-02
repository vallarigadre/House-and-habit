// House & Habit Home: the shop, built as static pages under /shop/.
// Product data lives in shop/catalog.json (exported from Shopify on 3 Dec 2026).
// Settings (PayPal, the multi-buy offer, shipping note) live in shop/config.json.
// Checkout is PayPal. Each paid order is placed in Printify by hand.

const fs = require("fs");
const path = require("path");

module.exports = function buildShop({ ROOT, write, layout, esc, SITE_URL }) {
  const catalog = JSON.parse(fs.readFileSync(path.join(ROOT, "shop/catalog.json"), "utf8"));
  const config = JSON.parse(fs.readFileSync(path.join(ROOT, "shop/config.json"), "utf8"));
  const JS_VERSION = require("crypto").createHash("md5").update(fs.readFileSync(path.join(ROOT, "static/shop.js"))).digest("hex").slice(0, 10);
  const products = catalog.products;
  const byHandle = Object.fromEntries(products.map((p) => [p.handle, p]));
  // Gift sets lead every list they are in; otherwise the catalog order is kept.
  const rank = (p) => (p.tags.includes("Gift Sets") ? 0 : 1);
  const collections = catalog.collections.map((c) => ({ ...c, items: products.filter((p) => p.collections.includes(c.handle)).sort((a, b) => rank(a) - rank(b)) })).filter((c) => c.items.length);
  const stories = config.stories.map((h) => collections.find((c) => c.handle === h)).filter(Boolean);
  const types = config.types.map((h) => collections.find((c) => c.handle === h)).filter(Boolean);

  const money = (n) => "$" + (Math.round(n * 100) / 100).toFixed(2).replace(/\.00$/, "");
  const shortTitle = (t) => t.split(" | ")[0].replace(/, 11oz$/, "");
  // Photos live in static/shop-img. Until a photo is there, the page falls back to its old Shopify copy.
  const thumb = (src) => src.replace(/\.jpg$/, "-600.jpg");
  // shop/images.json lists the photos uploaded to the site's database (served by functions/shop-img).
  const hosted = new Set(fs.existsSync(path.join(ROOT, "shop/images.json")) ? JSON.parse(fs.readFileSync(path.join(ROOT, "shop/images.json"), "utf8")) : []);
  const hasLocal = (src) => hosted.has(src.replace(/^\/shop-img\//, "").replace(/\.jpg$/, "").replace(/-600$/, "")) || fs.existsSync(path.join(ROOT, "static", src));
  const hasThumb = (src) => hasLocal(thumb(src));
  const full = (im) => (hasLocal(im.src) ? im.src : im.cdn ? im.cdn + (im.cdn.includes("?") ? "&" : "?") + "width=1400" : im.src);
  const small = (im) => (hasThumb(im.src) ? thumb(im.src) : hasLocal(im.src) ? im.src : im.cdn ? im.cdn + (im.cdn.includes("?") ? "&" : "?") + "width=600" : im.src);
  const img = (p, i = 0) => (p.images[i] ? small(p.images[i]) : "");

  const card = (p) => `<a class="sh-card" href="/shop/products/${esc(p.handle)}/">
    <span class="sh-card__media"><img src="${esc(img(p))}" alt="${esc(p.images[0] ? p.images[0].alt : p.title)}" loading="lazy" width="600" height="600">${p.images[1] ? `<img class="sh-card__alt" src="${esc(img(p, 1))}" alt="" loading="lazy" width="600" height="600">` : ""}</span>
    <span class="sh-card__title">${esc(shortTitle(p.title))}</span>
    <span class="sh-card__price">${p.variants.length > 1 && new Set(p.variants.map((v) => v.price)).size > 1 ? "From " : ""}${money(p.price)}</span>
  </a>`;
  const grid = (list) => `<div class="sh-grid">${list.map(card).join("")}</div>`;

  const subnav = (current = "") => `<nav class="sh-nav wrap" aria-label="Shop">
    <a href="/shop/"${current === "home" ? ' aria-current="page"' : ""}>Shop home</a>
    ${config.navCollections.map((h) => collections.find((c) => c.handle === h)).filter(Boolean).map((c) => `<a href="/shop/collections/${esc(c.handle)}/"${current === c.handle ? ' aria-current="page"' : ""}>${esc(c.title)}</a>`).join("")}
    <a href="/shop/collections/all/"${current === "all" ? ' aria-current="page"' : ""}>All</a>
    <a class="sh-nav__cart" href="/shop/cart/"${current === "cart" ? ' aria-current="page"' : ""}>Cart <span data-cart-count>0</span></a>
  </nav>
  <p class="sh-strip">${esc(config.strip)}</p>`;

  const page = (opts, current, inner) => layout({ ...opts, body: `<div class="sh">${subnav(current)}${inner}</div>
<script>window.HH_SHOP=${JSON.stringify({ offer: config.offer, shipping: config.shipping })};</script>
<script defer src="/shop.js?v=${JS_VERSION}"></script>` });

  // ---------- shop home ----------
  const gifts = collections.find((c) => c.handle === config.featured);
  const storyCards = stories.map((c) => `<a class="sh-story" href="/shop/collections/${esc(c.handle)}/">
      <img src="${esc(img(c.items[0]))}" alt="" loading="lazy" width="600" height="600">
      <span class="sh-story__name">${esc(c.title)}</span>
      <span class="sh-story__count">${c.items.length} pieces</span>
    </a>`).join("");
  write("shop/index.html", page({
    title: "Shop House & Habit Home",
    description: "Our own Christmas gifts, table linens, tea towels, mugs, pillows and throws in hand-painted designs. Made to order in the USA with free US shipping.",
    path: "/shop/",
  }, "home", `<section class="wrap sh-head">
    <p class="sh-kicker">House &amp; Habit Home</p>
    <h1>Cozy gifts and table linens, made to order</h1>
    <p class="sh-dek">${esc(config.intro)}</p>
  </section>
  ${gifts ? `<section class="wrap sh-section" aria-labelledby="sh-gifts"><div class="sh-section__head"><h2 id="sh-gifts">${esc(gifts.title)}</h2><a href="/shop/collections/${esc(gifts.handle)}/">See all ${gifts.items.length}</a></div>${grid(gifts.items.slice(0, 8))}</section>` : ""}
  <section class="wrap sh-section" aria-labelledby="sh-stories"><div class="sh-section__head"><h2 id="sh-stories">Shop by story</h2></div><div class="sh-stories">${storyCards}</div></section>
  <section class="wrap sh-section" aria-labelledby="sh-types"><div class="sh-section__head"><h2 id="sh-types">Shop by piece</h2></div><p class="sh-chips">${types.map((c) => `<a href="/shop/collections/${esc(c.handle)}/">${esc(c.title)}</a>`).join("")}</p></section>
  ${promise()}`));

  // ---------- collections ----------
  const collectionPage = (c) => write(`shop/collections/${c.handle}/index.html`, page({
    title: c.title, description: c.description || `${c.title} from House & Habit Home. Free US shipping.`, path: `/shop/collections/${c.handle}/`,
  }, c.handle, `<section class="wrap sh-head"><p class="sh-kicker">House &amp; Habit Home</p><h1>${esc(c.title)}</h1>${c.description ? `<p class="sh-dek">${esc(c.description)}</p>` : ""}</section>
  <section class="wrap sh-section">${grid(c.items)}</section>${promise()}`));
  collections.forEach(collectionPage);
  collectionPage({ handle: "all", title: "Everything in the shop", description: "Every House & Habit Home piece, made to order in the USA with free US shipping.", items: products });

  // ---------- products ----------
  products.forEach((p) => {
    const story = stories.find((c) => p.collections.includes(c.handle));
    const related = (story ? story.items : products).filter((x) => x.handle !== p.handle).slice(0, 4);
    const v0 = p.variants[0];
    const jsonld = {
      "@context": "https://schema.org", "@type": "Product", name: shortTitle(p.title), image: p.images.map((i) => (hasLocal(i.src) ? SITE_URL + i.src : full(i))),
      description: (p.seoDescription || p.description.replace(/<[^>]+>/g, " ").replace(/\s+/g, " ").trim()).slice(0, 300),
      brand: { "@type": "Brand", name: "House & Habit Home" },
      offers: p.variants.map((v) => ({ "@type": "Offer", price: v.price.toFixed(2), priceCurrency: "USD", availability: "https://schema.org/InStock", url: `${SITE_URL}/shop/products/${p.handle}/` })),
    };
    const gallery = `<div class="sh-gallery">
      <div class="sh-gallery__main"><img src="${esc(p.images[0] ? full(p.images[0]) : "")}" alt="${esc(p.images[0] ? p.images[0].alt : p.title)}" width="1000" height="1000" fetchpriority="high" data-main></div>
      ${p.images.length > 1 ? `<div class="sh-gallery__thumbs">${p.images.map((im, i) => `<button type="button" data-src="${esc(full(im))}" data-alt="${esc(im.alt)}"${i === 0 ? ' aria-current="true"' : ""} aria-label="Show photo ${i + 1}"><img src="${esc(small(im))}" alt="" loading="lazy" width="120" height="120"></button>`).join("")}</div>` : ""}
    </div>`;
    const variantPick = p.variants.length > 1 ? `<label class="sh-field"><span>${esc(p.options.map((o) => o.name).join(" and ") || "Option")}</span>
      <select name="variant">${p.variants.map((v) => `<option value="${esc(v.id)}" data-price="${v.price}">${esc(v.title.split(" / ").filter((t, i) => p.options.some((o) => o.values.includes(t))).join(", ") || v.title)}</option>`).join("")}</select></label>` : `<input type="hidden" name="variant" value="${esc(v0.id)}">`;
    const personal = p.personalize ? `<label class="sh-field"><span>Name to print <small>(please check the spelling)</small></span>
      <input name="personalization" maxlength="24" required autocomplete="off" placeholder="For example: Emma"></label>` : "";
    const buy = `<form class="sh-buy" data-add
      data-handle="${esc(p.handle)}" data-title="${esc(shortTitle(p.title))}" data-image="${esc(img(p))}"
      data-collections="${esc(p.collections.join(","))}"
      data-variants="${esc(JSON.stringify(p.variants.map((v) => ({ id: v.id, price: v.price, title: v.title }))))}">
      ${variantPick}${personal}
      <div class="sh-buy__row"><label class="sh-qty"><span class="sr">Quantity</span><input type="number" name="qty" value="1" min="1" max="20" inputmode="numeric"></label>
      <button class="button sh-buy__btn" type="submit">Add to cart</button></div>
      <p class="sh-buy__done" role="status" hidden>Added. <a href="/shop/cart/">View cart and check out</a></p>
    </form>`;
    write(`shop/products/${p.handle}/index.html`, page({
      title: p.seoTitle || shortTitle(p.title), description: p.seoDescription || `${shortTitle(p.title)} from House & Habit Home. Made to order in the USA with free US shipping.`,
      path: `/shop/products/${p.handle}/`, image: p.images[0] ? full(p.images[0]) : "", imageAlt: p.images[0] ? p.images[0].alt : "", type: "product",
    }, "", `<article class="wrap sh-product">
    ${gallery}
    <div class="sh-info">
      ${story ? `<a class="sh-kicker" href="/shop/collections/${esc(story.handle)}/">${esc(story.title)}</a>` : `<p class="sh-kicker">House &amp; Habit Home</p>`}
      <h1>${esc(shortTitle(p.title))}</h1>
      <p class="sh-price" data-price>${money(v0.price)}</p>
      ${buy}
      <ul class="sh-promise-list">${config.promises.map((x) => `<li>${esc(x)}</li>`).join("")}</ul>
      <div class="sh-desc prose-lite">${p.description}</div>
    </div>
  </article>
  ${related.length ? `<section class="wrap sh-section" aria-labelledby="sh-rel"><div class="sh-section__head"><h2 id="sh-rel">${story ? `More from ${esc(story.title)}` : "You may also like"}</h2></div>${grid(related)}</section>` : ""}
  <script type="application/ld+json">${JSON.stringify(jsonld).replace(/</g, "\\u003c")}</script>`));
  });

  // ---------- cart and thank you ----------
  write("shop/cart/index.html", page({ title: "Your cart", path: "/shop/cart/", noindex: true }, "cart", `<section class="wrap sh-head"><h1>Your cart</h1></section>
  <section class="wrap sh-cart" data-cart>
    <div class="sh-cart__lines" data-lines><p class="sh-empty">Your cart is empty. <a href="/shop/">Browse the shop</a>.</p></div>
    <aside class="sh-cart__sum" data-summary hidden>
      <dl>
        <div><dt>Subtotal</dt><dd data-subtotal></dd></div>
        <div data-discount-row hidden><dt data-discount-label></dt><dd data-discount></dd></div>
        <div><dt>Shipping</dt><dd>Free in the US</dd></div>
        <div class="sh-cart__total"><dt>Total</dt><dd data-total></dd></div>
      </dl>
      <p class="sh-cart__hint" data-offer-hint hidden></p>
      <div data-paypal></div>
      <p class="sh-cart__fine">${esc(config.shipping)}</p>
      <p class="sh-cart__err" data-err role="alert" hidden></p>
    </aside>
  </section>`));
  write("shop/thank-you/index.html", page({ title: "Thank you for your order", path: "/shop/thank-you/", noindex: true }, "", `<section class="wrap narrow empty sh-thanks">
    <h1>Thank you, your order is in</h1>
    <p data-order-line>PayPal has emailed you a receipt.</p>
    <p>Every piece is printed just for you. It goes to print within 1 to 2 working days, and we email your tracking number as soon as it ships. Most orders arrive in 5 to 10 days.</p>
    <p>Questions? <a href="/contact/">Write to us</a> any time.</p>
    <p><a class="button button--ghost" href="/shop/">Back to the shop</a></p>
  </section>`));

  function promise() {
    return `<section class="wrap sh-promise"><ul>${config.promises.map((x) => `<li>${esc(x)}</li>`).join("")}</ul></section>`;
  }

  return { urls: ["/shop/", "/shop/collections/all/", ...collections.map((c) => `/shop/collections/${c.handle}/`), ...products.map((p) => `/shop/products/${p.handle}/`)], byHandle };
};
