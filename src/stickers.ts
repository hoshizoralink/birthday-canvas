import * as trazo from "trazo-stickers/svg";
import { choices, h, loadImage, modal, toast, trimCanvas } from "./ui";

type Def = Parameters<typeof trazo.toSvgString>[0];

// Kumpulkan semua definisi stiker dari package (ekspor berakhiran "Def")
const ALL = Object.entries(trazo)
  .filter(([name]) => name.endsWith("Def"))
  .map(([, value]) => value as Def);
const BY_ID = new Map(ALL.map((d) => [d.id, d]));

export function stickerSvg(id: string, color?: string): string | null {
  const def = BY_ID.get(id);
  if (!def) return null;
  const safe = color && /^#[0-9a-f]{6}$/i.test(color) ? color : undefined;
  return trazo.toSvgString(def, { size: 100, color: safe });
}

const TINTS = ["", "#1f1e1b", "#ef4444", "#f97316", "#eab308", "#16a34a", "#38bdf8", "#2563eb", "#ec4899"];

/** Beri garis tepi putih ala stiker potong. */
function outline(source: HTMLCanvasElement, width: number) {
  const out = h("canvas", { width: source.width + width * 2, height: source.height + width * 2 });
  const g = out.getContext("2d")!;
  for (let i = 0; i < 32; i++) {
    const a = (i / 32) * Math.PI * 2;
    g.drawImage(source, width + Math.cos(a) * width, width + Math.sin(a) * width);
  }
  g.globalCompositeOperation = "source-in";
  g.fillStyle = "#fff";
  g.fillRect(0, 0, out.width, out.height);
  g.globalCompositeOperation = "source-over";
  g.drawImage(source, width, width);
  return out;
}

export async function loadPhoto(blob: Blob, max = 600) {
  const src = URL.createObjectURL(blob);
  try {
    const img = await loadImage(src);
    const scale = Math.min(1, max / Math.max(img.naturalWidth, img.naturalHeight));
    const canvas = h("canvas", { width: Math.round(img.naturalWidth * scale), height: Math.round(img.naturalHeight * scale) });
    canvas.getContext("2d")!.drawImage(img, 0, 0, canvas.width, canvas.height);
    return canvas;
  } finally {
    URL.revokeObjectURL(src);
  }
}

export function openStickerPicker(onDone: (data: Record<string, string>, width: number) => Promise<boolean>) {
  const { body, close } = modal("Stiker", "stickers");
  let tint = "";
  let busy = false;
  const content = h("div", { class: "sticker-content" });

  const send = async (data: Record<string, string>, width: number) => {
    if (busy) return;
    busy = true;
    if (await onDone(data, width)) close();
    busy = false;
  };

  const library = () => {
    const search = h("input", { type: "search", placeholder: "Cari: cat, heart, star…", "aria-label": "Cari stiker" });
    const grid = h("div", { class: "grid" });
    const render = () => {
      const q = search.value.trim().toLowerCase();
      grid.replaceChildren(
        ...ALL.filter((d) => !q || `${d.id} ${d.name}`.toLowerCase().includes(q)).map((d) => {
          const b = h("button", { type: "button", title: d.name, "aria-label": d.name, onclick: () => send(tint ? { sticker: d.id, color: tint } : { sticker: d.id }, 110) });
          b.innerHTML = stickerSvg(d.id, tint)!;
          return b;
        }),
      );
    };
    search.addEventListener("input", render);
    render();
    content.replaceChildren(
      search,
      choices("Warna stiker", TINTS.map((c) => ({ id: c, title: c || "Warna asli", style: `background:${c || "conic-gradient(#ef4444,#eab308,#16a34a,#38bdf8,#ec4899,#ef4444)"}` })), tint, (c) => { tint = c; render(); }, "dots"),
      grid,
    );
  };

  const upload = () => {
    let current: HTMLCanvasElement | null = null;
    let removed: HTMLCanvasElement | null = null;
    let original: Blob | null = null;
    let border = true;
    let job = 0;
    const preview = h("div", { class: "upload-preview checker" }, "Pilih foto dari perangkatmu");
    const status = h("p", { class: "status", role: "status" });
    const file = h("input", { type: "file", accept: "image/png,image/jpeg,image/webp", "aria-label": "Pilih gambar" });
    const fileName = h("span", { class: "file-name" }, "Belum ada file · PNG, JPG, WebP");
    const picker = h("label", { class: "file-pick" }, file, h("span", { class: "btn dark" }, "Pilih gambar"), fileName);
    const cut = h("button", { type: "button", class: "btn", disabled: true }, "✂ Hapus background");
    const undo = h("button", { type: "button", class: "btn", disabled: true }, "Kembalikan asli");
    const stick = h("button", { type: "button", class: "btn dark", disabled: true }, "Tempel ke kanvas");
    const toggle = h("input", { type: "checkbox", checked: true });

    const result = () => {
      const source = removed ?? current!;
      const trimmed = trimCanvas(source, 0) ?? source;
      return border ? outline(trimmed, 10) : trimmed;
    };
    const show = () => preview.replaceChildren(result());

    file.addEventListener("change", async () => {
      const picked = file.files?.[0];
      if (!picked) return;
      const mine = ++job;
      fileName.textContent = picked.name;
      try {
        const canvas = await loadPhoto(picked);
        if (mine !== job) return;
        original = picked;
        current = canvas;
        removed = null;
        cut.disabled = stick.disabled = false;
        undo.disabled = true;
        status.textContent = "";
        show();
      } catch {
        toast("File itu tidak bisa dibaca sebagai gambar");
      }
    });
    cut.addEventListener("click", async () => {
      const mine = job;
      cut.disabled = stick.disabled = file.disabled = true;
      status.textContent = "Menyiapkan AI… pertama kali perlu mengunduh model, tunggu sebentar.";
      try {
        const { removeBackground } = await import("@imgly/background-removal");
        const blob = await removeBackground(original!, {
          progress: (key, done, total) => {
            if (key.startsWith("fetch") && total) status.textContent = `Mengunduh model… ${Math.round((done / total) * 100)}%`;
            else status.textContent = "Memotong background…";
          },
        });
        const canvas = await loadPhoto(blob);
        if (mine !== job) return;
        removed = canvas;
        undo.disabled = false;
        status.textContent = "Background sudah dihapus ✨";
        show();
      } catch (error) {
        console.error(error);
        status.textContent = "Gagal menghapus background. Cek koneksi lalu coba lagi.";
        cut.disabled = false;
      } finally {
        stick.disabled = file.disabled = false;
      }
    });
    undo.addEventListener("click", () => {
      removed = null;
      undo.disabled = true;
      cut.disabled = false;
      status.textContent = "";
      show();
    });
    toggle.addEventListener("change", () => {
      border = toggle.checked;
      if (current) show();
    });
    stick.addEventListener("click", () => send({ image: result().toDataURL("image/webp", 0.88) }, 180));

    content.replaceChildren(picker, preview, status, h("label", { class: "check" }, toggle, " Garis tepi putih"), h("div", { class: "actions wrap" }, cut, undo, stick));
  };

  body.append(
    h("h2", {}, "Tempel stiker"),
    choices("Sumber stiker", [{ id: "lib", title: "Koleksi", content: "Koleksi" }, { id: "up", title: "Upload sendiri", content: "Upload sendiri" }], "lib", (id) => (id === "lib" ? library() : upload()), "chips"),
    content,
  );
  library();
}
