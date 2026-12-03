import { Clock, ExternalLink, MapPin, Monitor, StickyNote, User } from 'lucide-react';
import { formatMinutes } from '../utils/time';
import { hapticSelection, openExternalLink } from '../utils/telegram';

const EDULAW_URL = 'https://edulaw.bsu.by/';

const TYPE_META = {
  lecture: {
    label: 'Лекция',
    accent: '#3b82f6',
    badgeBg: 'rgba(59, 130, 246, 0.14)',
    badgeText: '#3b82f6',
  },
  seminar: {
    label: 'Семинар',
    accent: '#10b981',
    badgeBg: 'rgba(16, 185, 129, 0.14)',
    badgeText: '#10b981',
  },
  credit: {
    label: 'Зачёт / Экз.',
    accent: '#f59e0b',
    badgeBg: 'rgba(245, 158, 11, 0.16)',
    badgeText: '#d97706',
  },
  ksr: {
    label: 'КСР / УСР',
    accent: '#f59e0b',
    badgeBg: 'rgba(245, 158, 11, 0.16)',
    badgeText: '#d97706',
  },
  consult: {
    label: 'Консультация',
    accent: '#8b5cf6',
    badgeBg: 'rgba(139, 92, 246, 0.14)',
    badgeText: '#8b5cf6',
  },
  event: {
    label: 'Кураторский / Инфо',
    accent: '#8b5cf6',
    badgeBg: 'rgba(139, 92, 246, 0.14)',
    badgeText: '#8b5cf6',
  },
  sport: {
    label: 'Физкультура',
    accent: '#06b6d4',
    badgeBg: 'rgba(6, 182, 212, 0.14)',
    badgeText: '#0891b2',
  },
};

