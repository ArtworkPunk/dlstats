import { useEffect, useMemo, useRef, useState, type FormEvent } from 'react';
import { Check, Copy, Download, Link, RefreshCw, RotateCcw } from 'lucide-react';
import {
  ApiError,
  getCrosshairCode,
  getCrosshairImageUrl,
  getCrosshairSettingsFromCode,
} from '../api';
import { MoreTools, PageHead, PageShell } from '../components/Layout';
import { LoadingBanner } from '../components/LoadingBanner';
import {
  CROSSHAIR_DEFAULTS,
  CROSSHAIR_LIMITS,
  CROSSHAIR_PRESETS,
  crosshairLayout,
  crosshairSettingsParams,
  crosshairShareQuery,
  hexToRgb,
  initialCrosshairSettings,
  normalizeCrosshairSettings,
  rgbToHex,
  type CrosshairLayout,
  type CrosshairPreset,
  type CrosshairShape,
} from '../lib/crosshair';
import type { CrosshairSettings } from '../types';

const STORAGE_KEY = 'dlstats:crosshair';

const SCREEN_HEIGHTS = [
  { value: 1080, label: '1080p' },
  { value: 1440, label: '1440p' },
  { value: 2160, label: '2160p' },
];

const ZOOMS = [1, 2, 4, 8];

type Background = 'dark' | 'light' | 'game';
type NumericKey = keyof typeof CROSSHAIR_LIMITS;

interface FieldDef {
  key: NumericKey;
  label: string;
  step?: number;
}

const PIP_FIELDS: FieldDef[] = [
  { key: 'pip_width', label: 'Толщина полосок' },
  { key: 'pip_height', label: 'Длина полосок' },
  { key: 'pip_gap', label: 'Зазор от центра' },
  { key: 'pip_opacity', label: 'Прозрачность полосок', step: 0.05 },
  { key: 'pip_outline_border', label: 'Обводка полосок' },
  { key: 'pip_outline_gap', label: 'Зазор обводки полосок' },
  { key: 'pip_outline_opacity', label: 'Прозрачность обводки', step: 0.05 },
];

const DOT_FIELDS: FieldDef[] = [
  { key: 'dot_size', label: 'Размер точки' },
  { key: 'dot_opacity', label: 'Прозрачность точки', step: 0.05 },
  { key: 'dot_outline_border', label: 'Обводка точки' },
  { key: 'dot_outline_gap', label: 'Зазор обводки точки' },
  { key: 'dot_outline_opacity', label: 'Прозрачность обводки точки', step: 0.05 },
];

function readInitialSettings(): CrosshairSettings {
  let stored: CrosshairSettings = CROSSHAIR_DEFAULTS;
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (raw) {
      const parsed: unknown = JSON.parse(raw);
      if (parsed && typeof parsed === 'object') {
        stored = normalizeCrosshairSettings(parsed as Partial<Record<keyof CrosshairSettings, unknown>>, CROSSHAIR_DEFAULTS);
      }
    }
  } catch {
    // Приватный режим или сломанное значение — начинаем с дефолтов игры.
  }
  const hash = window.location.hash;
  const queryIndex = hash.indexOf('?');
  return initialCrosshairSettings(stored, queryIndex >= 0 ? hash.slice(queryIndex + 1) : null);
}

async function copyToClipboard(text: string): Promise<boolean> {
  try {
    await navigator.clipboard.writeText(text);
    return true;
  } catch {
    try {
      const area = document.createElement('textarea');
      area.value = text;
      area.style.position = 'fixed';
      area.style.opacity = '0';
      document.body.appendChild(area);
      area.select();
      const ok = document.execCommand('copy');
      area.remove();
      return ok;
    } catch {
      return false;
    }
  }
}

