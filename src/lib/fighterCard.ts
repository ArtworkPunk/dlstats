import { fmtDecimal, fmtInt, fmtKda, fmtPercent, initials } from './format';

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
  archetypeTitle: string;
  archetypeDescription: string;
  matches: number;
  winrate: number | null;
  kda: number | null;
  damagePerMin: number | null;
  accuracy: number | null;
  networthPerMin: number | null;
  objDamagePerMin: number | null;
  damageTakenPerMin: number | null;
  critShotRate: number | null;
  lastHitsPerMin: number | null;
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
  ctx.font = `600 22px ${BODY}`;
  ctx.fillText(label.toUpperCase(), x + 34, y + 52);

  ctx.fillStyle = '#f2ead9';
  const size = fitFont(ctx, value, w - 68, 58, 30, 700, DISPLAY);
  ctx.font = `700 ${size}px ${DISPLAY}`;
  ctx.fillText(value, x + 34, y + 126);
}

function drawCard(
  ctx: CanvasRenderingContext2D,
  data: FighterCardData,
  avatar: HTMLImageElement | null,
  hero: HTMLImageElement | null,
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
  ctx.fillText('АРХЕТИП', 76, 352);

  ctx.fillStyle = '#ffd98f';
  const titleSize = fitFont(ctx, data.archetypeTitle.toUpperCase(), 928, 86, 44, 700, DISPLAY);
  ctx.font = `700 ${titleSize}px ${DISPLAY}`;
  ctx.fillText(truncate(ctx, data.archetypeTitle.toUpperCase(), 928), 76, 448);

  ctx.fillStyle = 'rgba(213, 203, 184, 0.95)';
  ctx.font = `400 30px ${BODY}`;
  const lines = wrapLines(ctx, data.archetypeDescription, 928, 3);
  lines.forEach((line, index) => ctx.fillText(line, 76, 508 + index * 42));

  ctx.strokeStyle = 'rgba(236, 220, 186, 0.14)';
  ctx.lineWidth = 2;
  ctx.beginPath();
  ctx.moveTo(76, 648);
  ctx.lineTo(W - 76, 648);
  ctx.stroke();

  ctx.fillStyle = 'rgba(154, 147, 133, 0.95)';
  ctx.font = `600 19px ${BODY}`;
  ctx.fillText('ОСНОВНОЙ ГЕРОЙ', 76, 704);
  ctx.fillText('РАНГ', 590, 704);

  ctx.fillStyle = '#f2ead9';
  const heroSize = fitFont(ctx, data.heroName, 470, 38, 24, 600, DISPLAY);
  ctx.font = `600 ${heroSize}px ${DISPLAY}`;
  ctx.fillText(truncate(ctx, data.heroName, 470), 76, 756);

  ctx.fillStyle = data.rankColor || '#ffd98f';
  const rankSize = fitFont(ctx, data.rankName, 420, 38, 22, 600, DISPLAY);
  ctx.font = `600 ${rankSize}px ${DISPLAY}`;
  ctx.fillText(truncate(ctx, data.rankName, 420), 590, 756);

  const stats: [string, string][] = [
    ['Матчи', fmtInt(data.matches)],
    ['Винрейт', fmtPercent(data.winrate)],
    ['KDA', fmtKda(data.kda)],
    ['Урон в минуту', data.damagePerMin != null ? fmtInt(data.damagePerMin) : '—'],
    ['Точность', fmtPercent(data.accuracy, 1)],
    ['Души в минуту', data.networthPerMin != null ? fmtInt(data.networthPerMin) : '—'],
    ['Урон по объективам', data.objDamagePerMin != null ? fmtInt(data.objDamagePerMin) : '—'],
    ['Получаемый урон', data.damageTakenPerMin != null ? fmtInt(data.damageTakenPerMin) : '—'],
    ['Крит-выстрелы', fmtPercent(data.critShotRate, 1)],
    ['Добивания в минуту', data.lastHitsPerMin != null ? fmtDecimal(data.lastHitsPerMin, 1) : '—'],
  ];
  stats.forEach(([label, value], index) => {
    const column = index % 2;
    const row = Math.floor(index / 2);
    drawStatCard(ctx, column === 0 ? 76 : 540, 812 + row * 188, label, value);
  });

  ctx.fillStyle = 'rgba(154, 147, 133, 0.85)';
  ctx.font = `400 19px ${BODY}`;
  ctx.fillText(
    truncate(ctx, 'Архетип — условное название по средним цифрам, а не оценка скилла.', 928),
    76,
    1798,
  );
  ctx.fillStyle = 'rgba(112, 107, 97, 0.95)';
  ctx.fillText('Данные Deadlock API · dlstats', 76, 1838);
}

export async function renderFighterCard(canvas: HTMLCanvasElement, data: FighterCardData): Promise<void> {
  const [avatar, hero] = await Promise.all([loadImage(data.avatarUrl), loadImage(data.heroImageUrl)]);
  if (typeof document !== 'undefined' && document.fonts?.ready) {
    await document.fonts.ready;
  }
  const ctx = canvas.getContext('2d');
  if (!ctx) throw new Error('Canvas недоступен в этом браузере.');
  canvas.width = CARD_WIDTH;
  canvas.height = CARD_HEIGHT;
  drawCard(ctx, data, avatar, hero);
}
