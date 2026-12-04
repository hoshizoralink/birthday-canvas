import { uuid } from "./uuid";
import { envelope } from "./envelope";
import { openLetter } from "./letter";
import { playPop } from "./sfx";
import { stickerSvg } from "./stickers";
import { isSafeImage } from "./backend";
import type { Item, Store } from "./store";
import { icon } from "./icons";
import { h, modal, toast } from "./ui";

const LIMIT = 3000;
// lebar tampil maksimum, juga mengecilkan item lama
const MAX_WIDTH = { letter: 110, drawing: 220, sticker: 120 };
let store: Store;
const clamp = (v: number, min: number, max: number) => Math.min(max, Math.max(min, v));

const viewport = document.getElementById("viewport")!;
const world = document.getElementById("world")!;
const reduced = matchMedia("(prefers-reduced-motion: reduce)");

// ---------- Kamera: posisi target dikejar halus oleh posisi yang dirender ----------
const target = { x: 0, y: 0, zoom: innerWidth < 640 ? 0.7 : 1 };
const camera = { ...target };
let press = 1;
let tilt = 0;
let panning = false;
let velocity = { x: 0, y: 0 };
let last = performance.now();

function frame(now: number) {
  const dt = Math.min(48, now - last) / 16.7;
  last = now;
  const ease = reduced.matches ? 1 : 1 - Math.pow(0.78, dt);
  if (!panning && (Math.abs(velocity.x) > 0.1 || Math.abs(velocity.y) > 0.1)) {
    target.x = clamp(target.x + velocity.x * dt, -LIMIT, LIMIT);
    target.y = clamp(target.y + velocity.y * dt, -LIMIT, LIMIT);
    velocity.x *= Math.pow(0.92, dt);
    velocity.y *= Math.pow(0.92, dt);
  }
  camera.x += (target.x - camera.x) * ease;
  camera.y += (target.y - camera.y) * ease;
  camera.zoom += (target.zoom - camera.zoom) * ease;
  // efek "kertas ditekan" saat digeser
  press += ((panning && !reduced.matches ? 0.975 : 1) - press) * ease;
  tilt += ((panning && !reduced.matches ? clamp((target.x - camera.x) * 0.012, -1.2, 1.2) : 0) - tilt) * ease;

  const scale = camera.zoom * press;
  const sx = innerWidth / 2 + camera.x * scale;
  const sy = innerHeight / 2 + camera.y * scale;
  world.style.transform = `translate3d(${sx}px, ${sy}px, 0) scale(${scale}) rotate(${tilt}deg)`;
  viewport.style.backgroundPosition = `${sx}px ${sy}px`;
  requestAnimationFrame(frame);
}
requestAnimationFrame(frame);

export function flyTo(x: number, y: number) {
  velocity = { x: 0, y: 0 };
  target.x = -x;
  target.y = -y;
}
export const viewCenter = () => ({ x: -target.x, y: -target.y });

function zoomAt(clientX: number, clientY: number, next: number) {
  const zoom = clamp(next, 0.35, 2);
  const dx = clientX - innerWidth / 2;
  const dy = clientY - innerHeight / 2;
  target.x += dx / zoom - dx / target.zoom;
  target.y += dy / zoom - dy / target.zoom;
  target.zoom = zoom;
}

viewport.addEventListener("wheel", (e) => {
  e.preventDefault();
  velocity = { x: 0, y: 0 };
  if (e.ctrlKey || e.metaKey) return zoomAt(e.clientX, e.clientY, target.zoom * Math.exp(-e.deltaY * 0.006));
  const unit = e.deltaMode === 1 ? 20 : 1;
  target.x = clamp(target.x - ((e.shiftKey ? e.deltaY : e.deltaX) * unit) / target.zoom, -LIMIT, LIMIT);
  target.y = clamp(target.y - ((e.shiftKey ? 0 : e.deltaY) * unit) / target.zoom, -LIMIT, LIMIT);
}, { passive: false });

const touches = new Map<number, { x: number; y: number }>();
let pinch = 0;
let lastMove = 0;

