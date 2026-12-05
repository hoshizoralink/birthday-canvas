import { uuid } from "./uuid";
import { isSafeImage, online, removeImages, sb, uploadImage } from "./backend";
import { PHOTO_STYLES, type PageConfig, type PhotoStyle } from "./config";
import { run } from "./idb";

export interface Page extends PageConfig {
  id: string;
  slug: string;
}
interface Row extends Omit<Page, "photoStyle"> {
  photo_style: string;
  owner?: string;
}

export const MAX_PAGES = 2; // cermin dari default di database
export const SLUG_RE = /^[a-z0-9]+(-[a-z0-9]+)*$/;
export const slugify = (text: string) =>
  text.toLowerCase().normalize("NFKD").replace(/[̀-ͯ]/g, "").replace(/[^a-z0-9]+/g, "-").replace(/^-+|-+$/g, "").slice(0, 40).replace(/-+$/, "");

const fromRow = ({ photo_style, photos, owner: _, ...row }: Row): Page => ({
  ...row,
  photoStyle: Object.hasOwn(PHOTO_STYLES, photo_style) ? (photo_style as PhotoStyle) : "polaroid",
  photos: (photos ?? []).filter(isSafeImage),
});
const toRow = (c: PageConfig) => ({
  name: c.name, title: c.title, subtitle: c.subtitle, caption: c.caption, photo_style: c.photoStyle, photos: c.photos,
});

const localRows = () => run<Row[]>("pages", "readonly", (s) => s.getAll());

export async function getPage(slug: string): Promise<Page | null> {
  if (!online) {
    const row = (await localRows()).find((r) => r.slug === slug);
    return row ? fromRow(row) : null;
  }
  const { data, error } = await (await sb()).rpc("get_page", { p_slug: slug });
  if (error) throw error;
  return data?.[0] ? fromRow(data[0] as Row) : null;
}

export async function myPages(userId: string): Promise<Page[]> {
  if (!online) return (await localRows()).filter((r) => r.owner === userId).map(fromRow);
  const { data, error } = await (await sb()).from("pages").select("id,slug,name,title,subtitle,caption,photo_style,photos").order("created_at");
  if (error) throw error;
  return (data as Row[]).map(fromRow);
}

/** Buat halaman baru (tanpa id) atau perbarui yang sudah ada. */
export async function savePage(userId: string, config: PageConfig, slug: string, id?: string): Promise<Page> {
  const photos: string[] = [];
  for (const photo of config.photos.slice(0, PHOTO_STYLES[config.photoStyle][1])) {
    photos.push(online && photo.startsWith("data:") ? await uploadImage(`pages/${userId}`, photo) : photo);
  }
  const row = toRow({ ...config, photos });

  if (!online) {
    const all = await localRows();
    if (!id && all.some((r) => r.slug === slug)) throw new Error("SLUG_TAKEN");
    if (!id && all.filter((r) => r.owner === userId).length >= MAX_PAGES) throw new Error("PAGE_LIMIT");
    const saved: Row = { ...row, id: id ?? uuid(), slug, owner: userId };
    await run("pages", "readwrite", (s) => s.put(saved));
    return fromRow(saved);
  }
  const before = id ? await photosOf(id) : [];
  const table = (await sb()).from("pages");
  const query = id ? table.update(row).eq("id", id) : table.insert({ ...row, slug });
  const { data, error } = await query.select("id,slug,name,title,subtitle,caption,photo_style,photos").single();
  if (error) throw new Error(error.code === "23505" ? "SLUG_TAKEN" : error.message);
  await dropUnused(userId, before);
  return fromRow(data as Row);
}

async function photosOf(id: string): Promise<string[]> {
  const { data, error } = await (await sb()).from("pages").select("photos").eq("id", id).single();
  if (error) throw error;
  return data.photos ?? [];
}

/** Hapus foto yang tidak lagi dipakai halaman mana pun milik user ini. */
async function dropUnused(userId: string, candidates: string[]) {
  if (!candidates.length) return;
  try {
    const used = new Set((await myPages(userId)).flatMap((page) => page.photos));
    await removeImages(candidates.filter((url) => !used.has(url)), `pages/${userId}`);
  } catch (error) {
    console.error(error);
  }
}

export async function deletePage(id: string) {
  if (!online) return void (await run("pages", "readwrite", (s) => s.delete(id)));
  const supabase = await sb();
  const before = await photosOf(id);
  const { data, error } = await supabase.from("pages").delete().eq("id", id).select("owner").single();
  if (error) throw error;
  await dropUnused(data.owner, before);
}
