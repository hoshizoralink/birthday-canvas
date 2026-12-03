import type { Item } from "./store";

const sticker = (id: string, name: string, x: number, y: number, w = 110, rot = 0): Item => ({ id: `seed-${id}`, type: "sticker", x, y, rot, w, z: 1, data: { sticker: name } });
const letter = (id: string, from: string, text: string, envelope: string, seal: string, x: number, y: number, rot: number): Item => ({
  id: `seed-${id}`, type: "letter", x, y, rot, w: 160, z: 2,
  data: { from, text, envelope, seal, paper: "garis", font: "tangan" },
});

/** Isi contoh kanvas homepage. */
export const DEMO_ITEMS: Item[] = [
  letter("a", "Dina", "Selamat ulang tahun! Ini contoh surat. Coba tulis punyamu.", "pink", "hati", -420, -150, -7),
  letter("b", "Raka", "Semoga tahun ini penuh hal baik. Traktirannya ditunggu!", "biru", "bintang", 410, 120, 6),
  sticker("1", "party-popper", 380, -190, 120, 10),
  sticker("2", "crown", -330, 170, 100, -12),
  sticker("3", "heart-cat", -560, 60, 120, 5),
  sticker("4", "burger", 560, -60, 100, -6),
  sticker("5", "book-stack", 250, 300, 100, 4),
  sticker("6", "crayon-box", -220, -330, 100, -8),
];