viewport.addEventListener("pointerdown", (e) => {
  if (e.button !== 0 || (e.target as Element).closest(".item, a")) return;
  viewport.setPointerCapture(e.pointerId);
  touches.set(e.pointerId, { x: e.clientX, y: e.clientY });
  velocity = { x: 0, y: 0 };
  target.x = camera.x;
  target.y = camera.y;
  panning = true;
  viewport.classList.add("panning");
});
viewport.addEventListener("pointermove", (e) => {
  const prev = touches.get(e.pointerId);
  if (!prev) return;
  const next = { x: e.clientX, y: e.clientY };
  touches.set(e.pointerId, next);
  if (touches.size === 2) {
    const [a, b] = [...touches.values()];
    const dist = Math.hypot(a.x - b.x, a.y - b.y);
    if (pinch) zoomAt((a.x + b.x) / 2, (a.y + b.y) / 2, target.zoom * (dist / pinch));
    pinch = dist;
    return;
  }
  const dx = (next.x - prev.x) / target.zoom;
  const dy = (next.y - prev.y) / target.zoom;
  target.x = clamp(target.x + dx, -LIMIT, LIMIT);
  target.y = clamp(target.y + dy, -LIMIT, LIMIT);
  velocity = { x: dx, y: dy };
  lastMove = e.timeStamp;
});
const endPan = (e: PointerEvent) => {
  if (!touches.delete(e.pointerId)) return;
  pinch = 0;
  if (touches.size) return;
  panning = false;
  viewport.classList.remove("panning");
  if (e.timeStamp - lastMove > 80 || reduced.matches) velocity = { x: 0, y: 0 };
};
viewport.addEventListener("pointerup", endPan);
viewport.addEventListener("pointercancel", endPan);

addEventListener("keydown", (e) => {
  if (document.querySelector("dialog[open]")) return;
  const step: Record<string, [number, number]> = { ArrowLeft: [120, 0], ArrowRight: [-120, 0], ArrowUp: [0, 120], ArrowDown: [0, -120] };
  const move = step[e.key];
  if (!move) return;
  target.x = clamp(target.x + move[0], -LIMIT, LIMIT);
  target.y = clamp(target.y + move[1], -LIMIT, LIMIT);
});

// ---------- Item di kanvas ----------
const items = new Map<string, { item: Item; el: HTMLElement; added: number }>();
let trash: HTMLElement | null = null;
let canRemove: (item: Item) => boolean = () => false;
let topZ = 1;
let draggingId: string | null = null;

// Muncul dengan animasi pop setiap kali masuk layar
const observer = new IntersectionObserver(
  (entries) => entries.forEach((entry) => entry.target.parentElement!.classList.toggle("seen", entry.isIntersecting)),
  { rootMargin: "-10px" },
);

function place(el: HTMLElement, item: Item) {
  el.style.transform = `translate(${item.x}px, ${item.y}px)`;
  el.style.zIndex = String(item.z % 1_000_000);
}

function content(item: Item): Node | null {
  if (item.type === "letter") return envelope(item.data);
  if (item.data.sticker) {
    const svg = stickerSvg(item.data.sticker, item.data.color);
    if (!svg) return null;
    const span = h("span", { class: "svg" });
    span.innerHTML = svg;
    return span;
  }
  return isSafeImage(item.data.image) ? h("img", { src: item.data.image, alt: item.type === "drawing" ? "Gambar" : "Stiker", draggable: "false" }) : null;
}

const order = () => Date.now() % 1_000_000;

export function upsert(item: Item) {
  topZ = Math.max(topZ, item.z);
  const existing = items.get(item.id);
  if (existing) {
    if (draggingId === item.id) return;
    Object.assign(existing.item, item);
    place(existing.el, existing.item);
    return;
  }
  const node = content(item);
  if (!node) return;
  const label = { letter: `Surat dari ${item.data.from || "seseorang"}, tekan Enter untuk membuka`, drawing: "Gambar", sticker: "Stiker" }[item.type];
  const art = h("div", { class: "art" }, node);
  const el = h(
    "div",
    { class: `item item-${item.type}`, tabindex: 0, role: "button", "aria-label": label, style: `--w:${clamp(item.w, 40, MAX_WIDTH[item.type])}px;--rot:${clamp(item.rot, -30, 30)}deg` },
    h("div", { class: "pop" }, art),
  );
  const record = { item, el, added: Date.now() };
  items.set(item.id, record);
  place(el, item);
  makeDraggable(record);
  world.append(el);
  observer.observe(el.firstElementChild!);
}

function save(item: Item) {
  store.move(item).catch((error) => {
    console.error(error);
    toast("Posisi gagal disimpan");
  });
}

function drop(id: string) {
  const record = items.get(id);
  if (!record) return;
  observer.unobserve(record.el.firstElementChild!);
  record.el.remove();
  items.delete(id);
}

function confirmRemove(item: Item) {
  const { body, close } = modal("Hapus kiriman", "share-modal");
  const yes = h("button", { type: "button", class: "btn dark" }, "Ya, hapus");
  yes.addEventListener("click", async () => {
    yes.disabled = true;
    yes.textContent = "Menghapus…";
    try {
      await store.remove(item);
      drop(item.id);
      close();
      toast("Kiriman dihapus");
    } catch (error) {
      console.error(error);
      toast("Gagal menghapus");
      close();
    }
  });
  const what = { letter: `surat dari ${item.data.from || "seseorang"}`, drawing: "gambar ini", sticker: "stiker ini" }[item.type];
  body.append(
    h("h2", {}, `Hapus ${what}?`),
    h("p", { class: "muted" }, "Tidak bisa dikembalikan."),
    h("div", { class: "actions" }, h("button", { type: "button", class: "btn", onclick: close }, "Batal"), yes),
  );
}