function drawShape(ctx: CanvasRenderingContext2D, shape: CrosshairShape) {
  ctx.save();
  ctx.globalAlpha = shape.opacity;
  ctx.fillStyle = shape.color;
  if (shape.type === 'circle') {
    ctx.beginPath();
    ctx.arc(shape.x + shape.w / 2, shape.y + shape.h / 2, shape.w / 2, 0, Math.PI * 2);
    ctx.fill();
  } else if (shape.type === 'ring') {
    const radius = shape.w / 2;
    const inner = Math.max(0, radius - shape.border);
    ctx.beginPath();
    ctx.arc(shape.x + shape.w / 2, shape.y + shape.h / 2, radius, 0, Math.PI * 2);
    if (inner > 0) {
      ctx.arc(shape.x + shape.w / 2, shape.y + shape.h / 2, inner, 0, Math.PI * 2);
    }
    ctx.fill('evenodd');
  } else if (shape.type === 'rect') {
    ctx.fillRect(shape.x, shape.y, shape.w, shape.h);
  } else {
    const hasHole = shape.w > shape.border * 2 && shape.h > shape.border * 2;
    if (!hasHole) {
      ctx.fillRect(shape.x, shape.y, shape.w, shape.h);
    } else {
      ctx.beginPath();
      ctx.rect(shape.x, shape.y, shape.w, shape.h);
      ctx.rect(
        shape.x + shape.border,
        shape.y + shape.border,
        shape.w - shape.border * 2,
        shape.h - shape.border * 2,
      );
      ctx.fill('evenodd');
    }
  }
  ctx.restore();
}

function drawCrosshair(canvas: HTMLCanvasElement | null, layout: CrosshairLayout) {
  if (!canvas) return;
  canvas.width = layout.size;
  canvas.height = layout.size;
  const ctx = canvas.getContext('2d');
  if (!ctx) return;
  ctx.clearRect(0, 0, layout.size, layout.size);
  for (const shape of layout.shapes) drawShape(ctx, shape);
}

