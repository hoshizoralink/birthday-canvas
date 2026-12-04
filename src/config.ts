export const PHOTO_STYLES = {
  polaroid: ["Polaroid", 1],
  strip: ["Strip 3 foto", 3],
  plain: ["Foto polos", 1],
  cutout: ["Tanpa background", 1],
  stack: ["Tumpukan", 3],
} as const;
export type PhotoStyle = keyof typeof PHOTO_STYLES;

export interface PageConfig {
  name: string;
  title: string;
  subtitle: string;
  caption: string;
  photoStyle: PhotoStyle;
  photos: string[];
}

/** Isi awal form halaman baru di dashboard. */
export const DEFAULTS: PageConfig = {
  name: "",
  title: "Selamat Ulang Tahun!",
  subtitle: "Tulis surat, gambar sesuatu, atau tempel stiker.",
  caption: "hari spesialmu ♡",
  photoStyle: "polaroid",
  photos: [],
};

export const SITE_NAME = "Birthday Canvas";
/** Foto polaroid di homepage, diambil dari folder public/. */
export const HOME_PHOTO = "hanni.jpg";
