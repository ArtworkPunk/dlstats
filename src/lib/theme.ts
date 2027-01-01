export interface ThemeOption {
  id: string;
  label: string;
  hint: string;
}

export const THEMES: ThemeOption[] = [
  { id: 'brass', label: 'Латунь', hint: 'Тёплый янтарный акцент' },
  { id: 'emerald', label: 'Изумруд', hint: 'Зелёный акцент' },
  { id: 'crimson', label: 'Багрянец', hint: 'Красный акцент' },
  { id: 'sapphire', label: 'Сапфир', hint: 'Синий акцент' },
];

const KEY = 'dlstats:theme';

export function getTheme(): string {
  try {
    const stored = localStorage.getItem(KEY);
    if (stored && THEMES.some((theme) => theme.id === stored)) return stored;
  } catch {
    // localStorage может быть недоступен.
  }
  return 'brass';
}

export function applyTheme(id: string): void {
  const valid = THEMES.some((theme) => theme.id === id) ? id : 'brass';
  if (valid === 'brass') delete document.documentElement.dataset.theme;
  else document.documentElement.dataset.theme = valid;
}

export function setTheme(id: string): void {
  try {
    localStorage.setItem(KEY, id);
  } catch {
    // Настройка не сохранится — тема всё равно применится на текущей вкладке.
  }
  applyTheme(id);
}

export function initTheme(): void {
  applyTheme(getTheme());
}