export function CrosshairPage() {
  const [settings, setSettings] = useState<CrosshairSettings>(readInitialSettings);
  const [screenHeight, setScreenHeight] = useState(1080);
  const [zoom, setZoom] = useState(4);
  const [background, setBackground] = useState<Background>('dark');
  const [importText, setImportText] = useState('');
  const [importLoading, setImportLoading] = useState(false);
  const [importError, setImportError] = useState<string | null>(null);
  const [importMessage, setImportMessage] = useState<string | null>(null);
  const [generated, setGenerated] = useState<{ key: string; code: string } | null>(null);
  const [codeLoading, setCodeLoading] = useState(false);
  const [codeError, setCodeError] = useState<string | null>(null);
  const [copied, setCopied] = useState<'code' | 'link' | null>(null);
  const [pngBusy, setPngBusy] = useState(false);
  const [pngError, setPngError] = useState<string | null>(null);
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const copyTimer = useRef<number | null>(null);

  const layout = useMemo(() => crosshairLayout(settings, screenHeight), [settings, screenHeight]);
  const currentKey = useMemo(() => crosshairSettingsParams(settings).toString(), [settings]);
  const visibleCode = generated?.key === currentKey ? generated.code : null;
  const shareQuery = useMemo(() => crosshairShareQuery(settings), [settings]);
  const activePreset = useMemo(
    () =>
      CROSSHAIR_PRESETS.find(
        (preset) => crosshairShareQuery(preset.settings) === shareQuery,
      )?.id ?? null,
    [shareQuery],
  );

  useEffect(() => {
    window.scrollTo(0, 0);
  }, []);

  useEffect(() => {
    const onHashChange = () => {
      const hash = window.location.hash;
      const queryIndex = hash.indexOf('?');
      if (!hash.startsWith('#/crosshair') || queryIndex < 0) return;
      setSettings(initialCrosshairSettings(CROSSHAIR_DEFAULTS, hash.slice(queryIndex + 1)));
      setImportMessage(null);
    };
    window.addEventListener('hashchange', onHashChange);
    return () => window.removeEventListener('hashchange', onHashChange);
  }, []);

  useEffect(() => {
    const query = crosshairShareQuery(settings);
    try {
      localStorage.setItem(STORAGE_KEY, JSON.stringify(settings));
    } catch {
      // Без localStorage настройки просто не переживут перезагрузку.
    }
    const url = `${window.location.pathname}${window.location.search}#/crosshair${query ? `?${query}` : ''}`;
    window.history.replaceState(null, '', url);
  }, [settings]);

  useEffect(() => {
    drawCrosshair(canvasRef.current, layout);
  }, [layout]);

  useEffect(() => {
    setCodeError(null);
  }, [currentKey]);

  useEffect(
    () => () => {
      if (copyTimer.current != null) window.clearTimeout(copyTimer.current);
    },
    [],
  );

  const updateField = (key: keyof CrosshairSettings, value: unknown) => {
    setSettings((previous) =>
      normalizeCrosshairSettings({ [key]: value } as Partial<Record<keyof CrosshairSettings, unknown>>, previous),
    );
    setImportMessage(null);
  };

  const setColor = (prefix: 'color' | 'outline_color', rgb: { r: number; g: number; b: number }) => {
    const patch = {
      [`${prefix}_r`]: rgb.r,
      [`${prefix}_g`]: rgb.g,
      [`${prefix}_b`]: rgb.b,
    } as Partial<Record<keyof CrosshairSettings, unknown>>;
    setSettings((previous) => normalizeCrosshairSettings(patch, previous));
    setImportMessage(null);
  };

  const applyPreset = (preset: CrosshairPreset) => {
    setSettings(normalizeCrosshairSettings(preset.settings, CROSSHAIR_DEFAULTS));
    setImportMessage(null);
  };

  const resetSettings = () => {
    setSettings(CROSSHAIR_DEFAULTS);
    setImportMessage(null);
  };

  const flashCopied = (target: 'code' | 'link') => {
    setCopied(target);
    if (copyTimer.current != null) window.clearTimeout(copyTimer.current);
    copyTimer.current = window.setTimeout(() => setCopied(null), 2000);
  };

  const handleImport = async (event: FormEvent) => {
    event.preventDefault();
    const source = importText.trim();
    if (!source) return;
    setImportLoading(true);
    setImportError(null);
    setImportMessage(null);
    try {
      const decoded = await getCrosshairSettingsFromCode(source);
      setSettings(normalizeCrosshairSettings(decoded, CROSSHAIR_DEFAULTS));
      setImportText('');
      setImportMessage('Код разобран — настройки применены.');
    } catch (caught) {
      if (caught instanceof ApiError && caught.status === 400) {
        setImportError(
          'Не удалось распознать код. Нужен код вида DL.… или команды citadel_crosshair_… — проверьте, что скопировали его целиком.',
        );
      } else {
        setImportError(caught instanceof Error ? caught.message : 'Не удалось разобрать код прицела.');
      }
    } finally {
      setImportLoading(false);
    }
  };

  const handleGenerateCode = async () => {
    const requestKey = currentKey;
    setCodeLoading(true);
    setCodeError(null);
    try {
      const code = await getCrosshairCode(settings);
      setGenerated({ key: requestKey, code });
    } catch (caught) {
      setCodeError(caught instanceof Error ? caught.message : 'Не удалось получить код прицела.');
    } finally {
      setCodeLoading(false);
    }
  };

  const handleCopyCode = async () => {
    if (!visibleCode) return;
    const ok = await copyToClipboard(visibleCode);
    if (ok) flashCopied('code');
    else setCodeError('Не удалось скопировать код. Выделите текст и скопируйте его вручную.');
  };

  const handleCopyLink = async () => {
    const url = `${window.location.origin}${window.location.pathname}#/crosshair${shareQuery ? `?${shareQuery}` : ''}`;
    const ok = await copyToClipboard(url);
    if (ok) flashCopied('link');
    else setPngError('Не удалось скопировать ссылку. Скопируйте адрес из строки браузера.');
  };

  const handleDownloadPng = async () => {
    setPngBusy(true);
    setPngError(null);
    try {
      const url = getCrosshairImageUrl(settings, screenHeight, 8);
      const response = await fetch(url, { signal: AbortSignal.timeout(15000) });
      if (!response.ok) {
        throw new Error(
          response.status === 429
            ? 'Слишком много запросов к Deadlock API. Подождите немного и повторите.'
            : `Deadlock API не смог отрисовать PNG (ошибка ${response.status}).`,
        );
      }
      const blob = await response.blob();
      const objectUrl = URL.createObjectURL(blob);
      const link = document.createElement('a');
      link.href = objectUrl;
      link.download = `dlstats-crosshair-${screenHeight}p.png`;
      document.body.appendChild(link);
      link.click();
      link.remove();
      window.setTimeout(() => URL.revokeObjectURL(objectUrl), 1000);
    } catch (caught) {
      const message =
        caught instanceof DOMException && caught.name === 'TimeoutError'
          ? 'Deadlock API не ответил вовремя. Попробуйте ещё раз.'
          : caught instanceof Error
            ? caught.message
            : 'Не удалось скачать PNG.';
      setPngError(message);
    } finally {
      setPngBusy(false);
    }
  };

  return (
    <PageShell>
      <PageHead
        className="crosshair-hero"
        eyebrow="Мастерская прицела · Deadlock API"
        title={
          <>
            Прицелы <span>Deadlock</span>
          </>
        }
        lead="Соберите прицел ползунками, посмотрите его в масштабе 1×–8× на тёмном, светлом или игровом фоне, импортируйте чужой код и получите готовый DL-код и PNG."
        updated="предпросмотр считается локально"
        actions={
          <button type="button" className="btn btn--ghost btn--sm" onClick={resetSettings}>
            <RotateCcw size={14} aria-hidden /> Сбросить
          </button>
        }
      />

      <div className="container page-container crosshair-page">
        <div className="crosshair-layout">
          <section className="panel crosshair-controls" aria-labelledby="crosshair-controls-title">
            <div className="crosshair-panel-head">
              <div>
                <p className="panel__eyebrow">Настройки игры</p>
                <h2 id="crosshair-controls-title">Соберите свой прицел</h2>
              </div>
              <span className="crosshair-badge">20 параметров</span>
            </div>

            <div className="crosshair-presets" role="group" aria-label="Пресеты прицела">
              {CROSSHAIR_PRESETS.map((preset) => (
                <button
                  key={preset.id}
                  type="button"
                  className={`crosshair-preset ${activePreset === preset.id ? 'is-active' : ''}`}
                  aria-pressed={activePreset === preset.id}
                  title={preset.hint}
                  onClick={() => applyPreset(preset)}
                >
                  {preset.name}
                </button>
              ))}
            </div>

            <div className="crosshair-group">
              <h3>Полоски</h3>
              <div className="crosshair-fields">
                {PIP_FIELDS.map((field) => (
                  <RangeInput
                    key={field.key}
                    field={field}
                    value={settings[field.key]}
                    onChange={(value) => updateField(field.key, value)}
                  />
                ))}
              </div>
              <label className="crosshair-toggle">
                <input
                  type="checkbox"
                  checked={settings.pip_gap_static}
                  onChange={(event) => updateField('pip_gap_static', event.target.checked)}
                />
                <span>
                  <strong>Фиксированный зазор</strong>
                  <small>Полоски не разлетаются вместе с разбросом оружия</small>
                </span>
              </label>
            </div>

            <div className="crosshair-group">
              <h3>Точка</h3>
              <div className="crosshair-fields">
                {DOT_FIELDS.map((field) => (
                  <RangeInput
                    key={field.key}
                    field={field}
                    value={settings[field.key]}
                    onChange={(value) => updateField(field.key, value)}
                  />
                ))}
              </div>
            </div>

            <div className="crosshair-group">
              <h3>Цвета</h3>
              <div className="crosshair-colors">
                <ColorInput
                  label="Основной цвет"
                  r={settings.color_r}
                  g={settings.color_g}
                  b={settings.color_b}
                  onChange={(rgb) => setColor('color', rgb)}
                />
                <ColorInput
                  label="Цвет обводки"
                  r={settings.outline_color_r}
                  g={settings.outline_color_g}
                  b={settings.outline_color_b}
                  onChange={(rgb) => setColor('outline_color', rgb)}
                />
              </div>
              <label className="crosshair-toggle">
                <input
                  type="checkbox"
                  checked={settings.themed}
                  onChange={(event) => updateField('themed', event.target.checked)}
                />
                <span>
                  <strong>Прицел героя (themed)</strong>
                  <small>В игре использовать прицел выбранного героя; предпросмотр и PNG показывают ваши настройки</small>
                </span>
              </label>
            </div>
          </section>

          <aside className="crosshair-side">
            <section className="panel crosshair-preview-panel" aria-labelledby="crosshair-preview-title">
              <div className="crosshair-panel-head">
                <div>
                  <p className="panel__eyebrow">Предпросмотр</p>
                  <h2 id="crosshair-preview-title">Как это выглядит</h2>
                </div>
                <span className="crosshair-badge crosshair-badge--quiet">локально</span>
              </div>

              <div className={`crosshair-stage crosshair-stage--${background}`}>
                <div
                  className="crosshair-canvas-wrap"
                  style={{ width: `min(100%, ${Math.max(layout.size * zoom, 16)}px)` }}
                >
                  <canvas
                    ref={canvasRef}
                    className="crosshair-canvas"
                    role="img"
                    aria-label={`Предпросмотр прицела, ${layout.size} на ${layout.size} пикселей`}
                  />
                </div>
                {layout.shapes.length === 0 && (
                  <span className="crosshair-stage__empty">Все элементы скрыты</span>
                )}
              </div>

              <div className="crosshair-preview-controls">
                <div className="crosshair-control-row">
                  <span>Экран</span>
                  <div className="crosshair-segment" role="group" aria-label="Высота экрана">
                    {SCREEN_HEIGHTS.map((option) => (
                      <button
                        key={option.value}
                        type="button"
                        className={screenHeight === option.value ? 'is-active' : ''}
                        aria-pressed={screenHeight === option.value}
                        onClick={() => setScreenHeight(option.value)}
                      >
                        {option.label}
                      </button>
                    ))}
                  </div>
                </div>
                <div className="crosshair-control-row">
                  <span>Масштаб</span>
                  <div className="crosshair-segment" role="group" aria-label="Масштаб предпросмотра">
                    {ZOOMS.map((value) => (
                      <button
                        key={value}
                        type="button"
                        className={zoom === value ? 'is-active' : ''}
                        aria-pressed={zoom === value}
                        onClick={() => setZoom(value)}
                      >
                        {value}×
                      </button>
                    ))}
                  </div>
                </div>
                <div className="crosshair-control-row">
                  <span>Фон</span>
                  <div className="crosshair-segment" role="group" aria-label="Фон предпросмотра">
                    {(
                      [
                        ['dark', 'Тёмный'],
                        ['light', 'Светлый'],
                        ['game', 'Игра'],
                      ] as [Background, string][]
                    ).map(([value, label]) => (
                      <button
                        key={value}
                        type="button"
                        className={background === value ? 'is-active' : ''}
                        aria-pressed={background === value}
                        onClick={() => setBackground(value)}
                      >
                        {label}
                      </button>
                    ))}
                  </div>
                </div>
              </div>
              <p className="crosshair-preview-note">
                Холст {layout.size}×{layout.size} px · {screenHeight}p · масштаб {zoom}×
              </p>
            </section>

            <section className="panel crosshair-export-panel" aria-labelledby="crosshair-export-title">
              <div className="crosshair-panel-head">
                <div>
                  <p className="panel__eyebrow">Обмен</p>
                  <h2 id="crosshair-export-title">Код и картинка</h2>
                </div>
              </div>

              <form className="crosshair-import" onSubmit={handleImport}>
                <label htmlFor="crosshair-import-input">Импорт кода или консольных команд</label>
                <textarea
                  id="crosshair-import-input"
                  rows={3}
                  value={importText}
                  onChange={(event) => setImportText(event.target.value)}
                  placeholder="DL.AQ… или citadel_crosshair_dot_size 4; …"
                  spellCheck={false}
                />
                <div className="crosshair-actions">
                  <button
                    type="submit"
                    className="btn btn--primary btn--sm"
                    disabled={importLoading || !importText.trim()}
                  >
                    {importLoading && <RefreshCw size={14} className="spin" aria-hidden />}
                    Разобрать код
                  </button>
                </div>
                {importLoading && <LoadingBanner compact label="Читаем код прицела…" />}
                {importError && (
                  <p className="crosshair-status crosshair-status--error" role="alert">
                    {importError}
                  </p>
                )}
                {importMessage && (
                  <p className="crosshair-status crosshair-status--ok" role="status">
                    {importMessage}
                  </p>
                )}
              </form>

              <div className="crosshair-export-block">
                <div className="crosshair-export-head">
                  <h3>Код для игры</h3>
                  <span>DL.…</span>
                </div>
                {visibleCode ? (
                  <textarea
                    className="crosshair-code"
                    readOnly
                    rows={3}
                    value={visibleCode}
                    aria-label="Код прицела"
                    onFocus={(event) => event.currentTarget.select()}
                  />
                ) : (
                  <div className="crosshair-code crosshair-code--empty">
                    Нажмите «Получить код», чтобы сгенерировать DL-код текущих настроек.
                  </div>
                )}
                <div className="crosshair-actions">
                  <button
                    type="button"
                    className="btn btn--primary btn--sm"
                    onClick={handleGenerateCode}
                    disabled={codeLoading}
                  >
                    <RefreshCw size={14} className={codeLoading ? 'spin' : ''} aria-hidden />
                    {visibleCode ? 'Обновить код' : 'Получить код'}
                  </button>
                  <button
                    type="button"
                    className="btn btn--ghost btn--sm"
                    onClick={handleCopyCode}
                    disabled={!visibleCode}
                  >
                    {copied === 'code' ? <Check size={14} aria-hidden /> : <Copy size={14} aria-hidden />}
                    {copied === 'code' ? 'Код скопирован' : 'Копировать код'}
                  </button>
                </div>
                {codeError && (
                  <p className="crosshair-status crosshair-status--error" role="alert">
                    {codeError}
                  </p>
                )}
              </div>

              <div className="crosshair-export-block">
                <div className="crosshair-export-head">
                  <h3>Картинка и ссылка</h3>
                  <span>PNG 8×</span>
                </div>
                <div className="crosshair-actions">
                  <button
                    type="button"
                    className="btn btn--ghost btn--sm"
                    onClick={handleDownloadPng}
                    disabled={pngBusy}
                  >
                    {pngBusy ? (
                      <RefreshCw size={14} className="spin" aria-hidden />
                    ) : (
                      <Download size={14} aria-hidden />
                    )}
                    {pngBusy ? 'Рисуем PNG…' : 'Скачать PNG'}
                  </button>
                  <button type="button" className="btn btn--ghost btn--sm" onClick={handleCopyLink}>
                    {copied === 'link' ? <Check size={14} aria-hidden /> : <Link size={14} aria-hidden />}
                    {copied === 'link' ? 'Ссылка скопирована' : 'Копировать ссылку'}
                  </button>
                </div>
                {pngError && (
                  <p className="crosshair-status crosshair-status--error" role="alert">
                    {pngError}
                  </p>
                )}
              </div>

              <p className="crosshair-apply-hint">
                <strong>Как применить:</strong> в Deadlock откройте «Настройки → Игра → Прицел» и вставьте DL-код в поле
                прицела.
              </p>
            </section>
          </aside>
        </div>
      </div>
      <MoreTools current="#/crosshair" />
    </PageShell>
  );
}

