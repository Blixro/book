// The app uses a single LIGHT theme (the design is light-only). Dark mode is
// intentionally disabled: we clear any previously stored "dark" preference and
// guarantee the `dark` class is never applied to <html>.

export type Theme = "light";

const KEY = "theme";

export function getStoredTheme(): Theme {
  return "light";
}

export function applyTheme(_theme: Theme = "light"): void {
  try {
    localStorage.setItem(KEY, "light");
  } catch {
    /* ignore */
  }
  document.documentElement.classList.remove("dark");
}

/** Call once on app start. Forces the light theme and removes any stale dark
 *  preference left over from older builds that shipped a dark toggle. */
export function initTheme(): void {
  try {
    localStorage.removeItem(KEY);
  } catch {
    /* ignore */
  }
  document.documentElement.classList.remove("dark");
}
