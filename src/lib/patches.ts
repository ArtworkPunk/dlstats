import type { PatchNote } from '../types';

export type PatchTone = 'buff' | 'nerf' | 'neutral';

export interface PatchChange {
  subject: string;
  text: string;
  tone: PatchTone;
}

export interface PatchGroup {
  subject: string;
  changes: PatchChange[];
  buffs: number;
  nerfs: number;
  neutral: number;
}

export interface ParsedPatch {
  changes: PatchChange[];
  groups: PatchGroup[];
  buffs: number;
  nerfs: number;
  neutral: number;
  topSubject: string | null;
}

const ENTITIES: Record<string, string> = {
  '&nbsp;': ' ',
  '&quot;': '"',
  '&#39;': "'",
  '&lt;': '<',
  '&gt;': '>',
  '&amp;': '&',
};

function decodeEntities(text: string): string {
  return text.replace(/&(?:nbsp|quot|#39|lt|gt|amp);/g, (match) => ENTITIES[match] ?? match);
}

/** HTML патча: /v2/patches отдаёт полный текст в content, старый /v1 — в content_encoded. */
export function patchRawContent(patch: PatchNote): string {
  return patch.content ?? patch.content_encoded ?? '';
}

function buildParsedPatch(changes: PatchChange[]): ParsedPatch {
  const groups: PatchGroup[] = [];
  const bySubject = new Map<string, PatchGroup>();
  for (const change of changes) {
    let group = bySubject.get(change.subject);
    if (!group) {
      group = { subject: change.subject, changes: [], buffs: 0, nerfs: 0, neutral: 0 };
      bySubject.set(change.subject, group);
      groups.push(group);
    }
    group.changes.push(change);
    if (change.tone === 'buff') group.buffs += 1;
    else if (change.tone === 'nerf') group.nerfs += 1;
    else group.neutral += 1;
  }

  const count = (tone: PatchTone) => changes.filter((change) => change.tone === tone).length;
  const ranked = [...groups].sort(
    (a, b) => Math.abs(b.buffs + b.nerfs) - Math.abs(a.buffs + a.nerfs) || b.changes.length - a.changes.length,
  );

  return {
    changes,
    groups,
    buffs: count('buff'),
    nerfs: count('nerf'),
    neutral: count('neutral'),
    topSubject: ranked.find((group) => group.subject !== 'Общее')?.subject ?? ranked[0]?.subject ?? null,
  };
}

/** Достаёт строки изменений из HTML патча и группирует их по герою/предмету. */
export function parsePatchContent(html: string | null | undefined): ParsedPatch {
  const text = String(html ?? '')
    .replace(/<br\s*\/?>/gi, '\n')
    .replace(/<\/(?:p|div|li|h\d)>/gi, '\n')
    .replace(/<[^>]+>/g, '')
    .split('\n')
    .map((line) => decodeEntities(line).replace(/\s+/g, ' ').trim())
    .filter((line) => /^[-•*]\s+/.test(line))
    .map((line) => line.replace(/^[-•*]\s+/, ''))
    .filter((line) => line.length > 2 && !/^read more$/i.test(line))
    .filter((line) => !/^[^:]{1,48}\.\.\.$/.test(line));

  const changes: PatchChange[] = text.map((line) => {
    const separator = line.indexOf(': ');
    const hasSubject = separator > 0 && separator <= 48;
    const subject = hasSubject ? line.slice(0, separator).trim() : 'Общее';
    const body = hasSubject ? line.slice(separator + 2).trim() : line;
    return { subject, text: body, tone: detectTone(body) };
  });

  return buildParsedPatch(changes);
}

export type PatchKind = 'hero' | 'item';

/** Герой или предмет определяется по имени из справочников; всё остальное — общие механики. */
export function classifyPatchSubject(
  subject: string,
  heroNames: Set<string>,
  itemNames: Set<string>,
): PatchKind | 'general' {
  const key = subject.trim().toLowerCase();
  if (heroNames.has(key)) return 'hero';
  if (itemNames.has(key)) return 'item';
  return 'general';
}

export function filterParsedPatch(
  parsed: ParsedPatch,
  kind: PatchKind | 'all',
  heroNames: Set<string>,
  itemNames: Set<string>,
): ParsedPatch {
  if (kind === 'all') return parsed;
  const changes = parsed.changes.filter(
    (change) => classifyPatchSubject(change.subject, heroNames, itemNames) === kind,
  );
  return buildParsedPatch(changes);
}

export function detectTone(text: string): PatchTone {
  const value = text.toLowerCase();
  // Рост перезарядки/цены — это ослабление, даже если написано «increased».
  if (/\b(increased|raised|up from)\b/.test(value) && /\b(cooldown|cost|reload|cast time|charge time)\b/.test(value)) {
    return 'nerf';
  }
  if (/\b(reduced|decreased|lowered|removed|no longer|down from|less|shorter)\b/.test(value)) return 'nerf';
  if (/\b(increased|added|raised|up from|now deals|now grants|now has|more|longer)\b/.test(value)) return 'buff';
  return 'neutral';
}

/** Стабильный id патча: id темы форума из ссылки. */
export function patchId(patch: PatchNote): string {
  const fromLink = /\.(\d+)\/?$/.exec(patch.link ?? '');
  if (fromLink) return fromLink[1];
  const guidText = typeof patch.guid === 'string' ? patch.guid : patch.guid?.text ?? '';
  const fromGuid = /(\d+)$/.exec(guidText);
  return fromGuid ? fromGuid[1] : patch.title;
}

export function sortPatches(patches: PatchNote[]): PatchNote[] {
  return [...patches].sort((a, b) => {
    const dateDiff = Date.parse(b.pub_date) - Date.parse(a.pub_date);
    return Number.isFinite(dateDiff) && dateDiff !== 0 ? dateDiff : b.title.localeCompare(a.title);
  });
}

export function matchPatchSearch(patch: PatchNote, parsed: ParsedPatch, query: string): boolean {
  const needle = query.trim().toLowerCase();
  if (!needle) return true;
  return (
    patch.title.toLowerCase().includes(needle) ||
    parsed.changes.some(
      (change) =>
        change.subject.toLowerCase().includes(needle) || change.text.toLowerCase().includes(needle),
    )
  );
}
