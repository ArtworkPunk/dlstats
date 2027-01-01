// Собирает каталог предметов, способностей и описаний для разбора матча и раздела «Предметы».
// Запуск: npm run update-items
import { mkdir, writeFile } from 'node:fs/promises';

const API = 'https://api.deadlock-api.com';
const get = async (url) => {
  const res = await fetch(url);
  if (!res.ok) throw new Error(`${res.status} ${url}`);
  return res.json();
};

const [ru, en] = await Promise.all([
  get(`${API}/v1/assets/items?language=russian`),
  get(`${API}/v1/assets/items?language=english`),
]);
const enById = new Map(en.map((item) => [`${item.type}:${item.id}`, item]));

const cleanName = (item, english) => {
  const raw = (item.name || '').trim();
  if (raw && !/^upgrade_/.test(raw) && raw !== item.class_name) return raw;
  const fallback = (english?.name || item.class_name || '').replace(/^upgrade_/, '');
  return fallback
    .split('_')
    .filter(Boolean)
    .map((word) => word[0].toUpperCase() + word.slice(1))
    .join(' ');
};

const icon = (item) =>
  item.shop_image_webp ||
  item.shop_image ||
  item.image_webp ||
  item.image ||
  '';

const stripHtml = (html) =>
  String(html ?? '')
    .replace(/<br\s*\/?>/gi, ' ')
    .replace(/<[^>]+>/g, '')
    .replace(/&nbsp;/g, ' ')
    .replace(/&quot;/g, '"')
    .replace(/&#39;/g, "'")
    .replace(/&lt;/g, '<')
    .replace(/&gt;/g, '>')
    .replace(/&amp;/g, '&')
    .replace(/\s+/g, ' ')
    .trim();

const isSeasonal = (item) => /\/seasonal\//.test(`${item.image ?? ''} ${item.shop_image ?? ''}`);

const propertyLine = (prop) => {
  if (!prop || !prop.label) return null;
  const value = String(prop.value ?? '').trim();
  if (!value || ['0', '-1', '-1.0'].includes(value)) return null;
  return `${prop.label}: ${value}${prop.postfix ?? ''}`;
};

// Сначала свойства, которые игра подсвечивает в тултипе, потом остальные ненулевые.
const collectProperties = (item) => {
  const props = item.properties ?? {};
  const ordered = [];
  const seen = new Set();
  const push = (key) => {
    if (seen.has(key)) return;
    seen.add(key);
    ordered.push(key);
  };
  for (const section of item.tooltip_sections ?? []) {
    for (const attr of section.section_attributes ?? []) {
      for (const key of attr.elevated_properties ?? []) push(key);
      for (const key of attr.important_properties ?? []) push(key);
      for (const key of attr.properties ?? []) push(key);
    }
  }
  for (const key of Object.keys(props)) push(key);

  const lines = [];
  const labels = new Set();
  for (const key of ordered) {
    const line = propertyLine(props[key]);
    if (!line) continue;
    const label = props[key].label;
    if (labels.has(label)) continue;
    labels.add(label);
    lines.push(line);
  }
  return lines;
};

const collectDescription = (item) => {
  const desc = stripHtml(item.description?.desc);
  if (desc) return desc;
  for (const section of item.tooltip_sections ?? []) {
    for (const attr of section.section_attributes ?? []) {
      const text = stripHtml(attr.loc_string);
      if (text) return text;
    }
  }
  return '';
};

const catalog = {};
for (const item of ru) {
  // Способности в items[] — это прокачки, а не предметы сборки; в каталог берём только апгрейды.
  if (item.type !== 'upgrade') continue;
  const english = enById.get(`${item.type}:${item.id}`);
  const img = icon(item) || (english ? icon(english) : '');
  const entry = {
    n: cleanName(item, english),
    i: img,
    t: item.item_tier ?? 0,
    s: item.item_slot_type ?? '',
    c: item.cost ?? 0,
  };
  const shopable = Boolean(item.shopable) && !isSeasonal(item);
  if (shopable) {
    const desc = collectDescription(item);
    const properties = collectProperties(item);
    if (desc) entry.d = desc;
    if (properties.length) entry.p = properties;
    if (Array.isArray(item.component_items) && item.component_items.length) {
    entry.comp = item.component_items;
  }
  if (item.is_active_item) entry.a = 1;
    entry.sh = 1;
    entry.cl = item.class_name ?? '';
  }
  catalog[item.id] = entry;
}

await mkdir(new URL('../src/data/', import.meta.url), { recursive: true });
await writeFile(
  new URL('../src/data/items.json', import.meta.url),
  JSON.stringify(catalog) + '\n',
);
console.log(`items: ${Object.keys(catalog).length}, shop: ${Object.values(catalog).filter((item) => item.sh).length}`);