/** Area buang muncul saat menyeret item yang boleh dihapus (pemilik: semua, pengunjung: miliknya). */
export function enableModeration(allowed: (item: Item) => boolean) {
  canRemove = allowed;
  trash = h("div", { id: "trash", "aria-hidden": "true" }, icon("trash"), h("span", {}, "Seret ke sini untuk menghapus"));
  document.body.append(trash);
}

const overTrash = (x: number, y: number) => {
  if (!trash) return false;
  const r = trash.getBoundingClientRect();
  return x > r.left - 20 && x < r.right + 20 && y > r.top - 30 && y < r.bottom + 30;
};

/** Klik tanpa menyeret: surat dibuka. */
function activate(item: Item) {
  if (item.type === "letter") openLetter(item.data);
}

function makeDraggable({ item, el }: { item: Item; el: HTMLElement }) {
  el.addEventListener("pointerdown", (e) => {
    if (e.button !== 0 || draggingId) return;
    e.preventDefault();
    el.setPointerCapture(e.pointerId);
    draggingId = item.id;
    void playPop(); // sekali saat diangkat (klik maupun mulai seret), tidak selama digeser
    velocity = { x: 0, y: 0 };
    const start = { x: e.clientX, y: e.clientY };
    // offset kursor terhadap item dalam koordinat dunia
    const world0 = { x: (e.clientX - innerWidth / 2) / camera.zoom - camera.x - item.x, y: (e.clientY - innerHeight / 2) / camera.zoom - camera.y - item.y };
    let moved = false;
    let lastX = e.clientX;
    let pointer = { ...start };
    let raf = 0;
    const home = { x: item.x, y: item.y };
    el.classList.add("held");

    const follow = () => {
      if (moved) {
        // geser kanvas otomatis kalau item dibawa ke tepi layar
        const edge = 60;
        if (pointer.x < edge) target.x += 7;
        if (pointer.x > innerWidth - edge) target.x -= 7;
        if (pointer.y < edge && !(canRemove(item) && overTrash(pointer.x, pointer.y))) target.y += 7;
        if (pointer.y > innerHeight - edge - 70) target.y -= 7;
        target.x = clamp(target.x, -LIMIT, LIMIT);
        target.y = clamp(target.y, -LIMIT, LIMIT);
        item.x = (pointer.x - innerWidth / 2) / camera.zoom - camera.x - world0.x;
        item.y = (pointer.y - innerHeight / 2) / camera.zoom - camera.y - world0.y;
        el.style.transform = `translate(${item.x}px, ${item.y}px)`;
      }
      raf = requestAnimationFrame(follow);
    };
    raf = requestAnimationFrame(follow);

    const move = (ev: PointerEvent) => {
      if (ev.pointerId !== e.pointerId) return;
      pointer = { x: ev.clientX, y: ev.clientY };
      if (!moved && Math.hypot(ev.clientX - start.x, ev.clientY - start.y) > (ev.pointerType === "touch" ? 12 : 5)) {
        moved = true;
        el.style.zIndex = "1000001";
        el.classList.add("lifted");
        if (canRemove(item)) trash?.classList.add("show");
      }
      if (moved) el.style.setProperty("--sway", `${clamp((ev.clientX - lastX) * 0.8, -10, 10)}deg`);
      lastX = ev.clientX;
      const over = moved && canRemove(item) && overTrash(ev.clientX, ev.clientY);
      trash?.classList.toggle("over", over);
      el.classList.toggle("trashing", over);
    };
    const up = (ev: PointerEvent) => {
      if (ev.pointerId !== e.pointerId) return;
      cancelAnimationFrame(raf);
      el.removeEventListener("pointermove", move);
      el.removeEventListener("pointerup", up);
      el.removeEventListener("pointercancel", up);
      draggingId = null;
      el.classList.remove("held", "lifted", "trashing");
      trash?.classList.remove("show", "over");
      el.style.removeProperty("--sway");
      if (moved && ev.type === "pointerup") void playPop(); // bunyi saat dilepas
      if (moved && ev.type === "pointerup" && canRemove(item) && overTrash(ev.clientX, ev.clientY)) {
        // kembalikan ke tempat semula sambil menunggu konfirmasi
        Object.assign(item, home);
        place(el, item);
        confirmRemove(item);
      } else if (moved) {
        item.x = clamp(item.x, -LIMIT, LIMIT);
        item.y = clamp(item.y, -LIMIT, LIMIT);
        item.z = topZ = Math.min(1_000_000, Math.max(topZ + 1, order()));
        place(el, item);
        el.classList.add("settle");
        setTimeout(() => el.classList.remove("settle"), 400);
        save(item);
      } else if (ev.type === "pointerup") {
        activate(item);
      }
    };
    el.addEventListener("pointermove", move);
    el.addEventListener("pointerup", up);
    el.addEventListener("pointercancel", up);
  });

  el.addEventListener("keydown", (e) => {
    if (canRemove(item) && (e.key === "Delete" || e.key === "Backspace")) {
      e.preventDefault();
      return confirmRemove(item);
    }
    if ((e.key === "Enter" || e.key === " ") && !e.repeat) {
      e.preventDefault();
      void playPop();
      activate(item);
    }
  });
  el.addEventListener("focus", () => {
    if (el.matches(":focus-visible")) flyTo(item.x, item.y);
  });
}

