import { useMemo } from 'react';
import {
  BookMarked,
  Clock,
  ExternalLink,
  FileSpreadsheet,
  Globe,
  GraduationCap,
  Library,
  MapPin,
  Monitor,
  Scale,
  StickyNote,
} from 'lucide-react';
import { formatHumanDate, toIsoDate } from '../utils/time';
import { hapticSelection, openExternalLink } from '../utils/telegram';

const LINK_GROUPS = [
  {
    title: 'Учёба на Юрфаке БГУ',
    items: [
      {
        title: 'Образовательный портал (ОП)',
        subtitle: 'Материалы курсов, задания, УСР и тесты',
        url: 'https://edulaw.bsu.by/',
        Icon: Monitor,
        color: '#3b82f6',
      },
      {
        title: 'Личный кабинет студента БГУ',
        subtitle: 'Успеваемость, зачётка и личные данные',
        url: 'https://student.bsu.by/',
        Icon: GraduationCap,
        color: '#10b981',
      },
      {
        title: 'Официальный сайт Юрфака БГУ',
        subtitle: 'Новости факультета, кафедры и объявления',
        url: 'https://law.bsu.by/',
        Icon: Globe,
        color: '#6366f1',
      },
      {
        title: 'Расписание на сайте (Excel)',
        subtitle: 'Исходные таблицы дневного отделения и сессии',
        url: 'https://law.bsu.by/index.php?option=com_content&view=article&id=2350&Itemid=7',
        Icon: FileSpreadsheet,
        color: '#059669',
      },
      {
        title: 'Электронная библиотека БГУ',
        subtitle: 'Учебно-методические комплексы и статьи',
        url: 'https://elib.bsu.by/',
        Icon: Library,
        color: '#8b5cf6',
      },
    ],
  },
  {
    title: 'Правовые базы Беларуси',
    items: [
      {
        title: 'Pravo.by',
        subtitle: 'Национальный правовой Интернет-портал РБ',
        url: 'https://pravo.by/',
        Icon: Scale,
        color: '#f59e0b',
      },
      {
        title: 'ЭТАЛОН-ONLINE',
        subtitle: 'Актуальные редакции кодексов и законов РБ',
        url: 'https://etalonline.by/',
        Icon: BookMarked,
        color: '#d97706',
      },
    ],
  },
  {
    title: 'Корпус на карте',
    items: [
      {
        title: 'Юрфак БГУ · ул. Ленинградская, 8',
        subtitle: 'Открыть маршрут на Яндекс Картах',
        url: 'https://yandex.by/maps/?text=%D0%9C%D0%B8%D0%BD%D1%81%D0%BA%20%D0%9B%D0%B5%D0%BD%D0%B8%D0%BD%D0%B3%D1%80%D0%B0%D0%B4%D1%81%D0%BA%D0%B0%D1%8F%208',
        Icon: MapPin,
        color: '#ef4444',
      },
    ],
  },
];

function toMin(hhmm) {
  const [h, m] = hhmm.split(':').map(Number);
  return h * 60 + m;
}

