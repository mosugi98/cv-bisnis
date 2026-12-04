import { API } from "./config.js";

// Cadangan bila API tidak terjangkau. Harga akhir selalu ditentukan server saat pesanan dibuat.
export const FALLBACK = [
  {
    id: "quickin",
    name: "Quickin",
    tagline: "Isi e-Kinerja otomatis: hitungan menit, bukan jam.",
    image: "img/quickin.png",
    status: "active",
    plans: [
      { id: "quickin-1", months: 1, price_idr: 69000 },
      { id: "quickin-6", months: 6, price_idr: 399000 },
      { id: "quickin-12", months: 12, price_idr: 749000 },
    ],
  },
  { id: "qmas", name: "Qmas", tagline: "Segera hadir.", image: "img/qmas.png", status: "coming_soon", plans: [] },
];

export function rupiah(n) {
  return "Rp" + String(Math.round(Number(n))).replace(/\B(?=(\d{3})+(?!\d))/g, ".");
}

function el(doc, tag, text, cls) {
  const n = doc.createElement(tag);
  if (text !== undefined && text !== null) n.textContent = String(text);
  if (cls) n.className = cls;
  return n;
}

export async function loadProducts(fetchImpl, api) {
  try {
    const res = await fetchImpl(`${api}/api/products`);
    if (!res.ok) return FALLBACK;
    const data = await res.json();
    return Array.isArray(data.products) && data.products.length ? data.products : FALLBACK;
  } catch {
    return FALLBACK;
  }
}

export function renderProducts(doc, container, products, onBuy) {
  container.textContent = "";
  for (const p of products) {
    const card = el(doc, "article", null, "card");
    card.setAttribute("data-product", p.id);
    const img = el(doc, "img", null, "card-img");
    img.setAttribute("src", p.image);
    img.setAttribute("alt", `Tampilan ${p.name}`);
    img.setAttribute("loading", "lazy");
    card.appendChild(img);
    const body = el(doc, "div", null, "card-body");
    body.appendChild(el(doc, "h3", p.name));
    body.appendChild(el(doc, "p", p.tagline, "muted"));
    if (p.status === "active" && p.plans && p.plans.length) {
      const min = Math.min(...p.plans.map((pl) => pl.price_idr));
      body.appendChild(el(doc, "p", `Mulai ${rupiah(min)}`, "price"));
      const btn = el(doc, "button", "Beli", "btn primary");
      btn.setAttribute("type", "button");
      btn.addEventListener("click", () => onBuy(p));
      body.appendChild(btn);
    } else {
      body.appendChild(el(doc, "span", "Segera hadir", "badge"));
    }
    card.appendChild(body);
    container.appendChild(card);
  }
}

const planLabel = (pl) => `${pl.months} bulan, ${rupiah(pl.price_idr)}`;

// Hemat dibanding membeli paket 1 bulan berulang kali. 0 bila tidak ada paket 1 bulan atau tidak lebih murah.
function savingPercent(plans, pl) {
  const one = plans.find((p) => p.months === 1);
  if (!one || pl.months <= 1) return 0;
  const full = one.price_idr * pl.months;
  return full > pl.price_idr ? Math.round((1 - pl.price_idr / full) * 100) : 0;
}

export function renderBuyForm(doc, box, product, { api, fetchImpl, go }) {
  box.textContent = "";
  box.appendChild(el(doc, "h3", `Beli ${product.name}`));
  const form = el(doc, "form", null, "buy");
  form.setAttribute("novalidate", "");

  const radios = [];
  const plans = el(doc, "div", null, "plans");
  for (const pl of product.plans) {
    const label = el(doc, "label", null, "plan");
    const r = el(doc, "input");
    r.setAttribute("type", "radio");
    r.setAttribute("name", "plan");
    r.value = pl.id;
    r.checked = false;
    radios.push(r);
    label.appendChild(r);
    label.appendChild(el(doc, "span", planLabel(pl)));
    const pct = savingPercent(product.plans, pl);
    if (pct > 0) label.appendChild(el(doc, "span", `Hemat ${pct}%`, "save"));
    plans.appendChild(label);
  }
  form.appendChild(plans);

  const field = (labelText, name, type, extra) => {
    const wrap = el(doc, "label", null, "field");
    wrap.appendChild(el(doc, "span", labelText));
    const input = el(doc, "input");
    input.setAttribute("name", name);
    input.setAttribute("type", type);
    input.setAttribute("autocomplete", extra);
    input.setAttribute("required", "");
    wrap.appendChild(input);
    form.appendChild(wrap);
    return input;
  };
  const name = field("Nama", "name", "text", "name");
  const email = field("Email (untuk bukti pembelian dan lisensi)", "email", "email", "email");

  const msg = el(doc, "p", null, "msg");
  msg.setAttribute("role", "alert");
  const submit = el(doc, "button", "Lanjut ke pembayaran", "btn primary");
  submit.setAttribute("type", "submit");
  form.appendChild(msg);
  form.appendChild(submit);
  box.appendChild(form);

  form.addEventListener("submit", async (ev) => {
    ev.preventDefault();
    msg.textContent = "";
    const chosen = radios.find((r) => r.checked);
    if (!chosen) {
      msg.textContent = "Pilih paket terlebih dahulu.";
      return;
    }
    submit.disabled = true;
    try {
      // Hanya planId, nama, dan email. Harga tidak pernah dikirim dari browser.
      const res = await fetchImpl(`${api}/api/orders`, {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ planId: chosen.value, name: name.value, email: email.value }),
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) {
        msg.textContent = data.error || "Pesanan gagal dibuat. Coba lagi.";
      } else if (typeof data.payUrl === "string" && data.payUrl.startsWith("https://")) {
        go(data.payUrl);
        return;
      } else {
        msg.textContent = "Tautan pembayaran tidak diterima. Coba lagi atau hubungi saya.";
      }
    } catch {
      msg.textContent = "Tidak bisa terhubung ke server. Periksa koneksi lalu coba lagi.";
    }
    submit.disabled = false;
  });
  return form;
}

async function init() {
  const list = document.getElementById("produk-list");
  const panel = document.getElementById("beli");
  if (!list || !panel) return;
  const products = await loadProducts(fetch.bind(window), API);
  renderProducts(document, list, products, (p) => {
    renderBuyForm(document, panel, p, { api: API, fetchImpl: fetch.bind(window), go: (u) => location.assign(u) });
    panel.hidden = false;
    panel.scrollIntoView({ behavior: "smooth", block: "start" });
  });
}

if (typeof document !== "undefined") init();
