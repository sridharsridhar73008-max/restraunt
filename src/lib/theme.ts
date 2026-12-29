// Single unified brand theme: Blush, Mauve & Espresso (#FCF7FA · #9B6A8E · #C89EC0 · #1A1719)
export const BRAND_THEME = {
  id: 'blush-mauve',
  name: 'Blush & Mauve',
  primary: '#9B6A8E',
  accent: '#C89EC0',
  cream: '#FCF7FA',
} as const;

export function getStoredTheme() {
  return BRAND_THEME.id;
}

export function applyBrandTheme(): void {
  document.documentElement.setAttribute('data-theme', BRAND_THEME.id);
  const meta = document.querySelector('meta[name="theme-color"]');
  if (meta) {
    meta.setAttribute('content', BRAND_THEME.primary);
  }
}
