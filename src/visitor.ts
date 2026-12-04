// Mode pengunjung: susunan disimpan di perangkat sendiri, hapus hanya kiriman sendiri.
import type { Item, Store } from "./store";
import { uuid } from "./uuid";

type Position = Pick<Item, "x" | "y" | "z">;

function saved<T>(key: string): [Record<string, T>, () => void] {
  let data: Record<string, T> = {};
  try {
    data = JSON.parse(localStorage.getItem(key) ?? "{}") ?? {};
  } catch {
    // penyimpanan diblokir atau rusak: cukup di memori
  }
  return [
    data,
    () => {
      try {
        localStorage.setItem(key, JSON.stringify(data));
      } catch {
        // abaikan
      }
    },
  ];
}

export function asVisitor(base: Store, pageId: string) {
  const [positions, savePositions] = saved<Position>(`bc-pos:${pageId}`);
  const [tokens, saveTokens] = saved<string>(`bc-mine:${pageId}`);
  const arrange = (items: Item[]) => items.map((item) => ({ ...item, ...positions[item.id] }));
  const keep = ({ id, x, y, z }: Item) => {
    positions[id] = { x, y, z };
    savePositions();
  };

  const store: Store = {
    list: async () => arrange(await base.list()),
    async add(item) {
      const token = uuid();
      const added = await base.add(item, token);
      tokens[added.id] = token;
      saveTokens();
      return added;
    },
    move: async (item) => keep(item),
    hold: keep,
    async remove(item) {
      await base.remove(item, tokens[item.id]);
      delete tokens[item.id];
      delete positions[item.id];
      saveTokens();
      savePositions();
    },
    subscribe: (onSync) => base.subscribe((items, requestedAt) => onSync(arrange(items), requestedAt)),
  };
  return { store, canRemove: (item: Item) => Object.hasOwn(tokens, item.id) };
}
