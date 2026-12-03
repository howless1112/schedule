import { ChevronLeft, ChevronRight } from 'lucide-react';
import { addDaysIso, formatWeekRange, getWeekDays } from '../utils/time';
import { hapticSelection } from '../utils/telegram';

export default function WeekCalendar({
  mondayIso,
  selectedDateIso,
  todayIso,
  groupSchedule,
  onSelectDate,
  onChangeWeek,
}) {
  const days = getWeekDays(mondayIso);
  const weekRangeLabel = formatWeekRange(mondayIso);

  const handleDaySelect = (iso) => {
    if (iso === selectedDateIso) return;
    hapticSelection();
    onSelectDate(iso);
  };

  const handleShiftWeek = (deltaDays) => {
    hapticSelection();
    onChangeWeek(addDaysIso(mondayIso, deltaDays));
  };

  return (
    <div className="select-none">
      {/* Переключатель недель */}
      <div className="flex items-center justify-between mb-2.5 px-1">
        <button
          type="button"
          onClick={() => handleShiftWeek(-7)}
          aria-label="Предыдущая неделя"
          className="w-8 h-8 rounded-full flex items-center justify-center transition-transform active:scale-90"
          style={{
            backgroundColor: 'var(--tg-theme-secondary-bg-color)',
            color: 'var(--tg-theme-text-color)',
          }}
        >
          <ChevronLeft className="w-4 h-4" />
        </button>

        <span
          className="text-[13px] font-semibold tracking-tight"
          style={{ color: 'var(--tg-theme-hint-color)' }}
        >
          {weekRangeLabel}
        </span>

        <button
          type="button"
          onClick={() => handleShiftWeek(7)}
          aria-label="Следующая неделя"
          className="w-8 h-8 rounded-full flex items-center justify-center transition-transform active:scale-90"
          style={{
            backgroundColor: 'var(--tg-theme-secondary-bg-color)',
            color: 'var(--tg-theme-text-color)',
          }}
        >
          <ChevronRight className="w-4 h-4" />
        </button>
      </div>

      {/* Горизонтальная лента Пн–Сб */}
      <div className="flex gap-2 overflow-x-auto no-scrollbar pb-1">
        {days.map((day) => {
          const isSelected = day.iso === selectedDateIso;
          const isToday = day.iso === todayIso;
          const lessons = groupSchedule?.[day.iso] || [];
          const hasLessons = lessons.some((l) => !l.c);

          return (
            <button
              key={day.iso}
              type="button"
              onClick={() => handleDaySelect(day.iso)}
              className="flex-1 min-w-[50px] flex flex-col items-center py-2.5 px-1 rounded-2xl transition-all duration-200 active:scale-95"
              style={{
                backgroundColor: isSelected
                  ? 'var(--tg-theme-button-color)'
                  : 'var(--tg-theme-secondary-bg-color)',
                color: isSelected
                  ? 'var(--tg-theme-button-text-color)'
                  : 'var(--tg-theme-text-color)',
                boxShadow: isSelected
                  ? '0 4px 12px color-mix(in srgb, var(--tg-theme-button-color) 28%, transparent)'
                  : 'none',
                border:
                  !isSelected && isToday
                    ? '1.5px solid color-mix(in srgb, var(--tg-theme-button-color) 55%, transparent)'
                    : '1.5px solid transparent',
              }}
            >
              <span
                className="text-[11px] font-semibold uppercase tracking-wide"
                style={{
                  opacity: isSelected ? 0.9 : 0.65,
                  color: isSelected
                    ? 'var(--tg-theme-button-text-color)'
                    : isToday
                    ? 'var(--tg-theme-button-color)'
                    : 'var(--tg-theme-hint-color)',
                }}
              >
                {day.label}
              </span>

              <span className="text-[17px] font-bold tabular-nums mt-0.5 leading-snug">
                {day.dayNumber}
              </span>

              {/* Точка-индикатор наличия пар */}
              <span
                className="w-1.5 h-1.5 rounded-full mt-1 transition-opacity"
                style={{
                  opacity: hasLessons ? 1 : 0,
                  backgroundColor: isSelected
                    ? 'var(--tg-theme-button-text-color)'
                    : 'var(--tg-theme-button-color)',
                }}
              />
            </button>
          );
        })}
      </div>
    </div>
  );
}
