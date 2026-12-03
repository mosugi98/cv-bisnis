import { API, SHA256, WHATSAPP } from "./config.js";

const POLL_MS = 3000;
const MAX_POLLS = 200; // sekitar 10 menit

function el(doc, tag, text, cls) {
  const n = doc.createElement(tag);
  if (text !== undefined && text !== null) n.textContent = String(text);
  if (cls) n.className = cls;
  return n;
}

function show(doc, root, title, ...lines) {
  root.textContent = "";
  root.appendChild(el(doc, "h2", title));
  for (const l of lines) root.appendChild(typeof l === "string" ? el(doc, "p", l) : l);
}

function helpLine(doc) {
  const p = el(doc, "p", "Butuh bantuan? ");
  const a = el(doc, "a", "Hubungi saya lewat WhatsApp");
  a.href = WHATSAPP;
  p.appendChild(a);
  p.appendChild(el(doc, "span", "."));
  return p;
}

function renderPaid(doc, root, order, sha256) {
  root.textContent = "";
  root.appendChild(el(doc, "h2", "Pembayaran berhasil"));
  root.appendChild(el(doc, "p", `Terima kasih. Pesanan ${order.product.name} Anda sudah lunas.`));

  root.appendChild(el(doc, "h3", "Kode pesanan Anda"));
  root.appendChild(el(doc, "p", order.code, "code"));
  root.appendChild(el(doc, "p", "Simpan kode ini. Kode dipakai untuk mengaktifkan lisensi di dalam aplikasi, dan untuk meminta bantuan.", "muted"));

  if (order.downloadUrl && order.downloadUrl.startsWith("https://")) {
    const a = el(doc, "a", `Unduh ${order.product.name}`, "btn primary");
    a.href = order.downloadUrl;
    root.appendChild(a);
    root.appendChild(el(doc, "p", "Tautan unduhan berlaku 15 menit. Muat ulang halaman ini bila sudah kedaluwarsa.", "muted"));
    if (sha256) {
      root.appendChild(el(doc, "p", "SHA256 berkas (untuk memastikan unduhan utuh):", "muted"));
      root.appendChild(el(doc, "p", sha256, "code small"));
    }
  }

  root.appendChild(el(doc, "h3", "Cara mengaktifkan"));
  const steps = el(doc, "ol");
  [
    "Ekstrak berkas zip, lalu jalankan Quickin.",
    "Buka menu Lisensi di aplikasi.",
    "Tempel kode pesanan di atas, lalu tekan Aktifkan. Aplikasi mengirim ID komputer Anda secara otomatis dan menerima kunci lisensi.",
    "Satu lisensi berlaku untuk satu komputer. Pindah komputer dapat dilakukan lewat kode pesanan yang sama.",
    "Ini perpanjangan? Aktifkan kodenya setelah lisensi lama berakhir, karena masa berlaku dihitung sejak hari aktivasi.",
  ].forEach((t) => steps.appendChild(el(doc, "li", t)));
  root.appendChild(steps);
  root.appendChild(helpLine(doc));
}

export async function initThanks(doc, root, search, opts = {}) {
  const api = opts.api ?? API;
  const fetchImpl = opts.fetchImpl;
  const setTimer = opts.setTimer;
  const sha256 = opts.sha256;
  const token = new URLSearchParams(search).get("t");

  if (!token) {
    show(doc, root, "Tautan ini belum lengkap", "Halaman ini dibuka tanpa kode pesanan. Buka lagi tautan dari halaman pembayaran, atau periksa email Anda.", helpLine(doc));
    return;
  }

  let polls = 0;
  const check = async () => {
    polls += 1;
    const again = (text) => {
      if (polls >= MAX_POLLS) {
        show(doc, root, "Pembayaran belum terkonfirmasi", "Kami belum menerima konfirmasi pembayaran. Muat ulang halaman ini nanti, atau hubungi saya bila Anda sudah membayar.", helpLine(doc));
        return;
      }
      show(doc, root, text, "Halaman ini memeriksa otomatis. Anda tidak perlu memuat ulang.");
      setTimer(check, POLL_MS);
    };
    let res;
    let data;
    try {
      res = await fetchImpl(`${api}/api/orders/${encodeURIComponent(token)}`);
      data = await res.json().catch(() => ({}));
    } catch {
      again("Koneksi terputus, mencoba lagi");
      return;
    }
    if (res.status === 404) {
      show(doc, root, "Pesanan tidak ditemukan", "Tautan ini tidak cocok dengan pesanan mana pun. Periksa kembali tautan Anda.", helpLine(doc));
    } else if (!res.ok) {
      again("Server sedang sibuk, mencoba lagi");
    } else if (data.status === "paid" && data.code) {
      renderPaid(doc, root, data, sha256 ?? SHA256[data.product && data.product.id]);
    } else if (data.status === "refunded") {
      show(doc, root, "Dana pesanan ini sudah dikembalikan", "Kode pesanan ini tidak lagi dapat dipakai.", helpLine(doc));
    } else {
      again("Menunggu pembayaran");
    }
  };
  await check();
}

if (typeof document !== "undefined") {
  const root = document.getElementById("hasil");
  if (root) initThanks(document, root, location.search, { fetchImpl: fetch.bind(window), setTimer: (f, ms) => setTimeout(f, ms) });
}
