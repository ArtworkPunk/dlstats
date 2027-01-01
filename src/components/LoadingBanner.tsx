/** Зин-заглушка на время загрузки тяжёлых данных: бумажная вырезка со скотчем и растром. */
export function LoadingBanner({
  label = 'Идёт загрузка информации…',
  compact = false,
}: {
  label?: string;
  compact?: boolean;
}) {
  return (
    <div className={`load-banner ${compact ? 'load-banner--compact' : ''}`} role="status" aria-live="polite">
      <span className="load-banner__tape" aria-hidden />
      <span className="load-banner__stripes" aria-hidden />
      <span className="load-banner__label">
        <span className="load-banner__dot" aria-hidden />
        {label}
      </span>
      {!compact && <span className="load-banner__note">Данные приходят из Deadlock API</span>}
    </div>
  );
}
