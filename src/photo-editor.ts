import type { PhotoStyle } from "./config";
import { choices, h, modal } from "./ui";

// Rasio bingkai per template (lebar/tinggi). null = ikut foto asli, bisa dipilih.
const FRAME: Record<PhotoStyle, number | null> = { polaroid: 1, stack: 1, strip: 4 / 3, plain: null, cutout: null };
const MAX_SIDE: Record<PhotoStyle, number> = { polaroid: 900, stack: 900, strip: 900, plain: 1600, cutout: 1600 };
const MAX_BYTES = 600_000; // kecil supaya cepat tampil di jaringan lambat (batas bucket 2 MB)

const RATIOS = [["asli", "Asli", 0], ["1", "1:1", 1], ["45", "4:5", 4 / 5], ["169", "16:9", 16 / 9]] as const;

interface Edit { zoom: number; x: number; y: number; turn: number; flip: boolean; light: number; contrast: number; color: number }
const FRESH: Edit = { zoom: 1, x: 0, y: 0, turn: 0, flip: false, light: 100, contrast: 100, color: 100 };

const bytes = (dataUrl: string) => (dataUrl.length * 3) / 4;

/** Simpan sebagai WebP; turunkan kualitas lalu ukuran sampai muat. */
function encode(canvas: HTMLCanvasElement): string {
  for (const quality of [0.92, 0.85, 0.75]) {
    const out = canvas.toDataURL("image/webp", quality);
    if (bytes(out) <= MAX_BYTES) return out;
  }
  const smaller = h("canvas", { width: Math.round(canvas.width * 0.8), height: Math.round(canvas.height * 0.8) });
  smaller.getContext("2d")!.drawImage(canvas, 0, 0, smaller.width, smaller.height);
  return encode(smaller);
}

