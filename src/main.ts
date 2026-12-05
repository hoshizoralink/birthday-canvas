import { authModal, currentUser } from "./auth";
import { HOME_PHOTO, SITE_NAME } from "./config";
import { icon } from "./icons";
import { hideLoader, imagesReady, watchNavigation } from "./loader";
import { h, modal, toast } from "./ui";

const $ = (id: string) => document.getElementById(id)!;
const path = location.pathname.replace(/\/+$/, "") || "/";
const slug = /^\/u\/([a-z0-9-]{3,40})$/.exec(path)?.[1];

const source = import.meta.env.VITE_SOURCE_URL as string | undefined;
if (source?.startsWith("https://"))
  $("credit").append(
    " · ",
    h(
      "a",
      { href: source, target: "_blank", rel: "noopener" },
      "source code (AGPL-3.0)",
    ),
  );

/** Di halaman kanvas footer disembunyikan dan diganti tombol info. */
function creditButton() {
  const button = h(
    "button",
    {
      type: "button",
      class: "die white info-button",
      "aria-label": "Kredit dan lisensi",
    },
    icon("info"),
  );
  button.addEventListener("click", () => {
    const { body } = modal("Kredit dan lisensi", "share-modal");
    const text = h("p", { class: "credit-text" });
    text.append(
      ...[...$("credit").childNodes].map((node) => node.cloneNode(true)),
    );
    body.append(h("h2", {}, "Kredit & lisensi"), text);
  });
  document.body.append(button);
}

function showDocument(...children: Node[]) {
  document.body.className = "document";
  const root = h("main", { class: "sheet" }, ...children);
  $("viewport").replaceWith(root);
  $("dock").remove();
  $("hint").remove();
  return root;
}

const notFound = (message: string) =>
  void showDocument(
    h("h1", {}, message),
    h(
      "p",
      {},
      h("a", { class: "die pink", href: "/" }, icon("home"), "Ke beranda"),
    ),
  );

async function home() {
  const [{ mountBoard }, { mountDock }, { localStore }, { DEMO_ITEMS }] =
    await Promise.all([
      import("./board"),
      import("./dock"),
      import("./store"),
      import("./seed"),
    ]);
  document.title = `${SITE_NAME} — kanvas ucapan ulang tahun`;
  const user = await currentUser();

  $("world").append(
    h(
      "section",
      { class: "hero headline" },
      h("p", { class: "brand" }, SITE_NAME),
      h("h1", {}, "Satu halaman, seribu ungkapan untuk dirinya."),
      h(
        "figure",
        { class: "frame frame-polaroid" },
        h("span", { class: "tape" }),
        h(
          "div",
          { class: "photo" },
          h("img", {
            src: `${import.meta.env.BASE_URL}${HOME_PHOTO}`,
            alt: "Contoh foto di kanvas ucapan",
            draggable: "false",
          }),
        ),
        h("figcaption", {}, "hari spesialmu ♡"),
      ),
      h(
        "p",
        {},
        "Buat halaman ulang tahunnya, sebarkan halamannya, lalu biarkan teman-temannya menulis surat, menggambar, dan menempelkan stiker.",
      ),
      h(
        "p",
        { class: "muted small" },
        "Ini kanvas demo. Coba saja, isinya hanya tersimpan di browsermu.",
        " · ",
        h("a", { class: "legal", href: "/privacy.html" }, "Kebijakan privasi"),
      ),
    ),
  );
  document.body.append(
    h(
      "nav",
      { class: "topbar", "aria-label": "Akun" },
      ...(user
        ? [
            h(
              "a",
              { class: "die pink", href: "/dashboard", "aria-label": "Dashboard" },
              icon("user"),
              h("span", { class: "label" }, "Dashboard"),
            ),
          ]
        : [
            h(
              "button",
              {
                type: "button",
                class: "die white",
                onclick: () => authModal("login"),
              },
              "Masuk",
            ),
            h(
              "button",
              {
                type: "button",
                class: "die pink",
                onclick: () => authModal("signup"),
              },
              "Daftar",
            ),
          ]),
    ),
  );
  creditButton();
  mountDock("kamu", {
    url: location.origin,
    text: "Bikin kanvas ucapan ulang tahun di sini:",
  });
  await mountBoard(localStore("home-demo", DEMO_ITEMS));
  await imagesReady($("world"));
  if (!user && new URLSearchParams(location.search).has("login"))
    authModal("login");
}

async function birthday(wanted: string) {
  const { getPage } = await import("./pages");
  const page = await getPage(wanted);
  if (!page) return notFound("Halaman ini tidak ditemukan");
  const [
    { mountBoard, enableModeration },
    { mountDock },
    { pageStore },
    { renderHero },
    { myPages },
    { mountScreenshotButton },
    { asVisitor },
  ] = await Promise.all([
    import("./board"),
    import("./dock"),
    import("./store"),
    import("./hero"),
    import("./pages"),
    import("./screenshot"),
    import("./visitor"),
  ]);
  // tampilan pemilik; izin sebenarnya tetap diperiksa database
  const user = await currentUser();
  const isOwner = user
    ? await myPages(user.id).then(
        (all) => all.some((p) => p.id === page.id),
        () => false,
      )
    : false;
  document.title = `${page.title} ${page.name}`;
  $("world").append(renderHero(page));
  mountDock(page.name, {
    url: `${location.origin}/u/${page.slug}`,
    text: `Isi kanvas ulang tahun ${page.name} yuk!`,
  });
  creditButton();
  mountScreenshotButton(page.slug);
  if (isOwner) {
    document.body.append(
      h(
        "a",
        { class: "die white back-button", href: "/dashboard", "aria-label": "Dashboard" },
        icon("back"),
        h("span", { class: "label" }, "Dashboard"),
      ),
    );
  }
  // pemilik menyimpan posisi untuk semua orang; pengunjung hanya mengatur tampilannya sendiri
  const visitor = isOwner ? null : asVisitor(pageStore(page), page.id);
  enableModeration(visitor ? visitor.canRemove : () => true);
  await mountBoard(visitor ? visitor.store : pageStore(page));
  await imagesReady($("world"));
  if (isOwner)
    toast("Ini halamanmu. Seret kiriman ke tempat sampah untuk menghapusnya.");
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

watchNavigation();
start()
  .catch((error) => {
    console.error(error);
    toast("Gagal memuat. Cek koneksi atau konfigurasi Supabase.");
  })
  .finally(hideLoader);
