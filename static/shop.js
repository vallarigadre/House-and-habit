// House & Habit Home: cart, product page and PayPal checkout.
// The cart lives in this browser only (localStorage). Prices are checked again
// by hand before each order is placed in Printify.
(function () {
  var CFG = window.HH_SHOP || {};
  var KEY = "hh_cart_v1";
  var money = function (n) { var s = (Math.round(n * 100) / 100).toFixed(2); return "$" + s.replace(/\.00$/, ""); };
  var esc = function (s) { return String(s == null ? "" : s).replace(/[&<>"']/g, function (c) { return { "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]; }); };

  function load() { try { return JSON.parse(localStorage.getItem(KEY)) || []; } catch (e) { return []; } }
  function save(c) { try { localStorage.setItem(KEY, JSON.stringify(c)); } catch (e) {} count(); }
  function count() {
    var n = load().reduce(function (s, l) { return s + l.qty; }, 0);
    document.querySelectorAll("[data-cart-count]").forEach(function (el) { el.textContent = n; });
  }

  // Offer: e.g. any 2 tea towels, save $4 (once per order).
  function totals(cart) {
    var sub = cart.reduce(function (s, l) { return s + l.price * l.qty; }, 0);
    var o = CFG.offer, disc = 0, need = 0;
    if (o && o.amount) {
      var n = cart.filter(function (l) { return !o.collection || (l.collections || []).indexOf(o.collection) > -1; })
        .reduce(function (s, l) { return s + l.qty; }, 0);
      if (n >= o.minQty) disc = o.amount; else if (n > 0) need = o.minQty - n;
    }
    return { sub: sub, disc: disc, total: Math.max(0, sub - disc), need: need };
  }

  // ---------- product page ----------
  var form = document.querySelector("[data-add]");
  if (form) {
    var variants = JSON.parse(form.dataset.variants);
    var sel = form.querySelector("select[name=variant]");
    var priceEl = document.querySelector("[data-price]");
    if (sel) sel.addEventListener("change", function () {
      var v = variants.filter(function (x) { return x.id === sel.value; })[0];
      if (v && priceEl) priceEl.textContent = money(v.price);
    });
    form.addEventListener("submit", function (e) {
      e.preventDefault();
      var vid = form.querySelector("[name=variant]").value;
      var v = variants.filter(function (x) { return x.id === vid; })[0];
      var pers = form.querySelector("[name=personalization]");
      var name = pers ? pers.value.trim() : "";
      if (pers && !name) { pers.focus(); return; }
      var qty = Math.max(1, Math.min(20, parseInt(form.querySelector("[name=qty]").value, 10) || 1));
      var cart = load();
      var same = cart.filter(function (l) { return l.variant === vid && (l.personalization || "") === name; })[0];
      if (same) same.qty += qty;
      else cart.push({ handle: form.dataset.handle, title: form.dataset.title, image: form.dataset.image, variant: vid,
        variantTitle: variants.length > 1 ? v.title : "", price: v.price, qty: qty, personalization: name,
        collections: (form.dataset.collections || "").split(",") });
      save(cart);
      var done = form.querySelector(".sh-buy__done"); if (done) done.hidden = false;
    });
    // gallery
    var main = document.querySelector("[data-main]");
    document.querySelectorAll(".sh-gallery__thumbs button").forEach(function (b) {
      b.addEventListener("click", function () {
        main.src = b.dataset.src; main.alt = b.dataset.alt;
        document.querySelectorAll(".sh-gallery__thumbs button").forEach(function (x) { x.removeAttribute("aria-current"); });
        b.setAttribute("aria-current", "true");
      });
    });
  }

  // ---------- cart page ----------
  var cartEl = document.querySelector("[data-cart]");
  if (cartEl) render();

  function render() {
    var cart = load();
    var lines = cartEl.querySelector("[data-lines]");
    var sum = cartEl.querySelector("[data-summary]");
    if (!cart.length) {
      lines.innerHTML = '<p class="sh-empty">Your cart is empty. <a href="/shop/">Browse the shop</a>.</p>';
      sum.hidden = true; return;
    }
    lines.innerHTML = cart.map(function (l, i) {
      return '<div class="sh-line"><a href="/shop/products/' + esc(l.handle) + '/"><img src="' + esc(l.image) + '" alt="" width="96" height="96"></a>' +
        '<div class="sh-line__info"><a href="/shop/products/' + esc(l.handle) + '/">' + esc(l.title) + "</a>" +
        (l.variantTitle ? '<span class="sh-line__meta">' + esc(l.variantTitle) + "</span>" : "") +
        (l.personalization ? '<span class="sh-line__meta">Name: ' + esc(l.personalization) + "</span>" : "") +
        '<span class="sh-line__meta">' + money(l.price) + " each</span>" +
        '<div class="sh-line__qty"><button type="button" data-dec="' + i + '" aria-label="One less">&minus;</button><span>' + l.qty +
        '</span><button type="button" data-inc="' + i + '" aria-label="One more">+</button><button type="button" class="sh-line__rm" data-rm="' + i + '">Remove</button></div></div>' +
        '<span class="sh-line__total">' + money(l.price * l.qty) + "</span></div>";
    }).join("");
    var t = totals(cart);
    sum.hidden = false;
    sum.querySelector("[data-subtotal]").textContent = money(t.sub);
    var dr = sum.querySelector("[data-discount-row]");
    dr.hidden = !t.disc;
    if (t.disc) { sum.querySelector("[data-discount-label]").textContent = CFG.offer.label; sum.querySelector("[data-discount]").textContent = "-" + money(t.disc); }
    sum.querySelector("[data-total]").textContent = money(t.total);
    var hint = sum.querySelector("[data-offer-hint]");
    hint.hidden = !t.need;
    if (t.need) hint.textContent = "Add " + t.need + " more to get: " + CFG.offer.label + ".";
    paypal();
  }

  cartEl && cartEl.addEventListener("click", function (e) {
    var b = e.target.closest("button"); if (!b) return;
    var cart = load();
    if (b.dataset.inc) cart[+b.dataset.inc].qty = Math.min(20, cart[+b.dataset.inc].qty + 1);
    if (b.dataset.dec) { var l = cart[+b.dataset.dec]; l.qty -= 1; if (l.qty < 1) cart.splice(+b.dataset.dec, 1); }
    if (b.dataset.rm) cart.splice(+b.dataset.rm, 1);
    save(cart); render();
  });

  // ---------- PayPal (orders are created and captured on the server, see functions/api/paypal) ----------
  var ppCfg = null, sdkLoading = false;
  function showErr(msg) { var el = cartEl.querySelector("[data-err]"); el.textContent = msg || ""; el.hidden = !msg; }
  function post(url, body) {
    return fetch(url, { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(body) })
      .then(function (r) { return r.json(); });
  }

  function paypal() {
    var box = cartEl.querySelector("[data-paypal]");
    if (window.paypal && box.childElementCount) return;
    if (sdkLoading) return;
    sdkLoading = true;
    fetch("/api/paypal/config").then(function (r) { return r.json(); }).then(function (cfg) {
      ppCfg = cfg;
      if (!cfg.clientId) { box.innerHTML = '<p class="sh-cart__fine"><strong>Checkout opens soon.</strong> Your cart is saved in this browser.</p>'; return; }
      var s = document.createElement("script");
      s.src = "https://www.paypal.com/sdk/js?client-id=" + encodeURIComponent(cfg.clientId) + "&currency=USD&intent=capture";
      s.onload = function () { buttons(box); };
      s.onerror = function () { showErr("PayPal did not load. Please refresh the page, or turn off an ad blocker for this site."); };
      document.head.appendChild(s);
    })["catch"](function () { box.innerHTML = '<p class="sh-cart__fine">Checkout could not load. Please refresh the page.</p>'; });
  }

  function buttons(box) {
    box.innerHTML = "";
    window.paypal.Buttons({
      style: { layout: "vertical", color: "gold", shape: "pill", label: "checkout" },
      createOrder: function () {
        showErr("");
        var lines = load().map(function (l) { return { variant: l.variant, qty: l.qty, personalization: l.personalization || "" }; });
        return post("/api/paypal/order", { lines: lines }).then(function (j) { if (!j.id) throw new Error(j.error || "order"); return j.id; });
      },
      onShippingAddressChange: function (data, actions) {
        if (data.shippingAddress && data.shippingAddress.countryCode && data.shippingAddress.countryCode !== "US") {
          return actions.reject(data.errors ? data.errors.COUNTRY_ERROR : undefined);
        }
      },
      onApprove: function (d) {
        return post("/api/paypal/capture", { orderID: d.orderID }).then(function (j) {
          if (j.status === "COMPLETED") {
            var t = totals(load());
            try { sessionStorage.setItem("hh_last_order", JSON.stringify({ id: d.orderID, total: t.total })); } catch (e) {}
            save([]);
            location.href = "/shop/thank-you/";
          } else showErr("The payment did not go through, so you have not been charged. Please try again, or write to us.");
        });
      },
      onError: function (err) { showErr((err && err.message && err.message !== "order") ? err.message : "PayPal could not complete the payment. Please try again."); }
    }).render(box);
  }

  // thank-you page
  var ol = document.querySelector("[data-order-line]");
  if (ol) { try { var o = JSON.parse(sessionStorage.getItem("hh_last_order")); if (o && o.id) ol.textContent = "Order " + o.id + " for " + money(o.total) + " is paid. PayPal has emailed you a receipt."; } catch (e) {} }

  count();
})();
