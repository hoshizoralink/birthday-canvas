import { domToBlob } from "modern-screenshot";
import { icon } from "./icons";
import { h, modal, toast } from "./ui";

/** Potret isi kanvas yang sedang tampil di layar. Tombol dan panel ada di luar #viewport. */
function capture() {
  const viewport = document.getElementById("viewport")!;
  return domToBlob(viewport, {
    width: viewport.clientWidth,
    height: viewport.clientHeight,
    scale: Math.min(2, devicePixelRatio || 1),
    backgroundColor: getComputedStyle(document.body).backgroundColor,
    // lewati kiriman yang berada di luar layar
    filter: (node) => {
      if (!(node instanceof HTMLElement) || !node.classList.contains("item"))
        return true;
      const r = node.firstElementChild!.getBoundingClientRect();
      return (
        r.right > 0 &&
        r.bottom > 0 &&
        r.left < innerWidth &&
        r.top < innerHeight
      );
    },
  });
}

function preview(blob: Blob, name: string) {
  const url = URL.createObjectURL(blob);
  const { body, dialog, close } = modal("Hasil screenshot", "shot-modal");
  dialog.addEventListener("close", () => URL.revokeObjectURL(url));
  const download = h(
    "a",
    { class: "btn dark", href: url, download: name },
    "Unduh",
  );
  download.addEventListener("click", () => setTimeout(close, 100));
  body.append(
    h("h2", {}, "Hasil screenshot"),
    h("img", { class: "shot", src: url, alt: "Pratinjau screenshot kanvas" }),
    h(
      "div",
      { class: "actions" },
      h("button", { type: "button", class: "btn", onclick: close }, "Batal"),
      download,
    ),
  );
}

export function mountScreenshotButton(slug: string) {
  const open = h(
    "button",
    {
      type: "button",
      class: "die white shot-button",
      "aria-label": "Mode memotret",
      title: "Mode memotret",
    },
    icon("screenshot"),
  );
  const cancel = h(
    "button",
    { type: "button", class: "die white", "aria-label": "Batal" },
    icon("close"),
    h("span", { class: "label" }, "Batal"),
  );
  const label = h("span", { class: "label" }, "Tangkap layar");
  const take = h(
    "button",
    { type: "button", class: "die pink", "aria-label": "Tangkap layar" },
    icon("camera"),
    label,
  );
  const bar = h(
    "div",
    { class: "shot-bar", role: "toolbar", "aria-label": "Mode memotret" },
    cancel,
    take,
  );

  // selama mode memotret, semua tombol lain disembunyikan lewat CSS (body.shooting)
  const setMode = (on: boolean) => {
    document.body.classList.toggle("shooting", on);
    (on ? take : open).focus({ preventScroll: true });
  };
  open.addEventListener("click", () => setMode(true));
  cancel.addEventListener("click", () => setMode(false));
  addEventListener("keydown", (e) => {
    if (
      e.key === "Escape" &&
      document.body.classList.contains("shooting") &&
      !document.querySelector("dialog[open]")
    )
      setMode(false);
  });
  take.addEventListener("click", async () => {
    take.disabled = true;
    label.textContent = "Memotret…";
    try {
      const blob = await capture();
      setMode(false);
      preview(blob, `birthday-canvas-${slug}-${new Date().toLocaleDateString("sv")}.png`);
    } catch (error) {
      console.error(error);
      setMode(false);
      toast("Screenshot gagal. Coba lagi ya.");
    } finally {
      take.disabled = false;
      label.textContent = "Tangkap layar";
    }
  });
  document.body.append(open, bar);
}
