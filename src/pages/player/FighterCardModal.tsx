import { useEffect, useRef, useState } from 'react';
import { Download, X } from 'lucide-react';
import { CARD_HEIGHT, CARD_WIDTH, renderFighterCard, type FighterCardData } from '../../lib/fighterCard';

interface FighterCardModalProps {
  data: FighterCardData;
  onClose: () => void;
}

export function FighterCardModal({ data, onClose }: FighterCardModalProps) {
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const [status, setStatus] = useState<'loading' | 'ready' | 'error'>('loading');

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    let alive = true;
    setStatus('loading');
    renderFighterCard(canvas, data)
      .then(() => {
        if (alive) setStatus('ready');
      })
      .catch(() => {
        if (alive) setStatus('error');
      });
    return () => {
      alive = false;
    };
  }, [data]);

  useEffect(() => {
    const onKey = (event: KeyboardEvent) => {
      if (event.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [onClose]);

  const download = () => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    try {
      canvas.toBlob((blob) => {
        if (!blob) {
          setStatus('error');
          return;
        }
        const url = URL.createObjectURL(blob);
        const link = document.createElement('a');
        link.href = url;
        link.download = `dlstats-fighter-${data.accountId}.png`;
        link.click();
        URL.revokeObjectURL(url);
      }, 'image/png');
    } catch {
      setStatus('error');
    }
  };

  return (
    <div className="card-modal" role="dialog" aria-modal="true" aria-label="Карточка бойца" onClick={onClose}>
      <div className="card-modal__sheet" onClick={(event) => event.stopPropagation()}>
        <header className="card-modal__head">
          <div>
            <p className="panel__eyebrow">Карточка бойца</p>
            <h3>Готова к сохранению</h3>
          </div>
          <button type="button" className="card-modal__close" onClick={onClose} aria-label="Закрыть">
            <X size={18} aria-hidden />
          </button>
        </header>

        <div className="card-modal__preview">
          <canvas ref={canvasRef} width={CARD_WIDTH} height={CARD_HEIGHT} aria-label="Предпросмотр карточки бойца" />
          {status === 'loading' && <span className="card-modal__status">Рисуем карточку…</span>}
        </div>

        {status === 'error' && (
          <p className="card-modal__error" role="alert">
            Не удалось собрать карточку в этом браузере. Попробуйте обновить страницу.
          </p>
        )}

        <footer className="card-modal__foot">
          <p>PNG 1080×1900. Если картинки не загрузились из-за CORS, карточка всё равно соберётся с текстом.</p>
          <button type="button" className="btn btn--primary" onClick={download} disabled={status !== 'ready'}>
            <Download size={16} aria-hidden /> Скачать PNG
          </button>
        </footer>
      </div>
    </div>
  );
}