/** Cari tempat kosong terdekat dari tengah layar, di luar polaroid. */
function freeSpot(w: number) {
  const c = viewCenter();
  for (let i = 0; i < 200; i++) {
    const a = i * 2.4;
    const r = 40 + i * 14;
    const x = c.x + Math.cos(a) * r * 1.3;
    const y = c.y + Math.sin(a) * r * 0.8;
    const hero = world.querySelector<HTMLElement>(".hero");
    const onPolaroid = Math.abs(x) < (hero?.offsetWidth ?? 360) / 2 + w / 2 && Math.abs(y) < (hero?.offsetHeight ?? 500) / 2 + w / 2;
    if (!onPolaroid && [...items.values()].every(({ item }) => Math.hypot(item.x - x, item.y - y) > (item.w + w) / 2)) return { x, y };
  }
  return { x: c.x + 300, y: c.y };
}

export async function addItem(type: Item["type"], data: Record<string, string>, w: number): Promise<boolean> {
  const spot = freeSpot(w);
  const item: Item = {
    id: uuid(),
    type,
    x: clamp(spot.x, -LIMIT, LIMIT),
    y: clamp(spot.y, -LIMIT, LIMIT),
    rot: Math.round(Math.random() * 16 - 8),
    w: Math.round(w),
    z: (topZ = Math.min(1_000_000, Math.max(topZ + 1, order()))),
    data,
  };
  try {
    upsert(await store.add(item));
  } catch (error) {
    console.error(error);
    toast(String((error as { message?: string }).message).includes("ITEM_LIMIT") ? "Kanvas ini sudah penuh" : "Gagal mengirim. Coba lagi ya.");
    return false;
  }
  // hanya geser kamera kalau tempatnya di luar layar
  const dx = Math.abs(item.x + target.x) * target.zoom;
  const dy = Math.abs(item.y + target.y) * target.zoom;
  if (dx > innerWidth / 2 - 90 || dy > innerHeight / 2 - 140) flyTo(item.x, item.y);
  toast("Tertempel! Seret untuk memindahkannya.");
  return true;
}

export function goHome() {
  flyTo(0, 0);
  target.zoom = innerWidth < 640 ? 0.7 : 1;
}

/** Rapikan melingkari foto. Hanya tampilan di perangkat ini, tidak disimpan. */
export function tidy() {
  const list = [...items.values()].sort((a, b) => a.item.type.localeCompare(b.item.type));
  let ring = 0;
  let index = 0;
  while (index < list.length) {
    const rx = 400 + ring * 240;
    const ry = 360 + ring * 210;
    const count = Math.min(list.length - index, 10 + ring * 6);
    for (let i = 0; i < count; i++, index++) {
      const { item, el } = list[index];
      const a = (i / count) * Math.PI * 2 + ring * 0.3;
      item.x = Math.cos(a) * rx;
      item.y = Math.sin(a) * ry;
      el.classList.add("gliding");
      place(el, item);
      store.hold?.(item); // pengunjung: jangan dikembalikan saat ada kiriman baru
      setTimeout(() => el.classList.remove("gliding"), 700);
    }
    ring++;
  }
  goHome();
}

export async function mountBoard(source: Store) {
  store = source;
  const list = await store.list();
  list.forEach(upsert);
  store.subscribe((all, requestedAt) => {
    const alive = new Set(all.map((i) => i.id));
    // buang yang sudah dihapus; item yang baru ditambahkan setelah permintaan dibiarkan
    for (const [id, record] of items) if (!alive.has(id) && record.added < requestedAt) drop(id);
    all.forEach(upsert);
  });
}
