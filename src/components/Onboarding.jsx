import { useMemo, useState } from 'react';
import { GraduationCap, Scale, Check, X } from 'lucide-react';
import { hapticSelection, hapticSuccess } from '../utils/telegram';

const COURSES = [
  { id: '1', label: '1 курс' },
  { id: '2', label: '2 курс' },
  { id: '3', label: '3 курс' },
  { id: '4', label: '4 курс' },
];

export default function Onboarding({
  coursesData,
  initialGroup,
  canCancel = false,
  onSelectGroup,
  onCancel,
}) {
  const [selectedCourse, setSelectedCourse] = useState(
    initialGroup?.course ? String(initialGroup.course) : '1'
  );

  const groupedBySpecialty = useMemo(() => {
    const groups = coursesData?.[selectedCourse] || [];
    const map = new Map();
    for (const g of groups) {
      const spec = g.specialty || 'Правоведение';
      if (!map.has(spec)) map.set(spec, []);
      map.get(spec).push(g);
    }
    return Array.from(map.entries());
  }, [coursesData, selectedCourse]);

  const handleCourseClick = (courseId) => {
    hapticSelection();
    setSelectedCourse(courseId);
  };

  const handleGroupClick = (group) => {
    hapticSuccess();
    onSelectGroup({
      id: group.id,
      course: Number(selectedCourse),
      number: group.number,
      specialty: group.specialty,
    });
  };

  return (
    <div className="min-h-screen flex flex-col px-4 pt-5 pb-8 max-w-lg mx-auto animate-view-fade">
      {/* Верхняя панель */}
      <div className="flex items-start justify-between gap-3 mb-6">
        <div className="flex items-center gap-3">
          <div
            className="w-11 h-11 rounded-2xl flex items-center justify-center shrink-0"
            style={{
              backgroundColor: 'color-mix(in srgb, var(--tg-theme-button-color) 14%, transparent)',
              color: 'var(--tg-theme-button-color)',
            }}
          >
            <Scale className="w-5 h-5" strokeWidth={2.1} />
          </div>
          <div>
            <h1 className="text-[22px] font-bold tracking-tight leading-tight">
              Юрфак БГУ
            </h1>
            <p className="text-[13px] mt-0.5" style={{ color: 'var(--tg-theme-hint-color)' }}>
              Выберите курс и номер группы
            </p>
          </div>
        </div>

        {canCancel && (
          <button
            type="button"
            onClick={() => {
              hapticSelection();
              onCancel();
            }}
            aria-label="Закрыть выбор группы"
            className="w-9 h-9 rounded-full flex items-center justify-center transition-transform active:scale-90"
            style={{
              backgroundColor: 'var(--tg-theme-secondary-bg-color)',
              color: 'var(--tg-theme-hint-color)',
            }}
          >
            <X className="w-4 h-4" />
          </button>
        )}
      </div>

      {/* Сегментированный переключатель курсов */}
      <div
        className="grid grid-cols-4 gap-1.5 p-1.5 rounded-2xl mb-6"
        style={{ backgroundColor: 'var(--tg-theme-secondary-bg-color)' }}
      >
        {COURSES.map((course) => {
          const active = selectedCourse === course.id;
          return (
            <button
              key={course.id}
              type="button"
              onClick={() => handleCourseClick(course.id)}
              className="py-2.5 rounded-xl text-[14px] font-semibold transition-all duration-200 active:scale-[0.97]"
              style={{
                backgroundColor: active ? 'var(--tg-theme-button-color)' : 'transparent',
                color: active
                  ? 'var(--tg-theme-button-text-color)'
                  : 'var(--tg-theme-text-color)',
                boxShadow: active ? '0 2px 8px rgba(0,0,0,0.10)' : 'none',
              }}
            >
              {course.label}
            </button>
          );
        })}
      </div>

      {/* Сетка групп по специальностям */}
      <div className="space-y-6 flex-1">
        {groupedBySpecialty.length === 0 ? (
          <div
            className="rounded-2xl p-6 text-center text-[14px]"
            style={{
              backgroundColor: 'var(--tg-theme-secondary-bg-color)',
              color: 'var(--tg-theme-hint-color)',
            }}
          >
            Для этого курса пока нет данных
          </div>
        ) : (
          groupedBySpecialty.map(([specialty, groups]) => (
            <section key={specialty} className="animate-view-fade">
              <div className="flex items-center gap-2 mb-3 px-1">
                <GraduationCap
                  className="w-4 h-4 shrink-0"
                  style={{ color: 'var(--tg-theme-hint-color)' }}
                />
                <h2
                  className="text-[12px] font-semibold uppercase tracking-wider"
                  style={{ color: 'var(--tg-theme-hint-color)' }}
                >
                  {specialty}
                </h2>
              </div>

              <div className="grid grid-cols-3 gap-2.5">
                {groups.map((group) => {
                  const isCurrent = initialGroup?.id === group.id;
                  return (
                    <button
                      key={group.id}
                      type="button"
                      onClick={() => handleGroupClick(group)}
                      className="relative flex flex-col items-center justify-center py-4 px-2 rounded-2xl transition-all duration-150 active:scale-95"
                      style={{
                        backgroundColor: isCurrent
                          ? 'color-mix(in srgb, var(--tg-theme-button-color) 16%, var(--tg-theme-secondary-bg-color))'
                          : 'var(--tg-theme-secondary-bg-color)',
                        border: isCurrent
                          ? '1.5px solid var(--tg-theme-button-color)'
                          : '1.5px solid transparent',
                      }}
                    >
                      {isCurrent && (
                        <span
                          className="absolute top-2 right-2 w-4 h-4 rounded-full flex items-center justify-center"
                          style={{
                            backgroundColor: 'var(--tg-theme-button-color)',
                            color: 'var(--tg-theme-button-text-color)',
                          }}
                        >
                          <Check className="w-2.5 h-2.5" strokeWidth={3} />
                        </span>
                      )}
                      <span className="text-[22px] font-bold tabular-nums leading-none">
                        {group.number}
                      </span>
                      <span
                        className="text-[11px] font-medium mt-1.5"
                        style={{ color: 'var(--tg-theme-hint-color)' }}
                      >
                        группа
                      </span>
                    </button>
                  );
                })}
              </div>
            </section>
          ))
        )}
      </div>
    </div>
  );
}
