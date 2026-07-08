// Client-side wishlist / saved items (persisted in localStorage).
// The backend has no saved-items model, so we keep this purely on-device and
// broadcast a "wishlist:changed" event so any mounted UI (heart icons, the
// wishlist page) can react instantly.

export interface WishItem {
  id: string;
  kind: "service" | "vendor";
  name: string;
  price?: number | null;
  rating?: number | null;
  city?: string | null;
  image?: string | null;
  savedAt: number;
}

const KEY = "wishlist";
const EVENT = "wishlist:changed";

function read(): WishItem[] {
  try {
    const raw = localStorage.getItem(KEY);
    return raw ? (JSON.parse(raw) as WishItem[]) : [];
  } catch {
    return [];
  }
}

function write(items: WishItem[]): void {
  localStorage.setItem(KEY, JSON.stringify(items));
  window.dispatchEvent(new CustomEvent(EVENT));
}

export const wishlist = {
  all: read,
  has: (id: string): boolean => read().some((i) => i.id === id),
  count: (): number => read().length,
  add: (item: Omit<WishItem, "savedAt">): void => {
    const items = read();
    if (items.some((i) => i.id === item.id)) return;
    write([{ ...item, savedAt: Date.now() }, ...items]);
  },
  remove: (id: string): void => {
    write(read().filter((i) => i.id !== id));
  },
  toggle: (item: Omit<WishItem, "savedAt">): boolean => {
    const items = read();
    if (items.some((i) => i.id === item.id)) {
      write(items.filter((i) => i.id !== item.id));
      return false;
    }
    write([{ ...item, savedAt: Date.now() }, ...items]);
    return true;
  },
  clear: (): void => write([]),
  subscribe: (cb: () => void): (() => void) => {
    const handler = () => cb();
    window.addEventListener(EVENT, handler);
    window.addEventListener("storage", handler);
    return () => {
      window.removeEventListener(EVENT, handler);
      window.removeEventListener("storage", handler);
    };
  },
};

export const WISHLIST_EVENT = EVENT;
