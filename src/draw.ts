import { FONTS, type FontId } from "./envelope";
import { choices, h, modal, toast, trimCanvas } from "./ui";

const W = 1200;
const H = 720;

const BRUSHES = {
  crayon: { title: "Crayon", size: 28, alpha: 1 },
  pensil: { title: "Pensil warna", size: 10, alpha: 0.9 },
  spidol: { title: "Spidol", size: 22, alpha: 0.8 },
  pena: { title: "Pena", size: 5, alpha: 1 },
  cat: { title: "Cat air", size: 55, alpha: 0.45 },
  spray: { title: "Semprot", size: 60, alpha: 1 },
  teks: { title: "Teks", size: 30, alpha: 1 },
  hapus: { title: "Penghapus", size: 40, alpha: 1 },
} as const;
type BrushId = keyof typeof BRUSHES;

// Ikon garis orisinal, viewBox 24x24
const FAMILIES: Record<FontId, string> = {
  tangan: '"Caveat", cursive',
  santai: '"Shantell Sans", cursive',
  ketik: '"Special Elite", monospace',
};

const ICONS: Record<BrushId, string> = {
  teks: '<path d="M5 7V4h14v3M12 4v16M9 20h6"/>',
  crayon: '<path d="M4 20l1-5L15 5l4 4L9 19z"/><path d="M13 7l4 4M5 15l4 4"/>',
  pensil: '<path d="M4 20l2-6L16 4a2.8 2.8 0 014 4L10 18z"/><path d="M6 14l4 4M14 6l4 4M4 20l3-1"/>',
  spidol: '<path d="M9 11l7-7 4 4-7 7zM9 11l-2 5 1 1 5-2M7 16l-3 4h5l-1-3"/>',
  pena: '<path d="M12 3l6 9-3 7H9l-3-7zM12 3v9M9 22h6"/><circle cx="12" cy="13" r="1.5"/>',
  cat: '<path d="M12 3s6 7 6 11.500a6 6 0 01-12 0C6 10 12 3 12 3z"/><path d="M9 15a3 3 0 003 3"/>',
  spray: '<path d="M8 10h7v11H8zM9 10V7h5v3M11 7V4h2"/><path d="M17 4h.01M20 3h.01M18 7h.01M21 6h.01M20 9h.01"/>',
  hapus: '<path d="M4 15L14 5l6 6-9 9H8zM9 10l6 6M11 20h9"/>',
};

function icon(id: BrushId) {
  const el = h("span", { class: "tool-icon" });
  el.innerHTML = `<svg viewBox="0 0 24 24" aria-hidden="true">${ICONS[id]}</svg>`;
  return el;
}

const COLORS = ["#1f1e1b", "#ef4444", "#f97316", "#eab308", "#16a34a", "#38bdf8", "#2563eb", "#8b5cf6", "#ec4899", "#8b5a2b", "#ffffff"];

/** Ujung kuas bertekstur lilin untuk crayon, diberi warna aktif. */
function crayonTip(color: string, size: number) {
  const tip = h("canvas", { width: size, height: size });
  const g = tip.getContext("2d")!;
  g.fillStyle = color;
  const r = size / 2;
  for (let i = 0; i < size * size * 0.22; i++) {
    const a = Math.random() * Math.PI * 2;
    const d = Math.sqrt(Math.random()) * (r - 1);
    g.globalAlpha = 0.35 + Math.random() * 0.65;
    g.fillRect(r + Math.cos(a) * d, r + Math.sin(a) * d, 1.6, 1.6);
  }
  return tip;
}