export default function UsefulLinks({
  bells = [],
  notesMap = {},
  selectedGroupId,
  minskNow,
  onJumpToDate,
}) {
  const todayIso = toIsoDate(minskNow);
  const nowMinutes = minskNow.getUTCHours() * 60 + minskNow.getUTCMinutes();

  const groupNotes = useMemo(() => {
    return Object.entries(notesMap)
      .map(([key, item]) => ({ key, ...item }))
      .filter((item) => !selectedGroupId || item.groupId === selectedGroupId)
      .sort((a, b) =>
        a.dateIso !== b.dateIso
          ? a.dateIso.localeCompare(b.dateIso)
          : String(a.start || '').localeCompare(String(b.start || ''))
      );
  }, [notesMap, selectedGroupId]);

  return (
    <div className="space-y-6 animate-view-fade">
      {/* Полезные гиперссылки */}
      {LINK_GROUPS.map((group) => (
        <section key={group.title}>
          <h2
            className="text-[12px] font-semibold uppercase tracking-wider mb-2.5 px-1"
            style={{ color: 'var(--tg-theme-hint-color)' }}
          >
            {group.title}
          </h2>

          <div className="space-y-2">
            {group.items.map(({ title, subtitle, url, Icon, color }) => (
              <button
                key={url}
                type="button"
                onClick={() => {
                  hapticSelection();
                  openExternalLink(url);
                }}
                className="w-full text-left rounded-2xl p-3.5 flex items-center gap-3.5 transition-transform active:scale-[0.985]"
                style={{ backgroundColor: 'var(--tg-theme-secondary-bg-color)' }}
              >
                <div
                  className="w-10 h-10 rounded-xl flex items-center justify-center shrink-0"
                  style={{
                    backgroundColor: `color-mix(in srgb, ${color} 15%, transparent)`,
                    color,
                  }}
                >
                  <Icon className="w-5 h-5" />
                </div>

                <div className="flex-1 min-w-0">
                  <div className="text-[14.5px] font-semibold leading-snug truncate">
                    {title}
                  </div>
                  <div
                    className="text-[12px] truncate mt-0.5"
                    style={{ color: 'var(--tg-theme-hint-color)' }}
                  >
                    {subtitle}
                  </div>
                </div>

                <ExternalLink
                  className="w-4 h-4 shrink-0"
                  style={{ color: 'var(--tg-theme-hint-color)' }}
                />
              </button>
            ))}
          </div>
        </section>
      ))}

      {/* Мои заметки к парам */}
      <section>
        <div className="flex items-center gap-1.5 mb-2.5 px-1">
          <StickyNote
            className="w-3.5 h-3.5"
            style={{ color: 'var(--tg-theme-hint-color)' }}
          />
          <h2
            className="text-[12px] font-semibold uppercase tracking-wider"
            style={{ color: 'var(--tg-theme-hint-color)' }}
          >
            Мои заметки ({groupNotes.length})
          </h2>
        </div>

        {groupNotes.length === 0 ? (
          <div
            className="rounded-2xl p-4 text-[13px] leading-relaxed"
            style={{
              backgroundColor: 'var(--tg-theme-secondary-bg-color)',
              color: 'var(--tg-theme-hint-color)',
            }}
          >
            Заметок пока нет. Нажмите на иконку заметки в любой карточке пары, чтобы
            записать ДЗ или важное напоминание.
          </div>
        ) : (
          <div className="space-y-2">
            {groupNotes.map((note) => {
              const isPast = note.dateIso && note.dateIso < todayIso;
              return (
                <button
                  key={note.key}
                  type="button"
                  onClick={() => {
                    hapticSelection();
                    if (note.dateIso) onJumpToDate(note.dateIso);
                  }}
                  className="w-full text-left rounded-2xl p-3.5 transition-transform active:scale-[0.985]"
                  style={{
                    backgroundColor: 'var(--tg-theme-secondary-bg-color)',
                    opacity: isPast ? 0.65 : 1,
                  }}
                >
                  <div className="flex items-center justify-between gap-2 mb-1">
                    <span
                      className="text-[11.5px] font-semibold"
                      style={{ color: 'var(--tg-theme-button-color)' }}
                    >
                      {note.dateIso ? formatHumanDate(note.dateIso) : ''} · {note.start}
                    </span>
                  </div>
                  <div className="text-[13px] font-semibold truncate mb-1">
                    {note.subj}
                  </div>
                  <div
                    className="text-[13px] leading-snug break-words"
                    style={{ color: 'var(--tg-theme-hint-color)' }}
                  >
                    {note.text}
                  </div>
                </button>
              );
            })}
          </div>
        )}
      </section>

      {/* Сетка звонков */}
      {bells.length > 0 && (
        <section>
          <div className="flex items-center gap-1.5 mb-2.5 px-1">
            <Clock
              className="w-3.5 h-3.5"
              style={{ color: 'var(--tg-theme-hint-color)' }}
            />
            <h2
              className="text-[12px] font-semibold uppercase tracking-wider"
              style={{ color: 'var(--tg-theme-hint-color)' }}
            >
              Сетка звонков юрфака БГУ
            </h2>
          </div>

          <div
            className="rounded-2xl p-3 grid grid-cols-3 gap-2"
            style={{ backgroundColor: 'var(--tg-theme-secondary-bg-color)' }}
          >
            {bells.map((b) => {
              const active =
                nowMinutes >= toMin(b.s) && nowMinutes < toMin(b.e);
              return (
                <div
                  key={b.n}
                  className="rounded-xl px-2.5 py-2 text-center tabular-nums"
                  style={{
                    backgroundColor: active
                      ? 'color-mix(in srgb, var(--tg-theme-button-color) 16%, transparent)'
                      : 'color-mix(in srgb, var(--tg-theme-bg-color) 60%, transparent)',
                    border: active
                      ? '1px solid var(--tg-theme-button-color)'
                      : '1px solid transparent',
                  }}
                >
                  <div
                    className="text-[11px] font-semibold"
                    style={{
                      color: active
                        ? 'var(--tg-theme-button-color)'
                        : 'var(--tg-theme-hint-color)',
                    }}
                  >
                    {b.n} пара
                  </div>
                  <div className="text-[12.5px] font-bold mt-0.5">
                    {b.s}–{b.e}
                  </div>
                </div>
              );
            })}
          </div>
        </section>
      )}
    </div>
  );
}
