import { currentUser, signOut, type User } from "./auth";
import { online } from "./backend";
import { DEFAULTS, PHOTO_STYLES, type PageConfig, type PhotoStyle } from "./config";
import { renderHero } from "./hero";
import { icon, styleIcon } from "./icons";
import { hideLoader, showLoader } from "./loader";
import { editPhoto } from "./photo-editor";
import { deletePage, MAX_PAGES, myPages, savePage, slugify, SLUG_RE, type Page } from "./pages";
import { shareModal } from "./share";
import { loadPhoto } from "./stickers";
import { choices, h, modal, toast, trimCanvas } from "./ui";

const pageUrl = (slug: string) => `${location.origin}/u/${slug}`;

export async function mountDashboard(root: HTMLElement) {
  const user = await currentUser();
  if (!user) {
    location.replace("/?login");
    return new Promise<void>(() => {}); // loader tetap tampil sampai halaman berganti
  }
  await render(root, user);
}

async function render(root: HTMLElement, user: User, editing?: Page | "new") {
  const pages = await myPages(user.id);
  const target = editing ?? (pages.length ? undefined : "new");

  root.replaceChildren(
    h("header", { class: "dash-top" },
      h("a", { class: "die white", href: "/" }, icon("home"), "Beranda"),
      h("button", { type: "button", class: "die white", onclick: () => void signOut() }, icon("out"), "Keluar"),
    ),
    h("h1", {}, `Halo, ${user.name.split(" ")[0]}!`),
    h("p", { class: "muted" }, `${pages.length} dari ${MAX_PAGES} halaman terpakai${online ? "" : " · mode demo, tersimpan di browser ini"}`),
    h("section", { class: "page-list" },
      ...pages.map((page, i) => h("article", { class: `page-card tilt-${i % 2}` },
        h("strong", {}, page.name),
        h("span", { class: "muted small" }, `/u/${page.slug}`),
        h("div", { class: "actions wrap" },
          h("a", { class: "btn dark", href: `/u/${page.slug}` }, "Buka"),
          h("button", { type: "button", class: "btn", onclick: () => shareModal(pageUrl(page.slug), `Isi kanvas ulang tahun ${page.name} yuk!`) }, "Bagikan"),
          h("button", { type: "button", class: "btn", onclick: () => void render(root, user, page) }, "Ubah"),
          h("button", { type: "button", class: "btn", onclick: () => confirmDelete(page, () => void render(root, user)) }, "Hapus"),
        ),
      )),
      pages.length < MAX_PAGES && target !== "new"
        ? h("button", { type: "button", class: "page-card add", onclick: () => void render(root, user, "new") }, icon("plus"), "Halaman baru")
        : null,
    ),
    target ? editor(root, user, target === "new" ? undefined : target) : "",
  );
}

function confirmDelete(page: Page, done: () => void) {
  const { body, close } = modal("Hapus halaman");
  const remove = h("button", { type: "button", class: "btn dark" }, "Ya, hapus");
  remove.addEventListener("click", async () => {
    remove.disabled = true;
    remove.textContent = "Menghapus…";
    try {
      await deletePage(page.id);
      close();
      done();
    } catch (error) {
      console.error(error);
      toast("Gagal menghapus");
      remove.disabled = false;
      remove.textContent = "Ya, hapus";
    }
  });
  body.append(
    h("h2", {}, `Hapus halaman ${page.name}?`),
    h("p", { class: "muted" }, "Semua surat, gambar, dan stiker di halaman ini ikut hilang. Tidak bisa dikembalikan."),
    h("div", { class: "actions" }, h("button", { type: "button", class: "btn", onclick: close }, "Batal"), remove),
  );
}