export function openStudio(onDone: (image: string, width: number) => Promise<boolean>) {
  const { body, close, dialog } = modal("Studio gambar", "studio");
  const base = h("canvas", { width: W, height: H });
  const live = h("canvas", { width: W, height: H, class: "live" });
  const baseCtx = base.getContext("2d", { willReadFrequently: true })!;
  const liveCtx = live.getContext("2d")!;

  let brush: BrushId = "crayon";
  let color = "#ef4444";
  let size: number = BRUSHES.crayon.size;
  let tip = crayonTip(color, size);
  let points: { x: number; y: number }[] = [];
  let pointer: number | null = null;
  const undoStack: ImageData[] = [];
  const redoStack: ImageData[] = [];

  // ---- Alat teks: kotak ketik melayang, baru dicetak ke kanvas saat selesai ----
  let font: FontId = "tangan";
  let pending: { x: number; y: number; box: HTMLDivElement; input: HTMLTextAreaElement } | null = null;
  const fontPx = () => 16 + size * 1.6; // dalam piksel kanvas

  function layoutText() {
    if (!pending) return;
    const scale = live.clientWidth / W;
    const { x, y, box, input } = pending;
    box.style.left = `${(x / W) * 100}%`;
    box.style.top = `${(y / H) * 100}%`;
    Object.assign(input.style, { fontFamily: FAMILIES[font], fontSize: `${fontPx() * scale}px`, color });
    input.style.width = input.style.height = "0";
    input.style.width = `${input.scrollWidth + fontPx() * scale}px`;
    input.style.height = `${input.scrollHeight}px`;
  }

  function cancelText() {
    pending?.box.remove();
    pending = null;
  }

  function commitText() {
    if (!pending) return;
    const { x, y, input } = pending;
    const lines = input.value.trimEnd().split("\n");
    cancelText();
    if (!lines.join("").trim()) return;
    remember();
    const px = fontPx();
    baseCtx.font = `${px}px ${FAMILIES[font]}`;
    baseCtx.fillStyle = color;
    baseCtx.textBaseline = "middle";
    lines.forEach((line, i) => baseCtx.fillText(line, x, y + px * 1.2 * (i + 0.5)));
  }

  function startText(at: { x: number; y: number }) {
    commitText();
    const input = h("textarea", { maxlength: 200, wrap: "off", rows: 1, placeholder: "Ketik…", "aria-label": "Teks di gambar" });
    const grip = h("button", { type: "button", class: "grip", "aria-label": "Geser teks" }, "✥ geser");
    const done = h("button", { type: "button", class: "grip", onclick: () => commitText() }, "✓ selesai");
    const box = h("div", { class: "text-box" }, h("div", { class: "text-tools" }, grip, done), input);
    pending = { x: at.x, y: at.y, box, input };
    live.parentElement!.append(box);
    input.addEventListener("input", layoutText);
    input.addEventListener("keydown", (e) => {
      if (e.key === "Escape") {
        e.preventDefault();
        cancelText();
      } else if (e.key === "Enter" && !e.shiftKey) {
        e.preventDefault();
        commitText();
      }
      e.stopPropagation(); // Ctrl+Z di sini milik kotak teks
    });
    grip.addEventListener("pointerdown", (down) => {
      grip.setPointerCapture(down.pointerId);
      const from = toLocal(down);
      const origin = { x: pending!.x, y: pending!.y };
      const move = (e: PointerEvent) => {
        if (!pending) return;
        const now = toLocal(e);
        pending.x = Math.max(0, Math.min(W - 40, origin.x + now.x - from.x));
        pending.y = Math.max(0, Math.min(H - 40, origin.y + now.y - from.y));
        layoutText();
      };
      grip.addEventListener("pointermove", move);
      grip.addEventListener("lostpointercapture", () => grip.removeEventListener("pointermove", move), { once: true });
    });
    layoutText();
    input.focus();
  }

  const snapshot = () => baseCtx.getImageData(0, 0, W, H);
  const remember = () => {
    undoStack.push(snapshot());
    if (undoStack.length > 15) undoStack.shift();
    redoStack.length = 0;
  };
  const step = (from: ImageData[], to: ImageData[]) => {
    const image = from.pop();
    if (!image) return;
    to.push(snapshot());
    baseCtx.putImageData(image, 0, 0);
  };

  /** Gambar satu ruas goresan dari a ke b. */
  function segment(a: { x: number; y: number }, b: { x: number; y: number }) {
    const g = brush === "hapus" ? baseCtx : liveCtx;
    const dist = Math.hypot(b.x - a.x, b.y - a.y);
    const stamps = (gap: number, fn: (x: number, y: number) => void) => {
      const n = Math.max(1, Math.ceil(dist / gap));
      for (let i = 1; i <= n; i++) fn(a.x + ((b.x - a.x) * i) / n, a.y + ((b.y - a.y) * i) / n);
    };
    g.fillStyle = g.strokeStyle = color;
    if (brush === "crayon") {
      stamps(size / 6, (x, y) => {
        g.globalAlpha = 0.55;
        g.drawImage(tip, x - size / 2 + Math.random() * 2 - 1, y - size / 2 + Math.random() * 2 - 1);
      });
    } else if (brush === "pensil") {
      stamps(1.5, (x, y) => {
        for (let i = 0; i < size * 0.8; i++) {
          g.globalAlpha = 0.25 + Math.random() * 0.4;
          g.fillRect(x + (Math.random() - 0.5) * size, y + (Math.random() - 0.5) * size * 0.8, 1.3, 1.3);
        }
      });
    } else if (brush === "spray") {
      stamps(8, (x, y) => {
        for (let i = 0; i < 22; i++) {
          const ang = Math.random() * Math.PI * 2;
          const d = Math.random() * (size / 2);
          g.globalAlpha = 0.7;
          g.fillRect(x + Math.cos(ang) * d, y + Math.sin(ang) * d, 2, 2);
        }
      });
    } else if (brush === "cat") {
      stamps(size / 8, (x, y) => {
        const grad = g.createRadialGradient(x, y, 0, x, y, size / 2);
        grad.addColorStop(0, color + "30");
        grad.addColorStop(0.75, color + "20");
        grad.addColorStop(1, color + "00");
        g.globalAlpha = 1;
        g.fillStyle = grad;
        g.fillRect(x - size / 2, y - size / 2, size, size);
      });
    } else {
      g.globalCompositeOperation = brush === "hapus" ? "destination-out" : "source-over";
      g.globalAlpha = 1;
      g.lineWidth = size;
      g.lineCap = g.lineJoin = "round";
      g.beginPath();
      g.moveTo(a.x, a.y);
      g.lineTo(b.x + 0.01, b.y);
      g.stroke();
    }
    g.globalAlpha = 1;
    g.globalCompositeOperation = "source-over";
  }

  const toLocal = (e: PointerEvent) => {
    const rect = live.getBoundingClientRect();
    return { x: ((e.clientX - rect.left) / rect.width) * W, y: ((e.clientY - rect.top) / rect.height) * H };
  };

  live.addEventListener("pointerdown", (e) => {
    if (pointer !== null || e.button !== 0) return;
    if (brush === "teks") {
      e.preventDefault(); // supaya fokus tetap di kotak teks
      return startText(toLocal(e));
    }
    pointer = e.pointerId;
    live.setPointerCapture(pointer);
    remember();
    if (brush === "crayon") tip = crayonTip(color, size);
    live.style.opacity = String(BRUSHES[brush].alpha);
    points = [toLocal(e)];
    segment(points[0], points[0]);
  });
  live.addEventListener("pointermove", (e) => {
    if (e.pointerId !== pointer) return;
    for (const event of e.getCoalescedEvents?.().length ? e.getCoalescedEvents() : [e]) {
      const next = toLocal(event);
      segment(points[points.length - 1], next);
      points.push(next);
    }
  });
  const end = (e: PointerEvent) => {
    if (e.pointerId !== pointer) return;
    pointer = null;
    baseCtx.globalAlpha = BRUSHES[brush].alpha;
    baseCtx.drawImage(live, 0, 0);
    baseCtx.globalAlpha = 1;
    liveCtx.clearRect(0, 0, W, H);
  };
  live.addEventListener("pointerup", end);
  live.addEventListener("pointercancel", end);

  const slider = h("input", { type: "range", min: 2, max: 100, value: size, "aria-label": "Ukuran kuas" });
  slider.addEventListener("input", () => { size = Number(slider.value); layoutText(); });
  const custom = h("input", { type: "color", value: color, title: "Warna lain", "aria-label": "Warna lain" });
  custom.addEventListener("input", () => { color = custom.value; layoutText(); });
  const fonts = choices("Huruf", Object.entries(FONTS).map(([id, title]) => ({ id: id as FontId, title, content: title })), font, (id) => {
    font = id;
    layoutText();
  }, "chips fonts");
  fonts.hidden = true;

  const button = (label: string, onclick: () => void, cls = "btn") => h("button", { type: "button", class: cls, onclick }, label);
  const send = button("Tempel ke kanvas", async () => {
    commitText();
    const trimmed = trimCanvas(base);
    if (!trimmed) return toast("Gambar atau tulis sesuatu dulu ya");
    send.disabled = true;
    const ok = await onDone(trimmed.toDataURL("image/webp", 0.9), Math.max(50, Math.min(220, trimmed.width * 0.2)));
    if (ok) close();
    else send.disabled = false;
  }, "btn dark");

  body.append(
    h("h2", {}, "Studio gambar"),
    choices("Media gambar", Object.entries(BRUSHES).map(([id, b]) => ({ id: id as BrushId, title: b.title, content: icon(id as BrushId) })), brush, (id) => {
      commitText();
      brush = id;
      fonts.hidden = id !== "teks";
      live.classList.toggle("typing", id === "teks");
      live.title = id === "teks" ? "Klik untuk mulai mengetik" : "";
      size = BRUSHES[id].size;
      slider.value = String(size);
    }, "brushes"),
    h("div", { class: "drawing-stage" }, h("div", { class: "drawing-paper" }, base, live)),
    choices("Warna", COLORS.map((c) => ({ id: c, title: c, style: `background:${c}` })), color, (c) => { color = c; custom.value = c; layoutText(); }, "dots"),
    h("div", { class: "actions wrap studio-actions" },
      fonts,
      custom,
      slider,
      button("↶ Undo", () => { commitText(); step(undoStack, redoStack); }),
      button("↷ Redo", () => { commitText(); step(redoStack, undoStack); }),
      button("Isi latar", () => {
        commitText();
        remember();
        baseCtx.globalCompositeOperation = "destination-over";
        baseCtx.fillStyle = color;
        baseCtx.fillRect(0, 0, W, H);
        baseCtx.globalCompositeOperation = "source-over";
      }),
      button("Bersihkan", () => { cancelText(); remember(); baseCtx.clearRect(0, 0, W, H); }),
      send,
    ),
  );

  body.querySelectorAll<HTMLButtonElement>(".brushes button").forEach((b) => {
    b.dataset.tip = b.title;
    b.removeAttribute("title");
  });

  dialog.addEventListener("keydown", (e) => {
    if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === "z") {
      e.preventDefault();
      e.shiftKey ? step(redoStack, undoStack) : step(undoStack, redoStack);
    }
  });
}
