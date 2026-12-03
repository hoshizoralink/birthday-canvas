import "./style.css";
import { addItem, goHome, tidy, upsert, visitRandom } from "./board";
import { CONFIG } from "./config";
import { openStudio } from "./draw";
import { composeLetter } from "./letter";
import { openStickerPicker, stickerSvg } from "./stickers";
import { store } from "./store";
import { h, toast } from "./ui";

document.title = `${CONFIG.title} ${CONFIG.name}`;

// ---------- Polaroid di tengah ----------
const photo = h("div", { class: "photo" });
if (CONFIG.photo) {
  photo.append(h("img", { src: `${import.meta.env.BASE_URL}${CONFIG.photo}`, alt: `Foto ${CONFIG.name}`, draggable: "false" }));
} else {
  photo.innerHTML = stickerSvg("party-popper") ?? stickerSvg("crown") ?? "";
}
document.getElementById("world")!.append(
  h("section", { class: "hero" },
    h("h1", {}, CONFIG.title, h("br"), CONFIG.name),
    h("figure", { class: "polaroid" }, h("span", { class: "tape" }), photo, h("figcaption", {}, CONFIG.caption)),
    h("p", {}, CONFIG.subtitle),
  ),
);

// ---------- Dock ----------
const btn = (cls: string, label: string, icon: string, onclick: () => void) =>
  h("button", { type: "button", class: cls, "aria-label": label, title: label, onclick }, h("span", { class: "icon", "aria-hidden": "true" }, icon), h("span", { class: "label" }, label));

document.getElementById("dock")!.append(
  btn("pill", "Ke foto", "🎂", goHome),
  h("div", { class: "channel" },
    btn("tool", "Surat", "💌", () => composeLetter((data) => addItem("letter", data, 150))),
    btn("tool", "Gambar", "🎨", () => openStudio((image, w) => addItem("drawing", { image }, w))),
    btn("tool", "Stiker", "⭐", () => openStickerPicker((data, w) => addItem("sticker", data, w))),
  ),
  btn("pill round", "Kejutan acak", "🎲", visitRandom),
  btn("pill dark", "Rapikan", "✨", tidy),
);

store.list().then(
  (list) => {
    list.forEach(upsert);
    store.subscribe(upsert);
    if (store.mode === "demo") toast("Mode demo: isi kanvas hanya tersimpan di browser ini");
  },
  (error) => {
    console.error(error);
    toast("Gagal memuat kanvas. Cek koneksi atau konfigurasi Supabase.");
  },
);

const hint = document.getElementById("hint")!;
addEventListener("pointerdown", () => hint.classList.add("gone"), { once: true });