function RangeInput({
  field,
  value,
  onChange,
}: {
  field: FieldDef;
  value: number;
  onChange: (value: number) => void;
}) {
  const [min, max] = CROSSHAIR_LIMITS[field.key];
  const step = field.step ?? 1;
  const id = `crosshair-${field.key}`;
  return (
    <div className="crosshair-field">
      <div className="crosshair-field__head">
        <label htmlFor={`${id}-range`}>{field.label}</label>
        <input
          className="crosshair-field__num"
          type="number"
          min={min}
          max={max}
          step={step}
          value={value}
          aria-label={`${field.label}: точное значение`}
          onChange={(event) => {
            const next = Number(event.target.value);
            if (event.target.value !== '' && Number.isFinite(next)) onChange(next);
          }}
        />
      </div>
      <input
        id={`${id}-range`}
        type="range"
        min={min}
        max={max}
        step={step}
        value={value}
        onChange={(event) => onChange(Number(event.target.value))}
      />
    </div>
  );
}

function ColorInput({
  label,
  r,
  g,
  b,
  onChange,
}: {
  label: string;
  r: number;
  g: number;
  b: number;
  onChange: (rgb: { r: number; g: number; b: number }) => void;
}) {
  const hex = rgbToHex(r, g, b);
  return (
    <label className="crosshair-color">
      <span>{label}</span>
      <span className="crosshair-color__control">
        <input
          type="color"
          value={hex}
          aria-label={label}
          onChange={(event) => {
            const rgb = hexToRgb(event.target.value);
            if (rgb) onChange(rgb);
          }}
        />
        <code>{hex.toUpperCase()}</code>
      </span>
    </label>
  );
}
