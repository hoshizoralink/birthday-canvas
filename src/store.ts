import type { RealtimeChannel } from "@supabase/supabase-js";
import { BUCKET, online, sb, uploadImage } from "./backend";
import { run } from "./idb";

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
  list(): Promise<Item[]>;
  add(item: Item, token?: string): Promise<Item>;
  move(item: Item): Promise<void>;
  remove(item: Item, token?: string): Promise<void>;
  /** Hanya mode pengunjung: ingat posisi di perangkat ini. */
  hold?(item: Item): void;
  /** Dipanggil dengan seluruh isi terbaru setiap ada perubahan dari perangkat lain. */
  subscribe(onSync: (items: Item[], requestedAt: number) => void): void;
}

type LocalItem = Item & { page?: string };

export function localStore(page: string, seed: Item[] = []): Store {
  const put = (item: Item) => run("items", "readwrite", (s) => s.put({ ...item, page }));
  return {
    async list() {
      const all = (await run<LocalItem[]>("items", "readonly", (s) => s.getAll())).filter((i) => i.page === page);
      // data contoh: posisi yang pernah digeser pengunjung tetap dipakai
      return [...seed.filter((s) => !all.some((i) => i.id === s.id)), ...all];
    },
    add: async (item) => (await put(item), item),
    move: async (item) => void (await put(item)),
    remove: async (item) => void (await run("items", "readwrite", (s) => s.delete(item.id))),
    subscribe: () => {},
  };
}

function remoteStore(slug: string, pageId: string): Store {
  let channel: RealtimeChannel | undefined;
  // Sinyal saja, tanpa isi: penerima mengambil ulang data dari database
  const ping = () => void channel?.send({ type: "broadcast", event: "changed", payload: {} });
  const list = async () => {
    const { data, error } = await (await sb()).rpc("get_items", { p_slug: slug });
    if (error) throw error;
    return data as Item[];
  };
  return {
    list,
    async add(item, token) {
      const data = { ...item.data };
      if (data.image?.startsWith("data:")) data.image = await uploadImage(`items/${pageId}`, data.image);
      const { error } = await (await sb()).rpc("add_item", {
        p_slug: slug, p_id: item.id, p_type: item.type, p_x: item.x, p_y: item.y, p_rot: item.rot, p_w: item.w, p_z: item.z, p_data: data, p_token: token ?? null,
      });
      if (error) throw error;
      ping();
      return { ...item, data };
    },
    async move({ id, x, y, z }) {
      const { error } = await (await sb()).rpc("move_item", { p_slug: slug, p_id: id, p_x: x, p_y: y, p_z: z });
      if (error) throw error;
      ping();
    },
    async remove(item, token) {
      const supabase = await sb();
      const { error } = await supabase.rpc("delete_item", { p_slug: slug, p_id: item.id, p_token: token ?? null });
      if (error) throw error;
      // file gambarnya ikut dibuang; kegagalan di sini tidak membatalkan penghapusan
      const path = item.data.image?.split(`/object/public/${BUCKET}/`)[1];
      if (path?.startsWith(`items/${pageId}/`)) {
        const removed = await supabase.storage.from(BUCKET).remove([path]);
        if (removed.error) console.error(removed.error);
      }
      ping();
    },
    subscribe(onSync) {
      let timer = 0;
      void sb().then((supabase) => {
        channel = supabase
          .channel(`page:${pageId}`)
          .on("broadcast", { event: "changed" }, () => {
            clearTimeout(timer);
            timer = window.setTimeout(() => {
              const requestedAt = Date.now();
              list().then((all) => onSync(all, requestedAt), console.error);
            }, 600);
          })
          .subscribe();
      });
    },
  };
}

export const pageStore = (page: { id: string; slug: string }): Store =>
  online ? remoteStore(page.slug, page.id) : localStore(page.id);
