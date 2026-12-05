import { PHOTO_STYLES, type PageConfig } from "./config";
import { stickerSvg } from "./stickers";
import { h } from "./ui";

function photo(src: string | undefined) {
  const box = h("div", { class: "photo" });
  if (src) box.append(h("img", { src, alt: "", draggable: "false", fetchpriority: "high" }));
  else box.innerHTML = stickerSvg("party-popper") ?? stickerSvg("crown") ?? "";
  return box;
}

/** Susunan foto sesuai gaya yang dipilih. */
export function photoBlock(config: PageConfig) {
  const style = config.photoStyle;
  const count = PHOTO_STYLES[style][1];
  const shots = Array.from({ length: count }, (_, i) => photo(config.photos[i]));
  const caption = h("figcaption", {}, config.caption);
  if (style === "stack") {
    // foto 1 = depan kiri, foto 2 = atas, foto 3 = kanan bawah
    return h("figure", { class: "frame frame-stack" }, ...shots.map((s, i) => h("div", { class: `card card-${i + 1}` }, s, i === 0 ? caption : null)));
  }
  return h("figure", { class: `frame frame-${style}` }, style === "polaroid" || style === "strip" ? h("span", { class: "tape" }) : null, ...shots, caption);
}

export function renderHero(config: PageConfig) {
  return h("section", { class: "hero" },
    h("h1", {}, config.title, h("br"), config.name),
    photoBlock(config),
    h("p", {}, config.subtitle),
  );
}
