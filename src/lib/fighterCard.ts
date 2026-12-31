import { fmtCompact, fmtDecimal, fmtDuration, fmtInt, fmtKda, fmtPercent, fmtSigned, initials } from './format';

export const CARD_WIDTH = 1080;
export const CARD_HEIGHT = 1900;

export interface FighterCardData {
  accountId: number;
  name: string;
  avatarUrl: string | null;
  heroName: string;
  heroImageUrl: string | null;
  rankName: string;
  rankColor: string;
  rankImageUrl: string | null;
  archetypeTitle: string;
  archetypeDescription: string;
  matches: number;
  wins: number;
  losses: number;
  winrate: number | null;
  kda: number | null;
  avgKills: number;
  avgDeaths: number;
  avgAssists: number;
  avgNetWorth: number | null;
  avgLastHits: number | null;
  avgDenies: number | null;
  streakText: string;
  streakHint: string;
  accuracyAllHeroes: number | null;
  avgLevel: number | null;
  avgDuration: number | null;
  damagePerMin: number | null;
  form: ('win' | 'loss' | 'neutral')[];
  ratingValue: number | null;
  ratingGames: number;
}

const DISPLAY = '"Unbounded Variable", "Unbounded", system-ui, sans-serif';
const BODY = '"Onest Variable", "Onest", system-ui, sans-serif';

function loadImage(url: string | null): Promise<HTMLImageElement | null> {
  if (!url) return Promise.resolve(null);
  return new Promise((resolve) => {
    const image = new Image();
    image.crossOrigin = 'anonymous';
    image.referrerPolicy = 'no-referrer';
    let settled = false;
    const finish = (value: HTMLImageElement | null) => {
      if (settled) return;
      settled = true;
      clearTimeout(timer);
      resolve(value);
    };
    const timer = setTimeout(() => finish(null), 8000);
    image.onload = () => finish(image.naturalWidth ? image : null);
    image.onerror = () => finish(null);
    image.src = url;
  });
}

function roundedRect(ctx: CanvasRenderingContext2D, x: number, y: number, w: number, h: number, r: number) {
  const radius = Math.min(r, w / 2, h / 2);
  ctx.beginPath();
  ctx.moveTo(x + radius, y);
  ctx.lineTo(x + w - radius, y);
  ctx.quadraticCurveTo(x + w, y, x + w, y + radius);
  ctx.lineTo(x + w, y + h - radius);
  ctx.quadraticCurveTo(x + w, y + h, x + w - radius, y + h);
  ctx.lineTo(x + radius, y + h);
  ctx.quadraticCurveTo(x, y + h, x, y + h - radius);
  ctx.lineTo(x, y + radius);
  ctx.quadraticCurveTo(x, y, x + radius, y);
  ctx.closePath();
}

function drawCover(
  ctx: CanvasRenderingContext2D,
  image: HTMLImageElement,
  x: number,
  y: number,
  w: number,
  h: number,
) {
  const scale = Math.max(w / image.naturalWidth, h / image.naturalHeight);
  const dw = image.naturalWidth * scale;
  const dh = image.naturalHeight * scale;
  ctx.drawImage(image, x + (w - dw) / 2, y + (h - dh) / 2, dw, dh);
}

function fitFont(
  ctx: CanvasRenderingContext2D,
  text: string,
  maxWidth: number,
  startSize: number,
  minSize: number,
  weight: number,
  family: string,
): number {
  let size = startSize;
  do {
    ctx.font = `${weight} ${size}px ${family}`;
    if (ctx.measureText(text).width <= maxWidth) break;
    size -= 2;
  } while (size > minSize);
  return size;
}

function truncate(ctx: CanvasRenderingContext2D, text: string, maxWidth: number): string {
  if (ctx.measureText(text).width <= maxWidth) return text;
  let result = text;
  while (result.length > 1 && ctx.measureText(`${result}…`).width > maxWidth) {
    result = result.slice(0, -1);
  }
  return `${result.trimEnd()}…`;
}

function wrapLines(
  ctx: CanvasRenderingContext2D,
  text: string,
  maxWidth: number,
  maxLines: number,
): string[] {
  const words = text.split(/\s+/).filter(Boolean);
  const lines: string[] = [];
  let current = '';
  for (const word of words) {
    const candidate = current ? `${current} ${word}` : word;
    if (ctx.measureText(candidate).width <= maxWidth || !current) {
      current = candidate;
    } else {
      lines.push(current);
      current = word;
      if (lines.length === maxLines) break;
    }
  }
  if (lines.length < maxLines && current) lines.push(current);
  if (lines.length === maxLines) {
    const rest = lines.join(' ');
    if (rest.length < text.length) {
      lines[lines.length - 1] = truncate(ctx, `${lines[lines.length - 1]}…`, maxWidth);
    }
  }
  return lines;
}