function editor(root: HTMLElement, user: User, page?: Page) {
  const config: PageConfig = { ...(page ?? DEFAULTS), photos: [...(page?.photos ?? [])] };
  let slug = page?.slug ?? "";
  let slugTouched = Boolean(page);

  const preview = h("div", { class: "preview", "aria-label": "Pratinjau" });
  const redraw = () => preview.replaceChildren(renderHero({ ...config, name: config.name || "Nama dia" }));

  const field = (label: string, key: "name" | "title" | "subtitle" | "caption", max: number) => {
    const input = h("input", { class: "field", maxlength: max, value: config[key], required: key === "name" || key === "title" });
    input.addEventListener("input", () => {
      config[key] = input.value;
      if (key === "name" && !slugTouched) slugInput.value = slug = slugify(input.value);
      redraw();
    });
    return h("label", {}, label, input);
  };

  const slugInput = h("input", { class: "field", maxlength: 40, value: slug, readonly: Boolean(page), required: true, placeholder: "ulang-tahun-sinta" });
  slugInput.addEventListener("input", () => {
    slugTouched = true;
    slug = slugInput.value = slugInput.value.toLowerCase().replace(/[^a-z0-9-]/g, "");
  });

  const slots = h("div", { class: "slots" });
  // foto asli disimpan selama halaman terbuka, supaya "Atur" tidak memotong dari hasil potongan
  const originals: HTMLCanvasElement[] = [];
  const adjust = async (index: number, source: HTMLCanvasElement) => {
    const result = await editPhoto(source, config.photoStyle);
    if (!result) return;
    originals[index] = source;
    config.photos[index] = result;
    redraw();
    drawSlots();
  };
  const drawSlots = () => {
    const count = PHOTO_STYLES[config.photoStyle][1];
    slots.replaceChildren(...Array.from({ length: count }, (_, i) => {
      const input = h("input", { type: "file", accept: "image/png,image/jpeg,image/webp" });
      const label = h("span", {}, config.photos[i] ? "" : `Foto ${i + 1}`);
      input.setAttribute("aria-label", config.photos[i] ? `Ganti foto ${i + 1}` : `Pilih foto ${i + 1}`);
      const thumb = config.photos[i] ? h("img", { src: config.photos[i], alt: "" }) : icon("plus");
      input.addEventListener("change", async () => {
        const file = input.files?.[0];
        if (!file) return;
        input.disabled = true;
        try {
          let source: Blob = file;
          if (config.photoStyle === "cutout") {
            label.textContent = "Menghapus background…";
            const { removeBackground } = await import("@imgly/background-removal");
            source = await removeBackground(file);
          }
          const canvas = await loadPhoto(source, 2400);
          const prepared = config.photoStyle === "cutout" ? (trimCanvas(canvas, 0) ?? canvas) : canvas;
          // isi berurutan, jangan sampai ada slot kosong di tengah
          await adjust(Math.min(i, config.photos.length), prepared);
        } catch (error) {
          console.error(error);
          toast("Foto gagal diproses. Coba lagi.");
        }
        drawSlots();
      });
      const picker = h("label", { class: "file-pick slot" }, input, thumb, label);
      if (!config.photos[i]) return picker;
      const edit = h("button", { type: "button", class: "slot-edit", "aria-label": `Atur foto ${i + 1}`, title: "Atur foto" }, icon("edit"));
      edit.addEventListener("click", async () => {
        try {
          const saved = config.photos[i];
          await adjust(i, originals[i] ?? (await loadPhoto(await (await fetch(saved)).blob(), 2400)));
        } catch (error) {
          console.error(error);
          toast("Foto tidak bisa dibuka untuk diatur");
        }
      });
      return h("div", { class: "slot-wrap" }, edit, picker);
    }));
  };

  const styles = choices("Gaya foto", Object.entries(PHOTO_STYLES).map(([id, [title]]) => ({ id: id as PhotoStyle, title, content: styleIcon(id as PhotoStyle) })), config.photoStyle, (id) => {
    config.photoStyle = id;
    drawSlots();
    redraw();
  }, "styles");
  styles.querySelectorAll("button").forEach((b) => {
    b.dataset.tip = b.title;
    b.removeAttribute("title");
  });

  const submit = h("button", { type: "submit", class: "btn dark big" }, page ? "Simpan perubahan" : "Create birthday page ✨");
  const form = h("form", { class: "editor-form" },
    field("Nama yang berulang tahun", "name", 40),
    field("Judul", "title", 60),
    field("Subjudul", "subtitle", 120),
    field("Caption foto", "caption", 40),
    h("label", {}, `Link halaman: ${location.host}/u/…`, slugInput),
    submit,
  );
  form.addEventListener("submit", async (e) => {
    e.preventDefault();
    config.name = config.name.trim();
    config.title = config.title.trim();
    if (!config.name || !config.title) return toast("Nama dan judul wajib diisi");
    if (slug.length < 3 || !SLUG_RE.test(slug)) return toast("Link minimal 3 karakter: huruf, angka, dan strip di tengah");
    submit.disabled = true;
    showLoader("Menyimpan halaman…");
    try {
      const saved = await savePage(user.id, config, slug, page?.id);
      await render(root, user);
      hideLoader();
      shareModal(pageUrl(saved.slug), `Isi kanvas ulang tahun ${saved.name} yuk!`);
    } catch (error) {
      hideLoader();
      console.error(error);
      const code = (error as Error).message;
      toast(code === "SLUG_TAKEN" ? "Link itu sudah dipakai, pilih yang lain" : code.includes("PAGE_LIMIT") ? "Slot halaman sudah penuh" : "Gagal menyimpan. Coba lagi.");
      submit.disabled = false;
    }
  });

  drawSlots();
  redraw();
  const studio = h("div", { class: "photo-studio" },
    h("div", { class: "panel" }, h("span", { class: "panel-title" }, "Gaya"), styles),
    preview,
    h("div", { class: "panel" }, h("span", { class: "panel-title" }, "Foto"), slots),
  );
  const note = h("p", { class: "muted small" }, "“Tanpa background” memotong otomatis saat foto dipilih. Kalau baru ganti gaya, pilih ulang fotonya.");
  return h("section", { class: "editor" }, h("h2", {}, page ? `Ubah halaman ${page.name}` : "Halaman ucapan baru"), studio, note, form);
}