export default function LessonCard({
  lesson,
  liveState,
  index,
  noteText = '',
  onOpenNote,
  onSelectTeacher,
}) {
  const typeInfo = TYPE_META[lesson.type] || TYPE_META.seminar;
  const isLive = liveState?.status === 'live';
  const isNext = liveState?.status === 'next';
  const isPast = liveState?.status === 'past';
  const isCancelled = Boolean(lesson.c);

  return (
    <article
      className="relative overflow-hidden rounded-2xl p-4 transition-all duration-200 animate-card-in"
      style={{
        animationDelay: `${Math.min(index, 7) * 45}ms`,
        backgroundColor: 'var(--tg-theme-secondary-bg-color)',
        opacity: isCancelled ? 0.55 : isPast ? 0.62 : 1,
        boxShadow: isLive
          ? '0 0 0 1.5px var(--tg-theme-button-color), 0 8px 24px color-mix(in srgb, var(--tg-theme-button-color) 16%, transparent)'
          : '0 1px 2px rgba(0, 0, 0, 0.03)',
      }}
    >
      {/* Цветная левая полоска-акцент */}
      <span
        aria-hidden="true"
        className="absolute left-0 top-3 bottom-3 w-1 rounded-r-full"
        style={{
          backgroundColor: isCancelled ? 'var(--tg-theme-hint-color)' : typeInfo.accent,
        }}
      />

      <div className="flex gap-3.5 pl-1.5">
        {/* Левая колонка: время начала / конца и номер пары */}
        <div className="w-[60px] shrink-0 flex flex-col justify-between py-0.5 tabular-nums">
          <div>
            <div className="text-[17px] font-bold leading-none tracking-tight">
              {lesson.s}
            </div>
            <div
              className="text-[12px] font-medium mt-1 leading-none"
              style={{ color: 'var(--tg-theme-hint-color)' }}
            >
              {lesson.e}
            </div>
          </div>

          {lesson.n && (
            <span
              className="inline-flex items-center self-start text-[11px] font-semibold mt-2.5 px-1.5 py-0.5 rounded-md"
              style={{
                backgroundColor: 'color-mix(in srgb, var(--tg-theme-hint-color) 14%, transparent)',
                color: 'var(--tg-theme-hint-color)',
              }}
            >
              {lesson.n} пара
            </span>
          )}
        </div>

        {/* Правая колонка: статус, бейдж типа, предмет, аудитория, преподаватель и заметка */}
        <div className="flex-1 min-w-0">
          <div className="flex items-start justify-between gap-2 mb-1.5">
            <div className="flex flex-wrap items-center gap-1.5 min-w-0">
              <span
                className="inline-flex items-center px-2 py-0.5 rounded-full text-[11px] font-semibold"
                style={{
                  backgroundColor: isCancelled
                    ? 'color-mix(in srgb, var(--tg-theme-hint-color) 16%, transparent)'
                    : typeInfo.badgeBg,
                  color: isCancelled ? 'var(--tg-theme-hint-color)' : typeInfo.badgeText,
                }}
              >
                {isCancelled ? 'Отменено' : typeInfo.label}
              </span>

              {isLive && (
                <span
                  className="inline-flex items-center gap-1.5 px-2 py-0.5 rounded-full text-[11px] font-semibold"
                  style={{
                    backgroundColor: 'color-mix(in srgb, var(--tg-theme-button-color) 16%, transparent)',
                    color: 'var(--tg-theme-button-color)',
                  }}
                >
                  <span
                    className="w-1.5 h-1.5 rounded-full animate-live-dot"
                    style={{ backgroundColor: 'var(--tg-theme-button-color)' }}
                  />
                  Идет сейчас · ещё {formatMinutes(liveState.minutesLeft)}
                </span>
              )}

              {isNext && (
                <span
                  className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[11px] font-semibold"
                  style={{
                    backgroundColor: 'color-mix(in srgb, var(--tg-theme-button-color) 12%, transparent)',
                    color: 'var(--tg-theme-button-color)',
                  }}
                >
                  <Clock className="w-3 h-3" />
                  Следующая через {formatMinutes(liveState.minutesUntil)}
                </span>
              )}
            </div>

            {onOpenNote && (
              <button
                type="button"
                onClick={() => {
                  hapticSelection();
                  onOpenNote(lesson);
                }}
                aria-label={noteText ? 'Редактировать заметку' : 'Добавить заметку'}
                className="w-7 h-7 -mr-1 -mt-0.5 rounded-full flex items-center justify-center shrink-0 transition-transform active:scale-90"
                style={{
                  backgroundColor: noteText
                    ? 'color-mix(in srgb, var(--tg-theme-button-color) 15%, transparent)'
                    : 'transparent',
                  color: noteText
                    ? 'var(--tg-theme-button-color)'
                    : 'var(--tg-theme-hint-color)',
                }}
              >
                <StickyNote className="w-3.5 h-3.5" />
              </button>
            )}
          </div>

          <h3
            className={`text-[15px] font-semibold leading-snug break-words ${
              isCancelled ? 'line-through' : ''
            }`}
          >
            {lesson.subj}
          </h3>

          {(lesson.r || lesson.t || lesson.url) && (
            <div
              className="flex flex-wrap items-center gap-x-3.5 gap-y-1.5 mt-2.5 text-[12.5px]"
              style={{ color: 'var(--tg-theme-hint-color)' }}
            >
              {lesson.r && (
                lesson.r.toUpperCase() === 'ОП' ? (
                  <button
                    type="button"
                    onClick={() => {
                      hapticSelection();
                      openExternalLink(EDULAW_URL);
                    }}
                    className="inline-flex items-center gap-1 font-medium underline-offset-2 hover:underline active:opacity-75"
                    style={{ color: 'var(--tg-theme-link-color)' }}
                  >
                    <Monitor className="w-3.5 h-3.5 shrink-0" />
                    <span>Дистанционно (ОП)</span>
                    <ExternalLink className="w-3 h-3 shrink-0" />
                  </button>
                ) : (
                  <span className="inline-flex items-center gap-1 font-medium">
                    <MapPin className="w-3.5 h-3.5 shrink-0" />
                    <span>ауд. {lesson.r}</span>
                  </span>
                )
              )}

              {lesson.t && (
                onSelectTeacher ? (
                  <button
                    type="button"
                    onClick={() => {
                      hapticSelection();
                      onSelectTeacher(lesson.t);
                    }}
                    className="inline-flex items-center gap-1 min-w-0 underline-offset-2 hover:underline active:opacity-75"
                    style={{ color: 'var(--tg-theme-hint-color)' }}
                  >
                    <User className="w-3.5 h-3.5 shrink-0" />
                    <span className="truncate">{lesson.t}</span>
                  </button>
                ) : (
                  <span className="inline-flex items-center gap-1 min-w-0">
                    <User className="w-3.5 h-3.5 shrink-0" />
                    <span className="truncate">{lesson.t}</span>
                  </span>
                )
              )}

              {lesson.url && (
                <button
                  type="button"
                  onClick={() => {
                    hapticSelection();
                    openExternalLink(lesson.url);
                  }}
                  className="inline-flex items-center gap-1 font-medium underline-offset-2 hover:underline"
                  style={{ color: 'var(--tg-theme-link-color)' }}
                >
                  <ExternalLink className="w-3.5 h-3.5 shrink-0" />
                  <span>Подключиться</span>
                </button>
              )}
            </div>
          )}

          {/* Превью сохранённой заметки */}
          {noteText && (
            <button
              type="button"
              onClick={() => {
                hapticSelection();
                onOpenNote?.(lesson);
              }}
              className="mt-2.5 w-full text-left rounded-xl px-2.5 py-2 text-[12.5px] leading-snug border-l-2 transition-opacity active:opacity-75"
              style={{
                borderColor: 'var(--tg-theme-button-color)',
                backgroundColor:
                  'color-mix(in srgb, var(--tg-theme-button-color) 10%, var(--tg-theme-bg-color))',
                color: 'var(--tg-theme-text-color)',
              }}
            >
              {noteText}
            </button>
          )}

          {/* Прогресс-бар текущей пары */}
          {isLive && (
            <div className="mt-3">
              <div
                className="h-1.5 w-full rounded-full overflow-hidden"
                style={{
                  backgroundColor:
                    'color-mix(in srgb, var(--tg-theme-button-color) 16%, transparent)',
                }}
              >
                <div
                  className="h-full rounded-full transition-all duration-500"
                  style={{
                    width: `${liveState.progress}%`,
                    backgroundColor: 'var(--tg-theme-button-color)',
                  }}
                />
              </div>
            </div>
          )}
        </div>
      </div>
    </article>
  );
}
