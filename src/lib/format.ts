import type { Rank } from '../types';

const intFormatter = new Intl.NumberFormat('ru-RU', { maximumFractionDigits: 0 });
const decimalFormatter = new Intl.NumberFormat('ru-RU', { maximumFractionDigits: 1 });
const compactFormatter = new Intl.NumberFormat('ru-RU', { notation: 'compact', maximumFractionDigits: 1 });

export const fmtInt = (value: number | null | undefined): string =>
  value == null || Number.isNaN(value) ? '—' : intFormatter.format(value);

export const fmtDecimal = (value: number | null | undefined, digits = 1): string => {
  if (value == null || Number.isNaN(value)) return '—';
  if (digits === 1) return decimalFormatter.format(value);
  return value.toLocaleString('ru-RU', { maximumFractionDigits: digits });
};

export const fmtCompact = (value: number | null | undefined): string =>
  value == null || Number.isNaN(value) ? '—' : compactFormatter.format(value);

export const fmtPercent = (value: number | null | undefined, digits = 0): string =>
  value == null || Number.isNaN(value) ? '—' : `${(value * 100).toFixed(digits).replace('.', ',')}%`;

export const fmtSigned = (value: number | null | undefined): string => {
  if (value == null) return '—';
  return `${value > 0 ? '+' : value < 0 ? '−' : ''}${fmtInt(Math.abs(value))}`;
};

export const fmtKda = (value: number | null | undefined): string => {
  if (value == null || !Number.isFinite(value)) return '—';
  return value.toFixed(2).replace('.', ',');
};

export function fmtDuration(totalSeconds: number | null | undefined): string {
  if (totalSeconds == null || !Number.isFinite(totalSeconds) || totalSeconds <= 0) return '—';
  const seconds = Math.round(totalSeconds);
  const h = Math.floor(seconds / 3600);
  const m = Math.floor((seconds % 3600) / 60);
  const s = seconds % 60;
  if (h > 0) return `${h}:${String(m).padStart(2, '0')}:${String(s).padStart(2, '0')}`;
  return `${m}:${String(s).padStart(2, '0')}`;
}

export function fmtDurationMinutes(totalSeconds: number | null | undefined): string {
  if (totalSeconds == null || !Number.isFinite(totalSeconds) || totalSeconds <= 0) return '—';
  const minutes = Math.round(totalSeconds / 60);
  if (minutes < 60) return `${minutes} мин`;
  return `${Math.floor(minutes / 60)} ч ${minutes % 60} мин`;
}

const dateFormatter = new Intl.DateTimeFormat('ru-RU', { day: 'numeric', month: 'short' });
const dateTimeFormatter = new Intl.DateTimeFormat('ru-RU', {
  day: 'numeric',
  month: 'short',
  hour: '2-digit',
  minute: '2-digit',
});
const longDateFormatter = new Intl.DateTimeFormat('ru-RU', { day: 'numeric', month: 'long', year: 'numeric' });
const monthFormatter = new Intl.DateTimeFormat('ru-RU', { month: 'long', year: 'numeric' });

const toDate = (unixSeconds: number | null | undefined): Date | null =>
  unixSeconds ? new Date(unixSeconds * 1000) : null;

export function fmtDate(unixSeconds: number | null | undefined): string {
  const date = toDate(unixSeconds);
  return date ? dateFormatter.format(date) : '—';
}

export function fmtDateTime(unixSeconds: number | null | undefined): string {
  const date = toDate(unixSeconds);
  return date ? dateTimeFormatter.format(date) : '—';
}

const timeFormatter = new Intl.DateTimeFormat('ru-RU', { hour: '2-digit', minute: '2-digit' });

export function fmtTime(unixSeconds: number | null | undefined): string {
  const date = toDate(unixSeconds);
  return date ? timeFormatter.format(date) : '—';
}

export function fmtLongDate(unixSeconds: number | null | undefined): string {
  const date = toDate(unixSeconds);
  return date ? longDateFormatter.format(date) : '—';
}

export function fmtMonth(unixSeconds: number | null | undefined): string {
  const date = toDate(unixSeconds);
  if (!date) return '—';
  const label = monthFormatter.format(date);
  return label.charAt(0).toUpperCase() + label.slice(1);
}

export function fmtRelative(unixSeconds: number | null | undefined, now = Date.now()): string {
  if (!unixSeconds) return '';
  const diffSeconds = Math.round((now - unixSeconds * 1000) / 1000);
  const future = diffSeconds < 0;
  const abs = Math.abs(diffSeconds);
  if (abs < 60) return future ? 'через несколько секунд' : 'только что';
  const minutes = Math.round(abs / 60);
  if (minutes < 60) return future ? `через ${minutes} мин` : `${minutes} мин назад`;
  const hours = Math.round(minutes / 60);
  if (hours < 24) return future ? `через ${hours} ч` : `${hours} ч назад`;
  const days = Math.round(hours / 24);
  if (days < 30) return future ? `через ${days} дн` : `${days} дн назад`;
  return fmtDate(unixSeconds);
}

export function plural(count: number, forms: [string, string, string]): string {
  const abs = Math.abs(count) % 100;
  const last = abs % 10;
  if (abs > 10 && abs < 20) return forms[2];
  if (last > 1 && last < 5) return forms[1];
  if (last === 1) return forms[0];
  return forms[2];
}

export function fmtMatches(count: number): string {
  return `${fmtInt(count)} ${plural(count, ['матч', 'матча', 'матчей'])}`;
}

const ROMAN = ['', 'I', 'II', 'III', 'IV', 'V', 'VI'];

export function subrankRoman(subrank: number): string {
  return ROMAN[subrank] ?? String(subrank);
}

export function findRank(badge: number, ranks: Rank[]): Rank | null {
  if (!badge || !ranks.length) return null;
  const tier = Math.floor(badge / 10);
  return ranks.find((rank) => rank.tier === tier) ?? null;
}

export function rankName(badge: number, ranks: Rank[]): string {
  if (!badge) return 'Без ранга';
  const tier = Math.floor(badge / 10);
  const subrank = badge % 10;
  const rank = ranks.find((item) => item.tier === tier);
  if (!rank) return `Ранг ${badge}`;
  return subrank ? `${rank.name} ${subrankRoman(subrank)}` : rank.name;
}

export function rankEmblem(badge: number, ranks: Rank[]): { url: string; color: string; name: string } {
  const rank = findRank(badge, ranks);
  const subrank = badge % 10;
  const fallback = ranks[0]?.images.large_webp ?? '';
  if (!rank) return { url: fallback, color: '#8b8373', name: 'Без ранга' };
  const key = subrank ? `large_subrank${subrank}_webp` : 'large_webp';
  return {
    url: rank.images[key] ?? rank.images.large_subrank1_webp ?? rank.images.large_webp ?? fallback,
    color: rank.color,
    name: rank.name,
  };
}

export function clipText(text: string, max = 120): string {
  return text.length > max ? `${text.slice(0, max - 1).trimEnd()}…` : text;
}

export function initials(name: string): string {
  const parts = name.trim().split(/\s+/).filter(Boolean);
  if (!parts.length) return '?';
  return parts
    .slice(0, 2)
    .map((part) => part[0]?.toUpperCase() ?? '')
    .join('');
}
