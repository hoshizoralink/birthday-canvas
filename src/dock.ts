import { addItem, goHome, tidy } from "./board";
import { openStudio } from "./draw";
import { icon } from "./icons";
import { composeLetter } from "./letter";
import { shareModal } from "./share";
import { openStickerPicker } from "./stickers";
import { h } from "./ui";

export function mountDock(
  recipient: string,
  share: { url: string; text: string },
) {
  const button = (
    label: string,
    name: Parameters<typeof icon>[0],
    tone: string,
    onclick: () => void,
  ) =>
    h(
      "button",
      { type: "button", class: `die ${tone}`, "aria-label": label, onclick },
      icon(name),
      h("span", { class: "label" }, label),
    );
  document.getElementById("dock")!.replaceChildren(
    button("Ke foto", "photo", "white", goHome),
    button("Surat", "letter", "pink", () =>
      composeLetter(recipient, (data) => addItem("letter", data, 105)),
    ),
    button("Gambar", "draw", "yellow", () =>
      openStudio((image, w) => addItem("drawing", { image }, w)),
    ),
    button("Stiker", "sticker", "blue", () =>
      openStickerPicker((data, w) => addItem("sticker", data, w)),
    ),
    button("Bagikan", "share", "green icon-only", () =>
      shareModal(share.url, share.text),
    ),
    button("Rapikan", "tidy", "ink", tidy),
  );
}
