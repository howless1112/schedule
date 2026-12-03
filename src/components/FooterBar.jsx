import { RefreshCw, WifiOff } from 'lucide-react';
import { formatUpdatedAt } from '../utils/time';
import { hapticSelection } from '../utils/telegram';

export default function FooterBar({ updatedAt, fromCache, isRefreshing, onRefresh }) {
  return (
    <footer
      className="mt-6 pt-3 pb-2 flex items-center justify-between gap-3 text-[12px]"
      style={{ color: 'var(--tg-theme-hint-color)' }}
    >
      <div className="flex items-center gap-2 min-w-0">
        {fromCache && (
          <span
            className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[11px] font-medium shrink-0"
            style={{
              backgroundColor: 'rgba(245, 158, 11, 0.14)',
              color: '#d97706',
            }}
          >
            <WifiOff className="w-3 h-3" />
            Кэш
          </span>
        )}
        <span className="truncate">
          Обновлено: {formatUpdatedAt(updatedAt)}
        </span>
      </div>

      <button
        type="button"
        disabled={isRefreshing}
        onClick={() => {
          hapticSelection();
          onRefresh();
        }}
        className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-full font-medium shrink-0 transition-all active:scale-95 disabled:opacity-60"
        style={{
          backgroundColor: 'var(--tg-theme-secondary-bg-color)',
          color: 'var(--tg-theme-text-color)',
        }}
      >
        <RefreshCw className={`w-3.5 h-3.5 ${isRefreshing ? 'animate-spin' : ''}`} />
        <span>{isRefreshing ? 'Обновление…' : 'Обновить'}</span>
      </button>
    </footer>
  );
}