function drawStatCard(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  label: string,
  value: string,
  hint?: string,
) {
  const w = 464;
  const h = 170;
  roundedRect(ctx, x, y, w, h, 24);
  ctx.fillStyle = 'rgba(255, 255, 255, 0.045)';
  ctx.fill();
  ctx.strokeStyle = 'rgba(236, 220, 186, 0.14)';
  ctx.lineWidth = 2;
  ctx.stroke();

  ctx.textAlign = 'left';
  ctx.textBaseline = 'alphabetic';
  ctx.fillStyle = 'rgba(180, 170, 150, 0.95)';
  ctx.font = `600 21px ${BODY}`;
  ctx.fillText(label.toUpperCase(), x + 34, y + 46);

  ctx.fillStyle = '#f2ead9';
  const size = fitFont(ctx, value, w - 68, 54, 28, 700, DISPLAY);
  ctx.font = `700 ${size}px ${DISPLAY}`;
  ctx.fillText(value, x + 34, y + 112);

  if (hint) {
    ctx.fillStyle = 'rgba(154, 147, 133, 0.95)';
    ctx.font = `500 17px ${BODY}`;
    ctx.fillText(truncate(ctx, hint, w - 68), x + 34, y + 150);
  }
}

function drawFormPills(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  form: FighterCardData['form'],
) {
  const pill = 38;
  const gap = 8;
  form.forEach((outcome, index) => {
    const px = x + index * (pill + gap);
    const fill =
      outcome === 'win' ? 'rgba(91, 192, 166, 0.22)' : outcome === 'loss' ? 'rgba(224, 101, 70, 0.22)' : 'rgba(255, 255, 255, 0.07)';
    const stroke =
      outcome === 'win' ? 'rgba(91, 192, 166, 0.65)' : outcome === 'loss' ? 'rgba(224, 101, 70, 0.65)' : 'rgba(236, 220, 186, 0.18)';
    const ink = outcome === 'win' ? '#8fe0cd' : outcome === 'loss' ? '#f3a18b' : '#9a9385';
    roundedRect(ctx, px, y, pill, pill, 10);
    ctx.fillStyle = fill;
    ctx.fill();
    ctx.strokeStyle = stroke;
    ctx.lineWidth = 2;
    ctx.stroke();
    ctx.fillStyle = ink;
    ctx.font = `700 19px ${DISPLAY}`;
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText(outcome === 'win' ? 'W' : outcome === 'loss' ? 'L' : '–', px + pill / 2, y + pill / 2 + 1);
  });
  ctx.textAlign = 'left';
  ctx.textBaseline = 'alphabetic';
}

