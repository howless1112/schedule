import { useEffect, useRef, useState } from 'react';
import { StickyNote, Trash2, X } from 'lucide-react';
import { formatHumanDate } from '../utils/time';
import { hapticSelection, hapticSuccess } from '../utils/telegram';

const QUICK_CHIPS = ['ДЗ: ', 'Принести кодекс', 'Коллоквиум', 'Отработка'];

export default function NoteSheet({ target, existingText = '', onSave, onDelete, onClose }) {
  const [text, setText] = useState(existingText);
  const inputRef = useRef(null);

  useEffect(() => {
    setText(existingText);
  }, [existingText, target]);

  useEffect(() => {
    const timer = setTimeout(() => {
      inputRef.current?.focus();
    }, 120);
    return () => clearTimeout(timer);
  }, []);

  if (!target) return null;

  const { lesson, dateIso } = target;
  const trimmed = text.trim();
  const hasExisting = Boolean(existingText?.trim());

  const handleSubmit = (e) => {
    e.preventDefault();
    hapticSuccess();
    if (!trimmed) {
      onDelete();
    } else {
      onSave(trimmed);
    }
  };

  const handleChipClick = (chip) => {
    hapticSelection();
    setText((prev) => {
      if (!prev.trim()) return chip;
      const sep = prev.endsWith(' ') ? '' : ', ';
      return `${prev}${sep}${chip}`.slice(0, 280);
    });
    inputRef.current?.focus();
  };

  return (
    <div className="fixed inset-0 z-50 flex items-end justify-center">
      {/* Фон */}
      <div
        className="absolute inset-0 bg-black/45 backdrop-blur-[2px] transition-opacity"
        onClick={() => {
          hapticSelection();
          onClose();
        }}
      />

      {/* Нижняя шторка */}
      <form
        onSubmit={handleSubmit}
        className="relative w-full max-w-lg rounded-t-3xl px-4 pt-3 pb-6 shadow-2xl animate-sheet-up"
        style={{
          backgroundColor: 'var(--tg-theme-bg-color)',
          paddingBottom: 'calc(20px + env(safe-area-inset-bottom, 0px))',
        }}
      >
        {/* Хэндл */}
        <div
          className="w-10 h-1 rounded-full mx-auto mb-3.5"
          style={{ backgroundColor: 'color-mix(in srgb, var(--tg-theme-hint-color) 35%, transparent)' }}
        />

        <div className="flex items-start justify-between gap-3 mb-3">
          <div className="flex items-center gap-2.5 min-w-0">
            <div
              className="w-9 h-9 rounded-xl flex items-center justify-center shrink-0"
              style={{
                backgroundColor: 'color-mix(in srgb, var(--tg-theme-button-color) 14%, transparent)',
                color: 'var(--tg-theme-button-color)',
              }}
            >
              <StickyNote className="w-4 h-4" />
            </div>
            <div className="min-w-0">
              <h3 className="text-[16px] font-bold leading-tight truncate">
                Заметка к паре
              </h3>
              <p
                className="text-[12px] truncate mt-0.5"
                style={{ color: 'var(--tg-theme-hint-color)' }}
              >
                {formatHumanDate(dateIso)} · {lesson.s}–{lesson.e}
              </p>
            </div>
          </div>

          <button
            type="button"
            onClick={() => {
              hapticSelection();
              onClose();
            }}
            aria-label="Закрыть"
            className="w-8 h-8 rounded-full flex items-center justify-center shrink-0 active:scale-90 transition-transform"
            style={{
              backgroundColor: 'var(--tg-theme-secondary-bg-color)',
              color: 'var(--tg-theme-hint-color)',
            }}
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <p
          className="text-[13px] font-medium mb-3 line-clamp-2"
          style={{ color: 'var(--tg-theme-text-color)' }}
        >
          {lesson.subj}
        </p>

        {/* Быстрые теги */}
        <div className="flex flex-wrap gap-1.5 mb-3">
          {QUICK_CHIPS.map((chip) => (
            <button
              key={chip}
              type="button"
              onClick={() => handleChipClick(chip)}
              className="px-2.5 py-1 rounded-full text-[12px] font-medium transition-transform active:scale-95"
              style={{
                backgroundColor: 'var(--tg-theme-secondary-bg-color)',
                color: 'var(--tg-theme-text-color)',
              }}
            >
              + {chip.trim()}
            </button>
          ))}
        </div>

        <textarea
          ref={inputRef}
          value={text}
          onChange={(e) => setText(e.target.value)}
          maxLength={280}
          rows={3}
          placeholder="Например: ст. 152 ГК, задачи 3–5, сдать реферат…"
          className="w-full rounded-2xl p-3.5 text-[14.5px] leading-relaxed resize-none outline-none border transition-colors"
          style={{
            backgroundColor: 'var(--tg-theme-secondary-bg-color)',
            color: 'var(--tg-theme-text-color)',
            borderColor: 'var(--card-border)',
          }}
        />

        <div className="flex items-center justify-between mt-1.5 mb-4 px-1">
          <span className="text-[11.5px]" style={{ color: 'var(--tg-theme-hint-color)' }}>
            Сохраняется в Telegram CloudStorage
          </span>
          <span
            className="text-[11.5px] tabular-nums"
            style={{ color: 'var(--tg-theme-hint-color)' }}
          >
            {text.length}/280
          </span>
        </div>

        <div className="flex gap-2.5">
          {hasExisting && (
            <button
              type="button"
              onClick={() => {
                hapticSelection();
                onDelete();
              }}
              className="px-4 py-3 rounded-2xl text-[14px] font-semibold inline-flex items-center justify-center gap-1.5 active:scale-95 transition-transform"
              style={{
                backgroundColor: 'rgba(239, 68, 68, 0.14)',
                color: '#ef4444',
              }}
            >
              <Trash2 className="w-4 h-4" />
              <span>Удалить</span>
            </button>
          )}

          <button
            type="submit"
            className="flex-1 py-3 rounded-2xl text-[15px] font-semibold active:scale-[0.98] transition-transform"
            style={{
              backgroundColor: 'var(--tg-theme-button-color)',
              color: 'var(--tg-theme-button-text-color)',
            }}
          >
            {trimmed ? 'Сохранить заметку' : 'Закрыть'}
          </button>
        </div>
      </form>
    </div>
  );
}
