// Theme preference, kept per device. index.css turns the hue and strength into the actual colours.
const STORAGE_KEY = 'casthuan_theme';

export interface ThemeColor {
  hue: number; // 0-359
  strength: number; // 0 (pastel) to 1 (deep)
}

export interface Theme {
  mode: 'light' | 'dark' | 'system';
  color: ThemeColor | null; // null is the default indigo
}

export const MODES: { id: Theme['mode']; label: string }[] = [
  { id: 'light', label: 'Sáng' },
  { id: 'dark', label: 'Tối' },
  { id: 'system', label: 'Theo máy' },
];

export const PRESETS: { label: string; color: ThemeColor | null }[] = [
  { label: 'Mặc định', color: null },
  { label: 'Xanh dương', color: { hue: 255, strength: 0.8 } },
  { label: 'Xanh lá', color: { hue: 150, strength: 0.8 } },
  { label: 'Cam', color: { hue: 50, strength: 0.4 } },
  { label: 'Hồng đậm', color: { hue: 350, strength: 0.74 } },
  { label: 'Hồng nhạt', color: { hue: 350, strength: 0.08 } },
  { label: 'Tím nhạt', color: { hue: 305, strength: 0.08 } },
  { label: 'Xanh nhạt', color: { hue: 225, strength: 0.08 } },
];

const DEFAULT_THEME: Theme = { mode: 'dark', color: null };
const prefersLight = window.matchMedia('(prefers-color-scheme: light)');

export function loadTheme(): Theme {
  try {
    return { ...DEFAULT_THEME, ...JSON.parse(localStorage.getItem(STORAGE_KEY) ?? '{}') };
  } catch {
    return DEFAULT_THEME;
  }
}

// index.html repeats these rules for the first paint; keep both in step
function applyTheme({ mode, color }: Theme) {
  const root = document.documentElement;
  const isLight = mode === 'light' || (mode === 'system' && prefersLight.matches);
  root.toggleAttribute('data-light', isLight);
  root.toggleAttribute('data-tinted', color !== null);
  if (color) {
    root.style.setProperty('--hue', String(color.hue));
    root.style.setProperty('--strength', String(color.strength));
  }
}

export function saveTheme(theme: Theme) {
  applyTheme(theme);
  try {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(theme));
  } catch (err) {
    console.error('Không lưu được giao diện:', err);
  }
}

// Follow the device, and other open tabs, while the app is running
export function watchTheme() {
  prefersLight.addEventListener('change', () => applyTheme(loadTheme()));
  window.addEventListener('storage', e => {
    if (e.key === STORAGE_KEY) applyTheme(loadTheme());
  });
}
