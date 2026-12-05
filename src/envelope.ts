import { h } from "./ui";

export const PAPERS = {
  garis: "Bergaris",
  kotak: "Kotak-kotak",
  kraft: "Kraft",
  pink: "Pink hati",
  langit: "Langit malam",
  vintage: "Vintage",
} as const;

export const FONTS = {
  tangan: "Tulisan tangan",
  santai: "Santai",
  ketik: "Mesin ketik",
} as const;

export const ENVELOPES = {
  krem: ["#f3e2bd", "Krem"],
  merah: ["#e5646a", "Merah"],
  pink: ["#f6a8c1", "Pink"],
  biru: ["#8fb8ea", "Biru"],
  hijau: ["#a8cf9a", "Hijau"],
  ungu: ["#bda9e6", "Ungu"],
  putih: ["#ffffff", "Putih"],
} as const;

// Ikon segel orisinal, viewBox 24x24
export const SEALS = {
  hati: ["#c0343f", "Hati", "M12 20C5 15 3 11.500 4.500 8.500C6 5.500 10 5.500 12 9C14 5.500 18 5.500 19.500 8.500C21 11.500 19 15 12 20Z"],
  bintang: ["#d99a1e", "Bintang", "M12 3.500l2.500 5.400 5.900.7-4.400 4 1.200 5.900L12 16.500l-5.200 3 1.200-5.900-4.400-4 5.900-.7z"],
  bunga: ["#7a52b3", "Bunga", "M12 4a3.500 3.500 0 0 1 3.300 4.700a3.500 3.500 0 1 1-1.300 6.600a3.500 3.500 0 1 1-4 0a3.500 3.500 0 1 1-1.300-6.600A3.500 3.500 0 0 1 12 4Z"],
  bulan: ["#2f4b7c", "Bulan", "M15 4a8.500 8.500 0 1 0 5 13A7 7 0 0 1 15 4Z"],
  kue: ["#b85c7a", "Kue", "M11 3h2v5h-2zM6 9h12a1 1 0 0 1 1 1v3q-2 2-3.500 0q-1.700 2-3.500 0q-1.800 2-3.500 0Q7 15 5 13v-3a1 1 0 0 1 1-1zM5 15q2 1.500 3.500 0q1.700 2 3.500 0q1.800 2 3.500 0q1.500 1.500 3.500 0v5H5z"],
  daun: ["#3f7d4e", "Daun", "M5 19C4 10 10 4 20 4c0 10-6 16-15 15zm1-1l9-9-1-1-9 9z"],
} as const;

export type SealId = keyof typeof SEALS;
export type EnvelopeId = keyof typeof ENVELOPES;
export type PaperId = keyof typeof PAPERS;
export type FontId = keyof typeof FONTS;

export const pick = <T extends object>(table: T, id: string | undefined): keyof T =>
  (id && Object.hasOwn(table, id) ? id : Object.keys(table)[0]) as keyof T;

export function seal(id: string) {
  const [color, , path] = SEALS[pick(SEALS, id)];
  const el = h("span", { class: "seal", style: `--seal:${color}` });
  el.innerHTML = `<svg viewBox="0 0 24 24" aria-hidden="true"><path d="${path}"/></svg>`;
  return el;
}

export function envelope(data: Record<string, string>, paper?: Node) {
  const id = pick(ENVELOPES, data.envelope);
  const [color] = ENVELOPES[id];
  return h(
    "div",
    { class: `envelope env-${id}`, style: `--env:${color}` },
    h("div", { class: "env-back" }),
    paper ?? null,
    h("div", { class: "env-front" }),
    h("div", { class: "env-flap" }),
    seal(data.seal),
    h("span", { class: "env-from" }, `dari ${data.from || "seseorang"}`),
  );
}

export function paperSheet(data: Record<string, string>) {
  return h(
    "article",
    { class: `paper paper-${pick(PAPERS, data.paper)} font-${pick(FONTS, data.font)}` },
    h("p", { class: "paper-text" }, data.text ?? ""),
    h("p", { class: "paper-from" }, `— ${data.from || "seseorang"}`),
  );
}
