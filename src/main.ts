import "./style.css";
import { authModal, currentUser } from "./auth";
import { SITE_NAME } from "./config";
import { icon } from "./icons";
import { h, toast } from "./ui";

const $ = (id: string) => document.getElementById(id)!;
const path = location.pathname.replace(/\/+$/, "") || "/";
const slug = /^\/u\/([a-z0-9-]{3,40})$/.exec(path)?.[1];

const source = import.meta.env.VITE_SOURCE_URL as string | undefined;
if (source?.startsWith("https://")) $("credit").append(" · ", h("a", { href: source, target: "_blank", rel: "noopener" }, "source code (AGPL-3.0)"));

function showDocument(...children: Node[]) {
  document.body.className = "document";
  const root = h("main", { class: "sheet" }, ...children);
  $("viewport").replaceWith(root);
  $("dock").remove();
  $("hint").remove();
  return root;
}

const notFound = (message: string) =>
  void showDocument(h("h1", {}, message), h("p", {}, h("a", { class: "die pink", href: "/" }, icon("home"), "Ke beranda")));

async function home() {
  const [{ mountBoard }, { mountDock }, { localStore }, { DEMO_ITEMS }] = await Promise.all([import("./board"), import("./dock"), import("./store"), import("./seed")]);
  document.title = `${SITE_NAME} — kanvas ucapan ulang tahun`;
  const user = await currentUser();

  $("world").append(
    h("section", { class: "hero headline" },
      h("h1", {}, "Satu kanvas, penuh ucapan untuk dia."),
      h("p", {}, "Buat halaman ulang tahun, bagikan link-nya, lalu biarkan teman-temannya menulis surat, menggambar, dan menempel stiker."),
      h("p", { class: "muted small" }, "Ini kanvas demo. Coba saja, isinya hanya tersimpan di browsermu."),
    ),
  );
  document.body.append(
    h("nav", { class: "topbar", "aria-label": "Akun" },
      ...(user
        ? [h("a", { class: "die pink", href: "/dashboard" }, icon("user"), "Dashboard")]
        : [
            h("button", { type: "button", class: "die white", onclick: () => authModal("login") }, "Masuk"),
            h("button", { type: "button", class: "die pink", onclick: () => authModal("signup") }, "Daftar"),
          ]),
    ),
  );
  mountDock("kamu", { url: location.origin, text: "Bikin kanvas ucapan ulang tahun di sini:" });
  await mountBoard(localStore("home-demo", DEMO_ITEMS));
  if (!user && new URLSearchParams(location.search).has("login")) authModal("login");
}

async function birthday(wanted: string) {
  const { getPage } = await import("./pages");
  const page = await getPage(wanted);
  if (!page) return notFound("Halaman ini tidak ditemukan");
  const [{ mountBoard }, { mountDock }, { pageStore }, { renderHero }] = await Promise.all([import("./board"), import("./dock"), import("./store"), import("./hero")]);
  document.title = `${page.title} ${page.name}`;
  $("world").append(renderHero(page));
  mountDock(page.name, { url: `${location.origin}/u/${page.slug}`, text: `Isi kanvas ulang tahun ${page.name} yuk!` });
  await mountBoard(pageStore(page));
}

async function start() {
  if (path === "/") return home();
  if (slug) return birthday(slug);
  if (path === "/dashboard") {
    document.title = `Dashboard — ${SITE_NAME}`;
    const { mountDashboard } = await import("./dashboard");
    return mountDashboard(showDocument());
  }
  notFound("Alamat ini tidak ada");
}

start().catch((error) => {
  console.error(error);
  toast("Gagal memuat. Cek koneksi atau konfigurasi Supabase.");
});
