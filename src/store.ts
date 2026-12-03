import type { RealtimeChannel, SupabaseClient } from "@supabase/supabase-js";

export type ItemType = "letter" | "drawing" | "sticker";

export interface Item {
  id: string;
  type: ItemType;
  x: number;
  y: number;
  rot: number;
  w: number;
  z: number;
  data: Record<string, string>;
}

export interface Store {
  mode: "demo" | "supabase";
  list(): Promise<Item[]>;
  add(item: Item): Promise<Item>;
  move(item: Item): Promise<void>;
  subscribe(onChange: (item: Item) => void): void;
}

const url = import.meta.env.VITE_SUPABASE_URL as string | undefined;
const key = import.meta.env.VITE_SUPABASE_PUBLISHABLE_KEY as string | undefined;
const BUCKET = "kado";

/** Hanya izinkan gambar buatan app sendiri (data URL atau bucket project ini). */
export function isSafeImage(src: unknown): src is string {
  if (typeof src !== "string") return false;
  if (/^data:image\/(png|webp|jpeg);base64,/.test(src)) return true;
  return Boolean(url) && src.startsWith(`${url!.replace(/\/$/, "")}/storage/v1/object/public/${BUCKET}/`);
}

function localStore(): Store {
  const db = new Promise<IDBDatabase>((resolve, reject) => {
    const request = indexedDB.open("kado-kanvas", 1);
    request.onupgradeneeded = () => request.result.createObjectStore("items", { keyPath: "id" });
    request.onsuccess = () => resolve(request.result);
    request.onerror = () => reject(request.error);
  });
  const run = async <T>(mode: IDBTransactionMode, fn: (s: IDBObjectStore) => IDBRequest<T>) => {
    const tx = (await db).transaction("items", mode);
    const request = fn(tx.objectStore("items"));
    return new Promise<T>((resolve, reject) => {
      tx.oncomplete = () => resolve(request.result);
      tx.onerror = tx.onabort = () => reject(tx.error);
    });
  };
  return {
    mode: "demo",
    list: () => run<Item[]>("readonly", (s) => s.getAll()),
    add: async (item) => (await run("readwrite", (s) => s.put(item)), item),
    move: async (item) => void (await run("readwrite", (s) => s.put(item))),
    subscribe: () => {},
  };
}

function supabaseStore(): Store {
  let client: Promise<SupabaseClient> | undefined;
  const sb = () => (client ??= import("@supabase/supabase-js").then((m) => m.createClient(url!, key!)));
  let channel: RealtimeChannel | undefined;

  return {
    mode: "supabase",
    async list() {
      const { data, error } = await (await sb()).from("items").select("id,type,x,y,rot,w,z,data").order("created_at").limit(1000);
      if (error) throw error;
      return data as Item[];
    },
    async add(item) {
      const supabase = await sb();
      const data = { ...item.data };
      if (data.image?.startsWith("data:")) {
        const blob = await (await fetch(data.image)).blob();
        const path = `${item.id}.${blob.type.split("/")[1]}`;
        const upload = await supabase.storage.from(BUCKET).upload(path, blob, { contentType: blob.type });
        if (upload.error) throw upload.error;
        data.image = supabase.storage.from(BUCKET).getPublicUrl(path).data.publicUrl;
      }
      const saved = { ...item, data };
      const { error } = await supabase.from("items").insert(saved);
      if (error) throw error;
      return saved;
    },
    async move({ id, x, y, z }) {
      const { error } = await (await sb()).from("items").update({ x, y, z }).eq("id", id);
      if (error) throw error;
    },
    subscribe(onChange) {
      void sb().then((supabase) => {
        channel ??= supabase
          .channel("items")
          .on("postgres_changes", { event: "*", schema: "public", table: "items" }, (payload) => {
            if (payload.eventType !== "DELETE") onChange(payload.new as Item);
          })
          .subscribe();
      });
    },
  };
}

export const store: Store = url && key ? supabaseStore() : localStore();
