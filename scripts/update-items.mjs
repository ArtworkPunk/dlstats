// Обновляет компактный справочник предметов для разбора матчей.
// Запуск: npm run update-items
import { mkdir, writeFile } from 'node:fs/promises';

const API = 'https://api.deadlock-api.com';
const get = async (url) => {
  const res = await fetch(url);
  if (!res.ok) throw new Error(`${res.status} ${url}`);
  return res.json();
};

const [ru, en] = await Promise.all([
  get(`${API}/v1/assets/items/by-type/upgrade?language=russian`),
  get(`${API}/v1/assets/items/by-type/upgrade?language=english`),
]);
const enById = new Map(en.map((item) => [item.id, item]));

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
  item.shop_image_small_webp ||
  item.shop_image_small ||
  item.image_webp ||
  item.image ||
  '';

const catalog = {};
for (const item of ru) {
  const english = enById.get(item.id);
  catalog[item.id] = {
    n: cleanName(item, english),
    i: icon(item) || (english ? icon(english) : ''),
    t: item.item_tier ?? 0,
    s: item.item_slot_type ?? '',
    c: item.cost ?? 0,
  };
}

await mkdir(new URL('../src/data/', import.meta.url), { recursive: true });
await writeFile(
  new URL('../src/data/items.json', import.meta.url),
  JSON.stringify(catalog) + '\n',
);
console.log(`items: ${Object.keys(catalog).length}`);
