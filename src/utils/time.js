const MINSK_OFFSET_MS = 3 * 60 * 60 * 1000;

export const WEEKDAYS_SHORT = ['Пн', 'Вт', 'Ср', 'Чт', 'Пт', 'Сб'];

const MONTHS_GENITIVE = [
  'января',
  'февраля',
  'марта',
  'апреля',
  'мая',
  'июня',
  'июля',
  'августа',
  'сентября',
  'октября',
  'ноября',
  'декабря',
];

/**
 * Возвращает объект Date, поля getUTC* которого соответствуют локальному времени Минска (UTC+3).
 */
export function getMinskNow() {
  return new Date(Date.now() + MINSK_OFFSET_MS);
}

export function toIsoDate(minskDate) {
  const y = minskDate.getUTCFullYear();
  const m = String(minskDate.getUTCMonth() + 1).padStart(2, '0');
  const d = String(minskDate.getUTCDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
}

export function parseIsoDate(iso) {
  const [y, m, d] = iso.split('-').map(Number);
  return new Date(Date.UTC(y, m - 1, d));
}

export function addDaysIso(iso, days) {
  const dt = parseIsoDate(iso);
  dt.setUTCDate(dt.getUTCDate() + days);
  return toIsoDate(dt);
}

/**
 * Возвращает ISO-дату понедельника для переданной даты.
 * Если сегодня воскресенье (0), переключаемся на предстоящий понедельник.
 */
export function getDefaultSelectedIso() {
  const now = getMinskNow();
  const dow = now.getUTCDay(); // 0 = Sun, 1 = Mon ... 6 = Sat
  const todayIso = toIsoDate(now);
  if (dow === 0) {
    return addDaysIso(todayIso, 1);
  }
  return todayIso;
}

export function getMondayIso(iso) {
  const dt = parseIsoDate(iso);
  const dow = dt.getUTCDay();
  const diff = dow === 0 ? -6 : 1 - dow;
  dt.setUTCDate(dt.getUTCDate() + diff);
  return toIsoDate(dt);
}

/**
 * Возвращает 6 учебных дней (Пн–Сб) для недели, начинающейся с mondayIso.
 */
export function getWeekDays(mondayIso) {
  return WEEKDAYS_SHORT.map((label, idx) => {
    const iso = addDaysIso(mondayIso, idx);
    const dt = parseIsoDate(iso);
    return {
      iso,
      label,
      dayNumber: dt.getUTCDate(),
      monthIdx: dt.getUTCMonth(),
    };
  });
}

export function formatHumanDate(iso) {
  const dt = parseIsoDate(iso);
  const day = dt.getUTCDate();
  const month = MONTHS_GENITIVE[dt.getUTCMonth()];
  const weekdayNames = [
    'Воскресенье',
    'Понедельник',
    'Вторник',
    'Среда',
    'Четверг',
    'Пятница',
    'Суббота',
  ];
  return `${weekdayNames[dt.getUTCDay()]}, ${day} ${month}`;
}

export function formatWeekRange(mondayIso) {
  const mon = parseIsoDate(mondayIso);
  const sat = parseIsoDate(addDaysIso(mondayIso, 5));
  const mDay = mon.getUTCDate();
  const sDay = sat.getUTCDate();
  const mMonth = MONTHS_GENITIVE[mon.getUTCMonth()].slice(0, 3);
  const sMonth = MONTHS_GENITIVE[sat.getUTCMonth()].slice(0, 3);
  if (mon.getUTCMonth() === sat.getUTCMonth()) {
    return `${mDay}–${sDay} ${MONTHS_GENITIVE[mon.getUTCMonth()]}`;
  }
  return `${mDay} ${mMonth} – ${sDay} ${sMonth}`;
}

export function formatUpdatedAt(isoString) {
  if (!isoString) return 'неизвестно';
  const ts = Date.parse(isoString);
  if (Number.isNaN(ts)) return isoString;
  const minsk = new Date(ts + MINSK_OFFSET_MS);
  const d = String(minsk.getUTCDate()).padStart(2, '0');
  const m = String(minsk.getUTCMonth() + 1).padStart(2, '0');
  const hh = String(minsk.getUTCHours()).padStart(2, '0');
  const mm = String(minsk.getUTCMinutes()).padStart(2, '0');
  return `${d}.${m} в ${hh}:${mm}`;
}

export function formatMinutes(mins) {
  if (mins < 60) return `${mins} мин`;
  const h = Math.floor(mins / 60);
  const m = mins % 60;
  return m > 0 ? `${h} ч ${m} мин` : `${h} ч`;
}

function toMinutesOfDay(hhmm) {
  const [h, m] = hhmm.split(':').map(Number);
  return h * 60 + m;
}

/**
 * Вычисляет состояние каждой пары относительно текущего времени в Минске.
 * Возвращает массив объектов с полями: { status, progress, minutesLeft, minutesUntil }.
 */
export function computeDayLiveStates(lessons, dateIso, minskNow) {
  const todayIso = toIsoDate(minskNow);
  if (dateIso !== todayIso) {
    const isPastDay = dateIso < todayIso;
    return lessons.map(() => ({
      status: isPastDay ? 'past' : 'future',
      progress: 0,
      minutesLeft: 0,
      minutesUntil: 0,
    }));
  }

  const nowMinutes =
    minskNow.getUTCHours() * 60 +
    minskNow.getUTCMinutes() +
    minskNow.getUTCSeconds() / 60;

  let nextAssigned = false;

  return lessons.map((lesson) => {
    if (lesson.c) {
      return { status: 'cancelled', progress: 0, minutesLeft: 0, minutesUntil: 0 };
    }

    const startMin = toMinutesOfDay(lesson.s);
    const endMin = toMinutesOfDay(lesson.e);

    if (nowMinutes >= startMin && nowMinutes < endMin) {
      const duration = Math.max(1, endMin - startMin);
      const elapsed = nowMinutes - startMin;
      const progress = Math.min(100, Math.max(0, (elapsed / duration) * 100));
      const minutesLeft = Math.max(1, Math.ceil(endMin - nowMinutes));
      return { status: 'live', progress, minutesLeft, minutesUntil: 0 };
    }

    if (nowMinutes < startMin) {
      const minutesUntil = Math.max(1, Math.ceil(startMin - nowMinutes));
      if (!nextAssigned) {
        nextAssigned = true;
        return { status: 'next', progress: 0, minutesLeft: 0, minutesUntil };
      }
      return { status: 'future', progress: 0, minutesLeft: 0, minutesUntil };
    }

    return { status: 'past', progress: 100, minutesLeft: 0, minutesUntil: 0 };
  });
}
