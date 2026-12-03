import { useCallback, useEffect, useMemo, useState } from 'react';
import { Calendar, ChevronDown, AlertCircle } from 'lucide-react';
import Onboarding from './components/Onboarding';
import WeekCalendar from './components/WeekCalendar';
import LessonCard from './components/LessonCard';
import SkeletonList from './components/SkeletonList';
import EmptyState from './components/EmptyState';
import FooterBar from './components/FooterBar';
import BottomNav from './components/BottomNav';
import NoteSheet from './components/NoteSheet';
import TeacherSearch from './components/TeacherSearch';
import UsefulLinks from './components/UsefulLinks';
import {
  hapticSelection,
  initTelegram,
  loadSavedGroup,
  saveSelectedGroup,
} from './utils/telegram';
import { fetchScheduleData, readCachedSchedule } from './utils/storage';
import { loadNotes, makeNoteKey, saveNotes } from './utils/notes';
import {
  computeDayLiveStates,
  formatHumanDate,
  getDefaultSelectedIso,
  getMinskNow,
  getMondayIso,
  toIsoDate,
} from './utils/time';

const TAB_HEADERS = {
  schedule: 'Расписание',
  teachers: 'Преподаватели',
  links: 'Полезное',
};

export default function App() {
  const [scheduleData, setScheduleData] = useState(() => readCachedSchedule());
  const [isLoading, setIsLoading] = useState(() => !readCachedSchedule());
  const [isRefreshing, setIsRefreshing] = useState(false);
  const [fromCache, setFromCache] = useState(false);
  const [loadError, setLoadError] = useState(null);

  const [selectedGroup, setSelectedGroup] = useState(null);
  const [isGroupResolved, setIsGroupResolved] = useState(false);
  const [isPickingGroup, setIsPickingGroup] = useState(false);

  const [activeTab, setActiveTab] = useState('schedule');
  const [focusedTeacherName, setFocusedTeacherName] = useState(null);

  const [notesMap, setNotesMap] = useState({});
  const [editingNote, setEditingNote] = useState(null);

  const [selectedDateIso, setSelectedDateIso] = useState(() => getDefaultSelectedIso());
  const [mondayIso, setMondayIso] = useState(() => getMondayIso(getDefaultSelectedIso()));
  const [minskNow, setMinskNow] = useState(() => getMinskNow());

  // Инициализация Telegram WebApp, восстановление группы и заметок
  useEffect(() => {
    initTelegram();
    let mounted = true;
    Promise.all([loadSavedGroup(), loadNotes()]).then(([savedGroup, savedNotes]) => {
      if (!mounted) return;
      if (savedGroup?.id) {
        setSelectedGroup(savedGroup);
      }
      if (savedNotes) {
        setNotesMap(savedNotes);
      }
      setIsGroupResolved(true);
    });
    return () => {
      mounted = false;
    };
  }, []);

  // Загрузка schedule.json с поддержкой оффлайн-кэша
  const loadSchedule = useCallback(async (force = false) => {
    if (force) {
      setIsRefreshing(true);
    } else if (!readCachedSchedule()) {
      setIsLoading(true);
    }

    try {
      const result = await fetchScheduleData(force);
      setScheduleData(result.data);
      setFromCache(result.fromCache);
      setLoadError(result.error);
    } catch (err) {
      setLoadError(
        err instanceof Error ? err.message : 'Не удалось загрузить расписание'
      );
    } finally {
      setIsLoading(false);
      setIsRefreshing(false);
    }
  }, []);

  useEffect(() => {
    loadSchedule(false);
  }, [loadSchedule]);

  // Живые часы (раз в 30 сек) для прогресс-бара текущей пары
  useEffect(() => {
    const id = setInterval(() => {
      setMinskNow(getMinskNow());
    }, 30_000);
    return () => clearInterval(id);
  }, []);

  const todayIso = toIsoDate(minskNow);
  const defaultTodayIso = getDefaultSelectedIso();

  const groupSchedule = useMemo(() => {
    if (!scheduleData?.schedules || !selectedGroup?.id) return {};
    return scheduleData.schedules[selectedGroup.id] || {};
  }, [scheduleData, selectedGroup]);

  const dayLessons = useMemo(() => {
    return groupSchedule[selectedDateIso] || [];
  }, [groupSchedule, selectedDateIso]);

  const liveStates = useMemo(() => {
    return computeDayLiveStates(dayLessons, selectedDateIso, minskNow);
  }, [dayLessons, selectedDateIso, minskNow]);

  const nextStudyDateIso = useMemo(() => {
    const dates = Object.keys(groupSchedule).sort();
    return (
      dates.find(
        (d) =>
          d > selectedDateIso &&
          (groupSchedule[d] || []).some((l) => !l.c)
      ) || null
    );
  }, [groupSchedule, selectedDateIso]);

  const groupNotesCount = useMemo(() => {
    if (!selectedGroup?.id) return 0;
    return Object.values(notesMap).filter((n) => n?.groupId === selectedGroup.id).length;
  }, [notesMap, selectedGroup]);

  const handleSelectGroup = (groupObj) => {
    setSelectedGroup(groupObj);
    saveSelectedGroup(groupObj);
    setIsPickingGroup(false);
  };

  const handleSelectDate = (iso) => {
    setSelectedDateIso(iso);
    setMondayIso(getMondayIso(iso));
  };

  const handleChangeWeek = (newMondayIso) => {
    setMondayIso(newMondayIso);
    const currentDayOffset = Math.max(
      0,
      Math.min(
        5,
        Math.round(
          (Date.parse(selectedDateIso) - Date.parse(getMondayIso(selectedDateIso))) /
            86_400_000
        )
      )
    );
    const targetDate = new Date(Date.parse(newMondayIso) + currentDayOffset * 86_400_000);
    setSelectedDateIso(targetDate.toISOString().slice(0, 10));
  };

  const handleJumpToday = () => {
    hapticSelection();
    const target = getDefaultSelectedIso();
    setSelectedDateIso(target);
    setMondayIso(getMondayIso(target));
  };

  const handleOpenNote = (lesson) => {
    if (!selectedGroup?.id) return;
    const key = makeNoteKey(selectedGroup.id, selectedDateIso, lesson);
    setEditingNote({ key, lesson, dateIso: selectedDateIso });
  };

  const handleSaveNote = (text) => {
    if (!editingNote || !selectedGroup?.id) return;
    const next = {
      ...notesMap,
      [editingNote.key]: {
        text,
        dateIso: editingNote.dateIso,
        start: editingNote.lesson.s,
        subj: editingNote.lesson.subj,
        groupId: selectedGroup.id,
        updatedAt: Date.now(),
      },
    };
    setNotesMap(saveNotes(next));
    setEditingNote(null);
  };

  const handleDeleteNote = () => {
    if (!editingNote) return;
    const next = { ...notesMap };
    delete next[editingNote.key];
    setNotesMap(saveNotes(next));
    setEditingNote(null);
  };

  const handleJumpToTeacher = (teacherName) => {
    setFocusedTeacherName(teacherName);
    setActiveTab('teachers');
  };

  const handleClearInitialTeacher = useCallback(() => {
    setFocusedTeacherName(null);
  }, []);

  if (!isGroupResolved || (isLoading && !scheduleData)) {
    return (
      <div className="min-h-screen px-4 pt-5 pb-8 max-w-lg mx-auto">
        <div className="flex items-center justify-between mb-5">
          <div className="h-7 w-36 rounded-xl skeleton-shimmer" />
          <div className="h-9 w-28 rounded-full skeleton-shimmer" />
        </div>
        <div className="h-20 rounded-2xl mb-5 skeleton-shimmer" />
        <SkeletonList />
      </div>
    );
  }

  if (!scheduleData && loadError) {
    return (
      <div className="min-h-screen px-4 flex flex-col items-center justify-center text-center max-w-lg mx-auto">
        <div
          className="w-14 h-14 rounded-full flex items-center justify-center mb-4"
          style={{
            backgroundColor: 'rgba(239, 68, 68, 0.14)',
            color: '#ef4444',
          }}
        >
          <AlertCircle className="w-7 h-7" />
        </div>
        <h2 className="text-[18px] font-bold">Не удалось загрузить базу</h2>
        <p
          className="text-[13.5px] mt-1.5 max-w-[260px]"
          style={{ color: 'var(--tg-theme-hint-color)' }}
        >
          {loadError}
        </p>
        <button
          type="button"
          onClick={() => loadSchedule(true)}
          className="mt-5 px-5 py-2.5 rounded-full text-[14px] font-semibold active:scale-95 transition-transform"
          style={{
            backgroundColor: 'var(--tg-theme-button-color)',
            color: 'var(--tg-theme-button-text-color)',
          }}
        >
          Повторить попытку
        </button>
      </div>
    );
  }

  if (!selectedGroup || isPickingGroup) {
    return (
      <Onboarding
        coursesData={scheduleData?.courses}
        initialGroup={selectedGroup}
        canCancel={Boolean(selectedGroup)}
        onSelectGroup={handleSelectGroup}
        onCancel={() => setIsPickingGroup(false)}
      />
    );
  }

  const isOnDefaultToday = selectedDateIso === defaultTodayIso;

  return (
    <div className="min-h-screen flex flex-col px-4 pt-3.5 pb-24 max-w-lg mx-auto animate-view-fade">
      {/* Шапка */}
      <header className="flex items-center justify-between gap-2 mb-4">
        <div className="min-w-0">
          <h1 className="text-[20px] font-bold tracking-tight leading-tight">
            {TAB_HEADERS[activeTab]}
          </h1>
          <p
            className="text-[12.5px] truncate mt-0.5"
            style={{ color: 'var(--tg-theme-hint-color)' }}
          >
            {selectedGroup.specialty}
          </p>
        </div>

        {/* Кнопка-пилюля быстрой смены группы */}
        <button
          type="button"
          onClick={() => {
            hapticSelection();
            setIsPickingGroup(true);
          }}
          className="inline-flex items-center gap-1.5 pl-3.5 pr-2.5 py-2 rounded-full text-[13px] font-semibold shrink-0 transition-transform active:scale-95"
          style={{
            backgroundColor: 'var(--tg-theme-secondary-bg-color)',
            color: 'var(--tg-theme-text-color)',
          }}
        >
          <span className="tabular-nums">
            {selectedGroup.course}к · {selectedGroup.number} гр.
          </span>
          <ChevronDown
            className="w-4 h-4"
            style={{ color: 'var(--tg-theme-hint-color)' }}
          />
        </button>
      </header>

      {activeTab === 'schedule' && (
        <>
          {/* Горизонтальный календарь */}
          <section className="mb-4">
            <WeekCalendar
              mondayIso={mondayIso}
              selectedDateIso={selectedDateIso}
              todayIso={todayIso}
              groupSchedule={groupSchedule}
              onSelectDate={handleSelectDate}
              onChangeWeek={handleChangeWeek}
            />
          </section>

          {/* Заголовок выбранного дня и кнопка "Сегодня" */}
          <div className="flex items-center justify-between gap-2 mb-3 px-0.5">
            <div className="flex items-center gap-2 min-w-0">
              <h2 className="text-[15px] font-semibold truncate">
                {formatHumanDate(selectedDateIso)}
              </h2>
              {selectedDateIso === todayIso && (
                <span
                  className="text-[11px] font-semibold px-2 py-0.5 rounded-full shrink-0"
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

            {!isOnDefaultToday && (
              <button
                type="button"
                onClick={handleJumpToday}
                className="inline-flex items-center gap-1 text-[12.5px] font-semibold shrink-0 px-2.5 py-1 rounded-full active:scale-95 transition-transform"
                style={{
                  color: 'var(--tg-theme-button-color)',
                  backgroundColor:
                    'color-mix(in srgb, var(--tg-theme-button-color) 10%, transparent)',
                }}
              >
                <Calendar className="w-3.5 h-3.5" />
                <span>К сегодня</span>
              </button>
            )}
          </div>

          {/* Список занятий */}
          <main className="flex-1">
            {isLoading ? (
              <SkeletonList />
            ) : dayLessons.length === 0 ? (
              <EmptyState
                nextStudyDateLabel={
                  nextStudyDateIso ? formatHumanDate(nextStudyDateIso) : null
                }
                onJumpToNext={
                  nextStudyDateIso ? () => handleSelectDate(nextStudyDateIso) : null
                }
              />
            ) : (
              <div key={selectedDateIso} className="space-y-3">
                {dayLessons.map((lesson, idx) => {
                  const noteKey = makeNoteKey(selectedGroup.id, selectedDateIso, lesson);
                  return (
                    <LessonCard
                      key={`${selectedDateIso}-${lesson.s}-${lesson.subj}-${idx}`}
                      lesson={lesson}
                      liveState={liveStates[idx]}
                      index={idx}
                      noteText={notesMap[noteKey]?.text || ''}
                      onOpenNote={handleOpenNote}
                      onSelectTeacher={handleJumpToTeacher}
                    />
                  );
                })}
              </div>
            )}
          </main>

          {/* Нижняя плашка последнего обновления */}
          <FooterBar
            updatedAt={scheduleData?.meta?.updatedAt}
            fromCache={fromCache}
            isRefreshing={isRefreshing}
            onRefresh={() => loadSchedule(true)}
          />
        </>
      )}

      {activeTab === 'teachers' && (
        <main className="flex-1">
          <TeacherSearch
            scheduleData={scheduleData}
            selectedGroupId={selectedGroup.id}
            minskNow={minskNow}
            initialTeacherName={focusedTeacherName}
            onClearInitialTeacher={handleClearInitialTeacher}
          />
        </main>
      )}

      {activeTab === 'links' && (
        <main className="flex-1">
          <UsefulLinks
            bells={scheduleData?.meta?.bells || []}
            notesMap={notesMap}
            selectedGroupId={selectedGroup.id}
            minskNow={minskNow}
            onJumpToDate={(dateIso) => {
              handleSelectDate(dateIso);
              setActiveTab('schedule');
            }}
          />
        </main>
      )}

      {/* Шторка редактирования заметки */}
      {editingNote && (
        <NoteSheet
          target={editingNote}
          existingText={notesMap[editingNote.key]?.text || ''}
          onSave={handleSaveNote}
          onDelete={handleDeleteNote}
          onClose={() => setEditingNote(null)}
        />
      )}

      {/* Нижняя панель навигации */}
      <BottomNav
        activeTab={activeTab}
        notesCount={groupNotesCount}
        onChangeTab={setActiveTab}
      />
    </div>
  );
}
