// Client-side "compare" tray (max 3 services), persisted in localStorage and
// broadcast via a custom event so the compare bar / buttons stay in sync.

export interface CompareItem {
  id: string;
  name: string;
  price?: number | null;
  rating?: number | null;
  reviewCount?: number | null;
  city?: string | null;
  image?: string | null;
  category?: string | null;
  featured?: boolean;
}

const KEY = "compare";
const EVENT = "compare:changed";
export const COMPARE_MAX = 3;

function read(): CompareItem[] {
  try {
    const raw = localStorage.getItem(KEY);
    return raw ? (JSON.parse(raw) as CompareItem[]) : [];
  } catch {
    return [];
  }
}
function write(items: CompareItem[]): void {
  localStorage.setItem(KEY, JSON.stringify(items));
  window.dispatchEvent(new CustomEvent(EVENT));
}

export const compare = {
  all: read,
  has: (id: string): boolean => read().some((i) => i.id === id),
  count: (): number => read().length,
  /** Returns true if added, false if removed; ignores adds beyond COMPARE_MAX. */
  toggle: (item: CompareItem): boolean => {
    const items = read();
    if (items.some((i) => i.id === item.id)) {
      write(items.filter((i) => i.id !== item.id));
      return false;
    }
    if (items.length >= COMPARE_MAX) return false;
    write([...items, item]);
    return true;
  },
  remove: (id: string) => write(read().filter((i) => i.id !== id)),
  clear: () => write([]),
  subscribe: (cb: () => void): (() => void) => {
    const h = () => cb();
    window.addEventListener(EVENT, h);
    window.addEventListener("storage", h);
    return () => {
      window.removeEventListener(EVENT, h);
      window.removeEventListener("storage", h);
    };
  },
};
