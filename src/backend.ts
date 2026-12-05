import { uuid } from "./uuid";
import type { SupabaseClient } from "@supabase/supabase-js";

const url = import.meta.env.VITE_SUPABASE_URL as string | undefined;
const key = import.meta.env.VITE_SUPABASE_PUBLISHABLE_KEY as string | undefined;
export const BUCKET = "kado";
export const online = Boolean(url && key);

let client: Promise<SupabaseClient> | undefined;
export const sb = () => (client ??= import("@supabase/supabase-js").then((m) => m.createClient(url!, key!)));

/** Hanya gambar buatan app sendiri: data URL atau file di bucket project ini. */
export function isSafeImage(src: unknown): src is string {
  if (typeof src !== "string") return false;
  if (/^data:image\/(png|webp|jpeg);base64,/.test(src)) return true;
  return Boolean(url) && src.startsWith(`${url!.replace(/\/$/, "")}/storage/v1/object/public/${BUCKET}/`);
}

/** Buang file lama milik sendiri. Kegagalan tidak membatalkan aksi utamanya. */
export async function removeImages(urls: string[], folder: string) {
  const paths = urls
    .map((url) => url.split(`/object/public/${BUCKET}/`)[1])
    .filter((path): path is string => Boolean(path?.startsWith(`${folder}/`)));
  if (!paths.length) return;
  const { error } = await (await sb()).storage.from(BUCKET).remove(paths);
  if (error) console.error(error);
}

export async function uploadImage(folder: string, dataUrl: string) {
  const blob = await (await fetch(dataUrl)).blob();
  const path = `${folder}/${uuid()}.${blob.type.split("/")[1]}`;
  const supabase = await sb();
  const { error } = await supabase.storage.from(BUCKET).upload(path, blob, { contentType: blob.type, cacheControl: "31536000" });
  if (error) throw error;
  return supabase.storage.from(BUCKET).getPublicUrl(path).data.publicUrl;
}
