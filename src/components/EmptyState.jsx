import { CalendarCheck2, Coffee } from 'lucide-react';
import { hapticSelection } from '../utils/telegram';

export default function EmptyState({ nextStudyDateLabel, onJumpToNext }) {
  return (
    <div
      className="rounded-2xl px-6 py-11 text-center flex flex-col items-center animate-view-fade"
      style={{ backgroundColor: 'var(--tg-theme-secondary-bg-color)' }}
    >
      <div
        className="w-16 h-16 rounded-full flex items-center justify-center mb-4"
        style={{
          backgroundColor: 'color-mix(in srgb, var(--tg-theme-button-color) 12%, transparent)',
          color: 'var(--tg-theme-button-color)',
        }}
      >
        <Coffee className="w-7 h-7" strokeWidth={1.8} />
      </div>

      <h3 className="text-[17px] font-semibold tracking-tight">
        Пар нет, можно отдохнуть
      </h3>
      <p
        className="text-[13.5px] mt-1.5 max-w-[260px] leading-relaxed"
        style={{ color: 'var(--tg-theme-hint-color)' }}
      >
        На выбранную дату занятия в расписании не запланированы.
      </p>

      {nextStudyDateLabel && onJumpToNext && (
        <button
          type="button"
          onClick={() => {
            hapticSelection();
            onJumpToNext();
          }}
          className="mt-5 inline-flex items-center gap-1.5 px-4 py-2 rounded-full text-[13px] font-semibold transition-transform active:scale-95"
          style={{
            backgroundColor: 'color-mix(in srgb, var(--tg-theme-button-color) 14%, transparent)',
            color: 'var(--tg-theme-button-color)',
          }}
        >
          <CalendarCheck2 className="w-4 h-4" />
          <span>Ближайшие пары: {nextStudyDateLabel}</span>
        </button>
      )}
    </div>
  );
}
