export const ACCENTS = ['yellow', 'blue', 'green'] as const;
export type Accent = (typeof ACCENTS)[number];
export type Theme = 'dark' | 'light';

const root = document.documentElement;

export const reducedMotion = () => matchMedia('(prefers-reduced-motion: reduce)').matches;
export const currentTheme = () => root.dataset.theme as Theme;
export const otherTheme = (): Theme => (currentTheme() === 'dark' ? 'light' : 'dark');

/** Reads a design value, for canvas drawings that cannot use CSS variables. */
export const designValue = (name: string) => getComputedStyle(root).getPropertyValue(name).trim();

// Storage can be blocked, for example in private browsing. The choice then lasts for this visit only.
function remember(key: string, value: string) {
  try {
    localStorage.setItem(key, value);
  } catch {}
}

function announce() {
  document.dispatchEvent(new Event('designchange'));
}

export function setTheme(theme: Theme) {
  if (theme === currentTheme()) return;
  const apply = () => {
    root.dataset.theme = theme;
    announce();
  };
  remember('color-theme', theme);
  const doc = document as Document & { startViewTransition?: (update: () => void) => unknown };
  if (doc.startViewTransition && !reducedMotion()) doc.startViewTransition(apply);
  else apply();
}

export function setAccent(accent: Accent) {
  root.dataset.accent = accent;
  remember('highlighter', accent);
  announce();
}