function drawCard(
  ctx: CanvasRenderingContext2D,
  data: FighterCardData,
  avatar: HTMLImageElement | null,
  hero: HTMLImageElement | null,
  rankEmblem: HTMLImageElement | null,
) {
  const W = CARD_WIDTH;
  const H = CARD_HEIGHT;

  const bg = ctx.createLinearGradient(0, 0, 0, H);
  bg.addColorStop(0, '#16151d');
  bg.addColorStop(1, '#08080b');
  ctx.fillStyle = bg;
  ctx.fillRect(0, 0, W, H);

  const glow = ctx.createRadialGradient(W - 40, 40, 10, W - 40, 40, 760);
  glow.addColorStop(0, 'rgba(227, 170, 75, 0.24)');
  glow.addColorStop(0.55, 'rgba(227, 170, 75, 0.06)');
  glow.addColorStop(1, 'rgba(227, 170, 75, 0)');
  ctx.fillStyle = glow;
  ctx.fillRect(0, 0, W, H);

  if (hero) {
    ctx.save();
    ctx.globalAlpha = 0.16;
    roundedRect(ctx, 560, 28, 492, 560, 26);
    ctx.clip();
    drawCover(ctx, hero, 560, 28, 492, 560);
    ctx.restore();
    ctx.save();
    roundedRect(ctx, 560, 28, 492, 560, 26);
    ctx.clip();
    const fade = ctx.createLinearGradient(560, 0, W, 0);
    fade.addColorStop(0, 'rgba(8, 8, 11, 0.95)');
    fade.addColorStop(0.45, 'rgba(8, 8, 11, 0.35)');
    fade.addColorStop(1, 'rgba(8, 8, 11, 0.05)');
    ctx.fillStyle = fade;
    ctx.fillRect(560, 28, 492, 560);
    ctx.restore();
  }

  roundedRect(ctx, 28, 28, W - 56, H - 56, 30);
  ctx.strokeStyle = 'rgba(227, 170, 75, 0.36)';
  ctx.lineWidth = 2;
  ctx.stroke();
  roundedRect(ctx, 40, 40, W - 80, H - 80, 22);
  ctx.strokeStyle = 'rgba(236, 220, 186, 0.08)';
  ctx.lineWidth = 1;
  ctx.stroke();

  ctx.textAlign = 'left';
  ctx.textBaseline = 'alphabetic';
  ctx.fillStyle = '#e3aa4b';
  ctx.font = `700 24px ${BODY}`;
  ctx.fillText('DLSTATS', 76, 98);
  ctx.textAlign = 'right';
  ctx.fillStyle = 'rgba(154, 147, 133, 0.95)';
  ctx.font = `600 20px ${BODY}`;
  ctx.fillText('КАРТОЧКА БОЙЦА', W - 76, 98);

  ctx.save();
  ctx.beginPath();
  ctx.arc(142, 192, 62, 0, Math.PI * 2);
  ctx.closePath();
  ctx.clip();
  if (avatar) {
    drawCover(ctx, avatar, 80, 130, 124, 124);
  } else {
    ctx.fillStyle = '#201f2a';
    ctx.fillRect(80, 130, 124, 124);
    ctx.fillStyle = '#ffd98f';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.font = `700 44px ${DISPLAY}`;
    ctx.fillText(initials(data.name), 142, 194);
  }
  ctx.restore();
  ctx.beginPath();
  ctx.arc(142, 192, 62, 0, Math.PI * 2);
  ctx.strokeStyle = 'rgba(227, 170, 75, 0.55)';
  ctx.lineWidth = 3;
  ctx.stroke();

  ctx.textAlign = 'left';
  ctx.textBaseline = 'alphabetic';
  ctx.fillStyle = '#f2ead9';
  const nameSize = fitFont(ctx, data.name, 720, 58, 28, 700, DISPLAY);
  ctx.font = `700 ${nameSize}px ${DISPLAY}`;
  ctx.fillText(truncate(ctx, data.name, 720), 232, 196);
  ctx.fillStyle = 'rgba(154, 147, 133, 0.95)';
  ctx.font = `500 22px ${BODY}`;
  ctx.fillText(`SteamID3 · ${data.accountId}`, 232, 240);

  ctx.fillStyle = '#e3aa4b';
  ctx.font = `600 20px ${BODY}`;
  ctx.fillText('АРХЕТИП', 76, 336);

  ctx.fillStyle = '#ffd98f';
  const titleSize = fitFont(ctx, data.archetypeTitle.toUpperCase(), 928, 78, 40, 700, DISPLAY);
  ctx.font = `700 ${titleSize}px ${DISPLAY}`;
  ctx.fillText(truncate(ctx, data.archetypeTitle.toUpperCase(), 928), 76, 410);

  ctx.fillStyle = 'rgba(213, 203, 184, 0.95)';
  ctx.font = `400 27px ${BODY}`;
  const lines = wrapLines(ctx, data.archetypeDescription, 928, 2);
  lines.forEach((line, index) => ctx.fillText(line, 76, 462 + index * 38));

  ctx.fillStyle = 'rgba(154, 147, 133, 0.95)';
  ctx.font = `600 18px ${BODY}`;
  ctx.fillText(`ФОРМА · ПОСЛЕДНИЕ ${data.form.length} МАТЧЕЙ`, 76, 570);
  drawFormPills(ctx, 76, 584, data.form);
  if (data.ratingGames > 0 && data.ratingValue != null) {
    ctx.textAlign = 'right';
    ctx.fillStyle = data.ratingValue >= 0 ? '#8fe0cd' : '#f3a18b';
    ctx.font = `600 19px ${BODY}`;
    ctx.fillText(`Рейтинг за ${data.ratingGames}: ${fmtSigned(data.ratingValue)} очков`, W - 76, 610);
    ctx.textAlign = 'left';
  }

  ctx.strokeStyle = 'rgba(236, 220, 186, 0.14)';
  ctx.lineWidth = 2;
  ctx.beginPath();
  ctx.moveTo(76, 652);
  ctx.lineTo(W - 76, 652);
  ctx.stroke();

  if (data.rankImageUrl && rankEmblem) {
    ctx.save();
    roundedRect(ctx, 588, 688, 64, 64, 14);
    ctx.clip();
    drawCover(ctx, rankEmblem, 588, 688, 64, 64);
    ctx.restore();
  }

  ctx.fillStyle = 'rgba(154, 147, 133, 0.95)';
  ctx.font = `600 19px ${BODY}`;
  ctx.fillText('ОСНОВНОЙ ГЕРОЙ', 76, 698);
  ctx.fillText('РАНГ', data.rankImageUrl ? 664 : 590, 698);

  ctx.fillStyle = '#f2ead9';
  const heroSize = fitFont(ctx, data.heroName, 470, 38, 24, 600, DISPLAY);
  ctx.font = `600 ${heroSize}px ${DISPLAY}`;
  ctx.fillText(truncate(ctx, data.heroName, 470), 76, 752);

  ctx.fillStyle = data.rankColor || '#ffd98f';
  const rankX = data.rankImageUrl ? 664 : 590;
  const rankSize = fitFont(ctx, data.rankName, W - 76 - rankX, 36, 22, 600, DISPLAY);
  ctx.font = `600 ${rankSize}px ${DISPLAY}`;
  ctx.fillText(truncate(ctx, data.rankName, W - 76 - rankX), rankX, 752);

  const stats: [string, string, string][] = [
    ['Матчи', fmtInt(data.matches), `${fmtInt(data.wins)} побед · ${fmtInt(data.losses)} поражений`],
    ['Винрейт', fmtPercent(data.winrate, 1), `${fmtInt(data.wins + data.losses)} учтённых матчей`],
    ['Средний KDA', fmtKda(data.kda), `${fmtDecimal(data.avgKills)} / ${fmtDecimal(data.avgDeaths)} / ${fmtDecimal(data.avgAssists)}`],
    ['Средние души', data.avgNetWorth != null ? fmtCompact(data.avgNetWorth) : '—', 'за матч'],
    [
      'Добивания',
      data.avgLastHits != null ? fmtInt(data.avgLastHits + (data.avgDenies ?? 0)) : '—',
      `${fmtInt(data.avgLastHits ?? 0)} крипов · ${fmtDecimal(data.avgDenies ?? 0)} отнято`,
    ],
    ['Серия', data.streakText, data.streakHint],
    ['Средняя точность', fmtPercent(data.accuracyAllHeroes, 1), 'по всем героям'],
    ['Средний уровень', data.avgLevel != null ? fmtDecimal(data.avgLevel) : '—', 'за матч'],
    ['Средняя длительность', fmtDuration(data.avgDuration), 'за матч'],
    ['Урон в минуту', data.damagePerMin != null ? fmtInt(data.damagePerMin) : '—', 'за матч'],
  ];
  stats.forEach(([label, value, hint], index) => {
    const column = index % 2;
    const row = Math.floor(index / 2);
    drawStatCard(ctx, column === 0 ? 76 : 540, 800 + row * 188, label, value, hint);
  });

  ctx.fillStyle = 'rgba(154, 147, 133, 0.85)';
  ctx.font = `400 19px ${BODY}`;
  ctx.fillText(
    truncate(ctx, 'Архетип — условное название по средним цифрам, а не оценка скилла.', 928),
    76,
    1794,
  );
  ctx.fillStyle = 'rgba(112, 107, 97, 0.95)';
  ctx.fillText('Данные Deadlock API · dlstats', 76, 1834);
}

export async function renderFighterCard(canvas: HTMLCanvasElement, data: FighterCardData): Promise<void> {
  const [avatar, hero, rankEmblem] = await Promise.all([
    loadImage(data.avatarUrl),
    loadImage(data.heroImageUrl),
    loadImage(data.rankImageUrl),
  ]);
  if (typeof document !== 'undefined' && document.fonts?.ready) {
    await document.fonts.ready;
  }
  const ctx = canvas.getContext('2d');
  if (!ctx) throw new Error('Canvas недоступен в этом браузере.');
  canvas.width = CARD_WIDTH;
  canvas.height = CARD_HEIGHT;
  drawCard(ctx, data, avatar, hero, rankEmblem);
}
