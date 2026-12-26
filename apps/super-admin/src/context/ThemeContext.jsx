import { createContext, useContext, useEffect, useState } from 'react';

export const THEME_MODES = [
  { id: 'white', label: 'White (Light)', bg: '#f8fafc', surface: '#ffffff', text: '#0f172a', muted: '#64748b', border: '#e2e8f0', sidebar: '#0f172a', sidebarText: '#f1f5f9' },
  { id: 'black', label: 'Black (Dark)', bg: '#09090b', surface: '#18181b', text: '#fafafa', muted: '#a1a1aa', border: '#27272a', sidebar: '#000000', sidebarText: '#e4e4e7' },
  { id: 'blue', label: 'Corporate Blue', bg: '#eff6ff', surface: '#ffffff', text: '#0f172a', muted: '#475569', border: '#bfdbfe', sidebar: '#1e3a8a', sidebarText: '#eff6ff' },
  { id: 'slate', label: 'Executive Slate', bg: '#f1f5f9', surface: '#ffffff', text: '#1e293b', muted: '#64748b', border: '#cbd5e1', sidebar: '#1e293b', sidebarText: '#f8fafc' },
];

export const ACCENT_COLORS = [
  { id: 'blue', label: 'Royal Blue', hex: '#2563eb', hover: '#1d4ed8' },
  { id: 'indigo', label: 'Indigo', hex: '#4f46e5', hover: '#4338ca' },
  { id: 'emerald', label: 'Emerald', hex: '#059669', hover: '#047857' },
  { id: 'rose', label: 'Crimson Red', hex: '#e11d48', hover: '#be123c' },
  { id: 'amber', label: 'Amber Gold', hex: '#d97706', hover: '#b45309' },
];

export const RADIUS_OPTIONS = [
  { id: 'none', label: 'Sharp', value: '0px' },
  { id: 'sm', label: 'Subtle', value: '4px' },
  { id: 'md', label: 'Standard', value: '8px' },
  { id: 'lg', label: 'Modern', value: '12px' },
  { id: 'xl', label: 'Soft', value: '16px' },
];

const STORAGE_KEY = 'sb_sa_theme';
const DEFAULT_THEME = { mode: 'white', accent: 'blue', radius: 'lg' };

const ThemeContext = createContext(null);

function applyThemeVars(theme) {
  const m = THEME_MODES.find((x) => x.id === theme.mode) || THEME_MODES[0];
  const a = ACCENT_COLORS.find((x) => x.id === theme.accent) || ACCENT_COLORS[0];
  const r = RADIUS_OPTIONS.find((x) => x.id === theme.radius) || RADIUS_OPTIONS[3];
  const root = document.documentElement;
  root.dataset.theme = m.id;
  root.style.setProperty('--sb-bg', m.bg);
  root.style.setProperty('--sb-surface', m.surface);
  root.style.setProperty('--sb-text', m.text);
  root.style.setProperty('--sb-muted', m.muted);
  root.style.setProperty('--sb-border', m.border);
  root.style.setProperty('--sb-sidebar', m.sidebar);
  root.style.setProperty('--sb-sidebar-text', m.sidebarText);
  root.style.setProperty('--sb-accent', a.hex);
  root.style.setProperty('--sb-accent-hover', a.hover);
  root.style.setProperty('--sb-radius', r.value);
}

export function ThemeProvider({ children }) {
  const [theme, setThemeState] = useState(() => {
    try {
      const saved = localStorage.getItem(STORAGE_KEY);
      return saved ? { ...DEFAULT_THEME, ...JSON.parse(saved) } : DEFAULT_THEME;
    } catch {
      return DEFAULT_THEME;
    }
  });

  useEffect(() => {
    applyThemeVars(theme);
    localStorage.setItem(STORAGE_KEY, JSON.stringify(theme));
  }, [theme]);

  const setTheme = (patch) => setThemeState((prev) => ({ ...prev, ...patch }));

  return <ThemeContext.Provider value={{ theme, setTheme }}>{children}</ThemeContext.Provider>;
}

export const useTheme = () => useContext(ThemeContext);