/** Modal atur foto. Mengembalikan hasil potongan, atau null jika dibatalkan. */
export function editPhoto(source: HTMLCanvasElement, style: PhotoStyle): Promise<string | null> {
  return new Promise((resolve) => {
    const { body, dialog, close } = modal("Atur foto", "photo-editor");
    let result: string | null = null;
    dialog.addEventListener("close", () => resolve(result));

    let edit: Edit = { ...FRESH };
    let ratio = 0; // hanya dipakai bila bingkai bebas
    const view = h("canvas", { class: "crop", tabindex: 0, "aria-label": "Geser untuk mengatur posisi foto" });
    const ctx = view.getContext("2d")!;
    const canFilter = "filter" in ctx;

    const turned = () => (edit.turn % 180 ? [source.height, source.width] : [source.width, source.height]);
    const aspect = () => {
      const [w, ht] = turned();
      return FRAME[style] ?? (ratio || w / ht);
    };
    /** Skala agar foto menutupi bingkai W x H, dikali zoom. */
    const scaleFor = (W: number, H: number) => {
      const [w, ht] = turned();
      return Math.max(W / w, H / ht) * edit.zoom;
    };

    function paint(target: CanvasRenderingContext2D, W: number, H: number) {
      const s = scaleFor(W, H);
      const [w, ht] = turned();
      // posisi x/y disimpan relatif terhadap lebar bingkai, tidak boleh keluar tepi foto
      const maxX = Math.max(0, (w * s - W) / 2) / W;
      const maxY = Math.max(0, (ht * s - H) / 2) / H;
      edit.x = Math.max(-maxX, Math.min(maxX, edit.x));
      edit.y = Math.max(-maxY, Math.min(maxY, edit.y));
      target.clearRect(0, 0, W, H);
      target.save();
      if (canFilter) target.filter = `brightness(${edit.light}%) contrast(${edit.contrast}%) saturate(${edit.color}%)`;
      target.imageSmoothingQuality = "high";
      target.translate(W / 2 + edit.x * W, H / 2 + edit.y * H);
      if (edit.flip) target.scale(-1, 1);
      target.rotate((edit.turn * Math.PI) / 180);
      target.scale(s, s);
      target.drawImage(source, -source.width / 2, -source.height / 2);
      target.restore();
    }

    const draw = () => {
      const a = aspect();
      const W = Math.round(a >= 1 ? 720 : 720 * a);
      const H = Math.round(W / a);
      if (view.width !== W || view.height !== H) {
        view.width = W;
        view.height = H;
      }
      paint(ctx, W, H);
    };

    const slider = (label: string, key: "zoom" | "light" | "contrast" | "color", min: number, max: number, step: number) => {
      const input = h("input", { type: "range", min, max, step, value: edit[key], "data-key": key });
      input.addEventListener("input", () => {
        edit[key] = Number(input.value);
        draw();
      });
      return h("label", { class: "slider" }, h("span", {}, label), input);
    };
    const sync = () => body.querySelectorAll<HTMLInputElement>("input[data-key]").forEach((i) => (i.value = String(edit[i.dataset.key as "zoom"])));
    const setZoom = (zoom: number) => {
      edit.zoom = Math.max(1, Math.min(4, zoom));
      sync();
      draw();
    };

    // satu jari/mouse: geser; dua jari: cubit untuk zoom
    const points = new Map<number, { x: number; y: number }>();
    view.addEventListener("pointerdown", (e) => {
      view.setPointerCapture(e.pointerId);
      points.set(e.pointerId, { x: e.clientX, y: e.clientY });
    });
    view.addEventListener("pointermove", (e) => {
      const prev = points.get(e.pointerId);
      if (!prev) return;
      const other = [...points.entries()].find(([id]) => id !== e.pointerId)?.[1];
      points.set(e.pointerId, { x: e.clientX, y: e.clientY });
      if (other) {
        const before = Math.hypot(prev.x - other.x, prev.y - other.y);
        if (before) setZoom(edit.zoom * (Math.hypot(e.clientX - other.x, e.clientY - other.y) / before));
        return;
      }
      edit.x += (e.clientX - prev.x) / view.clientWidth;
      edit.y += (e.clientY - prev.y) / view.clientHeight;
      draw();
    });
    const release = (e: PointerEvent) => points.delete(e.pointerId);
    view.addEventListener("pointerup", release);
    view.addEventListener("pointercancel", release);
    view.addEventListener("wheel", (e) => {
      e.preventDefault();
      setZoom(edit.zoom * Math.exp(-e.deltaY * 0.0015));
    }, { passive: false });
    view.addEventListener("keydown", (e) => {
      const step: Record<string, [number, number]> = { ArrowLeft: [-0.02, 0], ArrowRight: [0.02, 0], ArrowUp: [0, -0.02], ArrowDown: [0, 0.02] };
      if (!step[e.key]) return;
      e.preventDefault();
      edit.x += step[e.key][0];
      edit.y += step[e.key][1];
      draw();
    });

    const button = (label: string, onclick: () => void, cls = "btn") => h("button", { type: "button", class: cls, onclick }, label);

    const apply = () => {
      const a = aspect();
      // resolusi = jumlah piksel asli di dalam bingkai (tidak diperbesar), dibatasi MAX_SIDE
      const [w, ht] = turned();
      const cropW = Math.min(w, ht * a) / edit.zoom;
      const cropH = cropW / a;
      const limit = Math.min(1, MAX_SIDE[style] / Math.max(cropW, cropH));
      const out = h("canvas", { width: Math.max(1, Math.round(cropW * limit)), height: Math.max(1, Math.round(cropH * limit)) });
      paint(out.getContext("2d")!, out.width, out.height);
      result = encode(out);
      close();
    };

    body.append(
      h("h2", {}, "Atur foto"),
      h("div", { class: `crop-stage checker crop-${style}` }, view),
      h("p", { class: "muted small" }, "Geser foto untuk mengatur posisi. Scroll atau cubit untuk zoom."),
      FRAME[style] === null
        ? choices("Rasio", RATIOS.map(([id, title]) => ({ id, title, content: title })), "asli", (id) => {
            ratio = RATIOS.find((r) => r[0] === id)![2];
            draw();
          }, "chips")
        : "",
      slider("Zoom", "zoom", 1, 4, 0.01),
      ...(canFilter ? [slider("Terang", "light", 50, 150, 1), slider("Kontras", "contrast", 50, 150, 1), slider("Warna", "color", 0, 200, 1)] : []),
      h("div", { class: "actions wrap" },
        button("⟳ Putar", () => { edit.turn = (edit.turn + 90) % 360; edit.x = edit.y = 0; draw(); }),
        button("⇋ Balik", () => { edit.flip = !edit.flip; edit.x = -edit.x; draw(); }),
        button("Reset", () => { edit = { ...FRESH }; sync(); draw(); }),
        button("Batal", close),
        button("Pakai foto", apply, "btn dark"),
      ),
    );
    draw();
  });
}
