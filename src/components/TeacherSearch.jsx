import { useEffect, useMemo, useState } from 'react';
import {
  ArrowLeft,
  BookOpen,
  ExternalLink,
  MapPin,
  Monitor,
  Search,
  Users,
  X,
} from 'lucide-react';
import {
  buildTeacherIndex,
  getTeacherLiveStatus,
  normalizeSearchStr,
  teacherCanonicalKey,
} from '../utils/teachers';
import { formatHumanDate, toIsoDate } from '../utils/time';
import { hapticSelection, openExternalLink } from '../utils/telegram';

const EDULAW_URL = 'https://edulaw.bsu.by/';

export default function TeacherSearch({
  scheduleData,
  selectedGroupId,
  minskNow,
  initialTeacherName = null,
  onClearInitialTeacher,
}) {
  const [query, setQuery] = useState('');
  const [selectedTeacherKey, setSelectedTeacherKey] = useState(null);
  const [showAllDates, setShowAllDates] = useState(false);

  const teachers = useMemo(
    () => buildTeacherIndex(scheduleData, selectedGroupId),
    [scheduleData, selectedGroupId]
  );

  useEffect(() => {
    if (!initialTeacherName) return;
    const targetKey = teacherCanonicalKey(initialTeacherName);
    if (targetKey) {
      setSelectedTeacherKey(targetKey);
      setShowAllDates(false);
    }
    onClearInitialTeacher?.();
  }, [initialTeacherName, onClearInitialTeacher]);

  const todayIso = toIsoDate(minskNow);

  const liveNowList = useMemo(() => {
    return teachers
      .map((t) => ({ teacher: t, live: getTeacherLiveStatus(t, minskNow) }))
      .filter((x) => x.live.isLiveNow);
  }, [teachers, minskNow]);

  const myGroupTeachers = useMemo(() => {
    return teachers.filter((t) => t.isMyGroupTeacher);
  }, [teachers]);

  const filteredTeachers = useMemo(() => {
    const q = normalizeSearchStr(query);
    if (!q) return [];
    const tokens = q.split(' ').filter(Boolean);
    return teachers
      .filter((t) => tokens.every((tok) => t.searchIndex.includes(tok)))
      .slice(0, 40);
  }, [teachers, query]);

  const activeTeacher = useMemo(() => {
    if (!selectedTeacherKey) return null;
    return teachers.find((t) => t.key === selectedTeacherKey) || null;
  }, [teachers, selectedTeacherKey]);

  const activeTeacherLive = useMemo(() => {
    if (!activeTeacher) return null;
    return getTeacherLiveStatus(activeTeacher, minskNow);
  }, [activeTeacher, minskNow]);

  const groupedTeacherLessons = useMemo(() => {
    if (!activeTeacher) return [];
    const filtered = showAllDates
      ? activeTeacher.lessons
      : activeTeacher.lessons.filter((l) => l.dateIso >= todayIso);

    const byDate = new Map();
    for (const l of filtered) {
      if (!byDate.has(l.dateIso)) byDate.set(l.dateIso, []);
      byDate.get(l.dateIso).push(l);
    }
    return Array.from(byDate.entries());
  }, [activeTeacher, showAllDates, todayIso]);

  // Детальный экран выбранного преподавателя
  if (activeTeacher) {
    return (
      <div className="animate-view-fade">
        <div className="flex items-center gap-2.5 mb-4">
          <button
            type="button"
            onClick={() => {
              hapticSelection();
              setSelectedTeacherKey(null);
            }}
            aria-label="Назад к поиску"
            className="w-9 h-9 rounded-full flex items-center justify-center shrink-0 active:scale-90 transition-transform"
            style={{
              backgroundColor: 'var(--tg-theme-secondary-bg-color)',
              color: 'var(--tg-theme-text-color)',
            }}
          >
            <ArrowLeft className="w-4 h-4" />
          </button>

          <div className="min-w-0 flex-1">
            <h2 className="text-[18px] font-bold leading-tight truncate">
              {activeTeacher.name}
            </h2>
            <p
              className="text-[12px] truncate mt-0.5"
              style={{ color: 'var(--tg-theme-hint-color)' }}
            >
              {activeTeacher.subjects.slice(0, 2).join(' · ')}
              {activeTeacher.subjects.length > 2
                ? ` (+${activeTeacher.subjects.length - 2})`
                : ''}
            </p>
          </div>
        </div>

        {/* Плашка если преподаватель ведёт пару прямо сейчас */}
        {activeTeacherLive?.isLiveNow && activeTeacherLive.liveLesson && (
          <div
            className="rounded-2xl p-3.5 mb-4 flex items-center justify-between gap-3"
            style={{
              backgroundColor:
                'color-mix(in srgb, var(--tg-theme-button-color) 14%, var(--tg-theme-secondary-bg-color))',
              border: '1px solid color-mix(in srgb, var(--tg-theme-button-color) 40%, transparent)',
            }}
          >
            <div className="min-w-0">
              <div
                className="inline-flex items-center gap-1.5 text-[11.5px] font-semibold"
                style={{ color: 'var(--tg-theme-button-color)' }}
              >
                <span
                  className="w-1.5 h-1.5 rounded-full animate-live-dot"
                  style={{ backgroundColor: 'var(--tg-theme-button-color)' }}
                />
                Идёт пара сейчас ({activeTeacherLive.liveLesson.s}–{activeTeacherLive.liveLesson.e})
              </div>
              <div className="text-[13.5px] font-semibold truncate mt-0.5">
                {activeTeacherLive.liveLesson.subj}
              </div>
              <div
                className="text-[12px] mt-0.5"
                style={{ color: 'var(--tg-theme-hint-color)' }}
              >
                {activeTeacherLive.liveLesson.groupLabel}
              </div>
            </div>
            {activeTeacherLive.liveLesson.r && (
              <span
                className="px-2.5 py-1 rounded-xl text-[12px] font-bold shrink-0"
                style={{
                  backgroundColor: 'var(--tg-theme-button-color)',
                  color: 'var(--tg-theme-button-text-color)',
                }}
              >
                {activeTeacherLive.liveLesson.r.toUpperCase() === 'ОП'
                  ? 'ОП'
                  : `ауд. ${activeTeacherLive.liveLesson.r}`}
              </span>
            )}
          </div>
        )}

        {/* Фильтр дат */}
        <div
          className="grid grid-cols-2 gap-1.5 p-1 rounded-2xl mb-4"
          style={{ backgroundColor: 'var(--tg-theme-secondary-bg-color)' }}
        >
          {[
            { id: false, label: 'Ближайшие дни' },
            { id: true, label: 'Все даты базы' },
          ].map((opt) => {
            const active = showAllDates === opt.id;
            return (
              <button
                key={String(opt.id)}
                type="button"
                onClick={() => {
                  hapticSelection();
                  setShowAllDates(opt.id);
                }}
                className="py-2 rounded-xl text-[13px] font-semibold transition-all active:scale-[0.98]"
                style={{
                  backgroundColor: active ? 'var(--tg-theme-button-color)' : 'transparent',
                  color: active
                    ? 'var(--tg-theme-button-text-color)'
                    : 'var(--tg-theme-text-color)',
                }}
              >
                {opt.label}
              </button>
            );
          })}
        </div>

        {groupedTeacherLessons.length === 0 ? (
          <div
            className="rounded-2xl p-6 text-center text-[13.5px]"
            style={{
              backgroundColor: 'var(--tg-theme-secondary-bg-color)',
              color: 'var(--tg-theme-hint-color)',
            }}
          >
            На ближайшие дни пар нет. Попробуйте переключить на «Все даты базы».
          </div>
        ) : (
          <div className="space-y-4">
            {groupedTeacherLessons.map(([dateIso, items]) => (
              <section key={dateIso}>
                <div className="flex items-center gap-2 mb-2 px-0.5">
                  <h3 className="text-[13px] font-semibold">
                    {formatHumanDate(dateIso)}
                  </h3>
                  {dateIso === todayIso && (
                    <span
                      className="text-[10.5px] font-semibold px-2 py-0.5 rounded-full"
                      style={{
                        backgroundColor:
                          'color-mix(in srgb, var(--tg-theme-button-color) 14%, transparent)',
                        color: 'var(--tg-theme-button-color)',
                      }}
                    >
                      Сегодня
                    </span>
                  )}
                </div>

                <div className="space-y-2">
                  {items.map((item, idx) => (
                    <div
                      key={`${dateIso}-${item.s}-${item.subj}-${idx}`}
                      className="rounded-2xl p-3.5 flex gap-3"
                      style={{
                        backgroundColor: 'var(--tg-theme-secondary-bg-color)',
                        opacity: item.c ? 0.55 : 1,
                      }}
                    >
                      <div className="w-[54px] shrink-0 tabular-nums">
                        <div className="text-[15px] font-bold leading-none">
                          {item.s}
                        </div>
                        <div
                          className="text-[11.5px] mt-1 leading-none"
                          style={{ color: 'var(--tg-theme-hint-color)' }}
                        >
                          {item.e}
                        </div>
                      </div>

                      <div className="flex-1 min-w-0">
                        <div className="text-[14px] font-semibold leading-snug break-words">
                          {item.subj}
                        </div>
                        <div
                          className="flex flex-wrap items-center gap-x-3 gap-y-1 mt-1.5 text-[12px]"
                          style={{ color: 'var(--tg-theme-hint-color)' }}
                        >
                          {item.r &&
                            (item.r.toUpperCase() === 'ОП' ? (
                              <button
                                type="button"
                                onClick={() => {
                                  hapticSelection();
                                  openExternalLink(EDULAW_URL);
                                }}
                                className="inline-flex items-center gap-1 font-medium underline-offset-2 hover:underline"
                                style={{ color: 'var(--tg-theme-link-color)' }}
                              >
                                <Monitor className="w-3.5 h-3.5 shrink-0" />
                                <span>Дистанционно (ОП)</span>
                                <ExternalLink className="w-3 h-3 shrink-0" />
                              </button>
                            ) : (
                              <span className="inline-flex items-center gap-1 font-medium">
                                <MapPin className="w-3.5 h-3.5 shrink-0" />
                                <span>ауд. {item.r}</span>
                              </span>
                            ))}

                          <span className="inline-flex items-center gap-1">
                            <Users className="w-3.5 h-3.5 shrink-0" />
                            <span>{item.groupLabel}</span>
                          </span>
                        </div>
                      </div>
                    </div>
                  ))}
                </div>
              </section>
            ))}
          </div>
        )}
      </div>
    );
  }

  const handleOpenTeacher = (key) => {
    hapticSelection();
    setSelectedTeacherKey(key);
    setShowAllDates(false);
  };

  return (
    <div className="animate-view-fade">
      {/* Поле поиска */}
      <div className="relative mb-4">
        <Search
          className="w-4 h-4 absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none"
          style={{ color: 'var(--tg-theme-hint-color)' }}
        />
        <input
          type="text"
          value={query}
          onChange={(e) => setQuery(e.target.value)}
          placeholder="Фамилия преподавателя или предмет…"
          className="w-full pl-10 pr-10 py-3 rounded-2xl text-[14.5px] outline-none border transition-colors"
          style={{
            backgroundColor: 'var(--tg-theme-secondary-bg-color)',
            color: 'var(--tg-theme-text-color)',
            borderColor: 'var(--card-border)',
          }}
        />
        {query && (
          <button
            type="button"
            onClick={() => {
              hapticSelection();
              setQuery('');
            }}
            aria-label="Очистить поиск"
            className="w-7 h-7 rounded-full flex items-center justify-center absolute right-2.5 top-1/2 -translate-y-1/2 active:scale-90"
            style={{ color: 'var(--tg-theme-hint-color)' }}
          >
            <X className="w-4 h-4" />
          </button>
        )}
      </div>

      {/* Результаты поиска */}
      {query.trim() ? (
        filteredTeachers.length === 0 ? (
          <div
            className="rounded-2xl p-6 text-center text-[13.5px]"
            style={{
              backgroundColor: 'var(--tg-theme-secondary-bg-color)',
              color: 'var(--tg-theme-hint-color)',
            }}
          >
            Никого не найдено по запросу «{query}»
          </div>
        ) : (
          <div className="space-y-2">
            {filteredTeachers.map((t) => {
              const live = getTeacherLiveStatus(t, minskNow);
              return (
                <button
                  key={t.key}
                  type="button"
                  onClick={() => handleOpenTeacher(t.key)}
                  className="w-full text-left rounded-2xl p-3.5 flex items-center justify-between gap-3 transition-transform active:scale-[0.985]"
                  style={{ backgroundColor: 'var(--tg-theme-secondary-bg-color)' }}
                >
                  <div className="min-w-0">
                    <div className="flex items-center gap-2">
                      <span className="text-[15px] font-semibold truncate">
                        {t.name}
                      </span>
                      {t.isMyGroupTeacher && (
                        <span
                          className="text-[10.5px] font-semibold px-1.5 py-0.5 rounded-md shrink-0"
                          style={{
                            backgroundColor:
                              'color-mix(in srgb, var(--tg-theme-button-color) 14%, transparent)',
                            color: 'var(--tg-theme-button-color)',
                          }}
                        >
                          Ваша гр.
                        </span>
                      )}
                    </div>
                    <p
                      className="text-[12px] truncate mt-0.5"
                      style={{ color: 'var(--tg-theme-hint-color)' }}
                    >
                      {t.subjects.slice(0, 2).join(' · ')}
                    </p>
                  </div>

                  {live.isLiveNow && live.liveLesson ? (
                    <span
                      className="inline-flex items-center gap-1 px-2 py-1 rounded-xl text-[11px] font-semibold shrink-0"
                      style={{
                        backgroundColor:
                          'color-mix(in srgb, var(--tg-theme-button-color) 14%, transparent)',
                        color: 'var(--tg-theme-button-color)',
                      }}
                    >
                      <span
                        className="w-1.5 h-1.5 rounded-full animate-live-dot"
                        style={{ backgroundColor: 'var(--tg-theme-button-color)' }}
                      />
                      {live.liveLesson.r || 'Пара'}
                    </span>
                  ) : (
                    live.todayCount > 0 && (
                      <span
                        className="text-[11.5px] font-medium shrink-0"
                        style={{ color: 'var(--tg-theme-hint-color)' }}
                      >
                        Сегодня: {live.todayCount}
                      </span>
                    )
                  )}
                </button>
              );
            })}
          </div>
        )
      ) : (
        <div className="space-y-5">
          {/* Кто сейчас на паре */}
          {liveNowList.length > 0 && (
            <section>
              <div className="flex items-center gap-2 mb-2.5 px-1">
                <span
                  className="w-2 h-2 rounded-full animate-live-dot"
                  style={{ backgroundColor: 'var(--tg-theme-button-color)' }}
                />
                <h2
                  className="text-[12px] font-semibold uppercase tracking-wider"
                  style={{ color: 'var(--tg-theme-hint-color)' }}
                >
                  Сейчас ведут пару ({liveNowList.length})
                </h2>
              </div>

              <div className="space-y-2">
                {liveNowList.slice(0, 10).map(({ teacher, live }) => (
                  <button
                    key={teacher.key}
                    type="button"
                    onClick={() => handleOpenTeacher(teacher.key)}
                    className="w-full text-left rounded-2xl p-3 flex items-center justify-between gap-3 active:scale-[0.985] transition-transform"
                    style={{ backgroundColor: 'var(--tg-theme-secondary-bg-color)' }}
                  >
                    <div className="min-w-0">
                      <div className="text-[14px] font-semibold truncate">
                        {teacher.name}
                      </div>
                      <div
                        className="text-[12px] truncate mt-0.5"
                        style={{ color: 'var(--tg-theme-hint-color)' }}
                      >
                        {live.liveLesson.subj}
                      </div>
                    </div>
                    {live.liveLesson.r && (
                      <span
                        className="px-2 py-1 rounded-xl text-[11.5px] font-semibold shrink-0"
                        style={{
                          backgroundColor:
                            'color-mix(in srgb, var(--tg-theme-button-color) 14%, transparent)',
                          color: 'var(--tg-theme-button-color)',
                        }}
                      >
                        {live.liveLesson.r.toUpperCase() === 'ОП'
                          ? 'ОП'
                          : `ауд. ${live.liveLesson.r}`}
                      </span>
                    )}
                  </button>
                ))}
              </div>
            </section>
          )}

          {/* Преподаватели вашей группы */}
          {myGroupTeachers.length > 0 && (
            <section>
              <div className="flex items-center gap-2 mb-2.5 px-1">
                <BookOpen
                  className="w-3.5 h-3.5"
                  style={{ color: 'var(--tg-theme-hint-color)' }}
                />
                <h2
                  className="text-[12px] font-semibold uppercase tracking-wider"
                  style={{ color: 'var(--tg-theme-hint-color)' }}
                >
                  Преподаватели вашей группы
                </h2>
              </div>

              <div className="space-y-2">
                {myGroupTeachers.map((t) => (
                  <button
                    key={t.key}
                    type="button"
                    onClick={() => handleOpenTeacher(t.key)}
                    className="w-full text-left rounded-2xl p-3.5 flex items-center justify-between gap-3 active:scale-[0.985] transition-transform"
                    style={{ backgroundColor: 'var(--tg-theme-secondary-bg-color)' }}
                  >
                    <div className="min-w-0">
                      <div className="text-[14.5px] font-semibold truncate">
                        {t.name}
                      </div>
                      <div
                        className="text-[12px] truncate mt-0.5"
                        style={{ color: 'var(--tg-theme-hint-color)' }}
                      >
                        {t.subjects.slice(0, 2).join(' · ')}
                      </div>
                    </div>
                    <span
                      className="text-[12px] font-medium shrink-0"
                      style={{ color: 'var(--tg-theme-hint-color)' }}
                    >
                      {t.lessons.filter((l) => l.dateIso >= todayIso).length} пар
                    </span>
                  </button>
                ))}
              </div>
            </section>
          )}
        </div>
      )}
    </div>
  );
}
