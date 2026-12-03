import { toIsoDate } from './time.js';

const TITLE_PREFIX_RE =
  /^(?:проф\.|доц\.|ст\.?\s*преп\.|ст\.?\s*пр\.|преп\.|пр\.-ст\.|пр\.|асс\.)\s*/i;

export function normalizeSearchStr(str) {
  return String(str || '')
    .toLowerCase()
    .replace(/ё/g, 'е')
    .replace(/\s+/g, ' ')
    .trim();
}

export function teacherCanonicalKey(rawName) {
  const withoutTitle = String(rawName || '').trim().replace(TITLE_PREFIX_RE, '');
  return normalizeSearchStr(withoutTitle)
    .replace(/\s*\.\s*/g, '.')
    .replace(/\./g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
}

function formatGroupTag(groups) {
  const byCourse = new Map();
  for (const g of groups) {
    if (!byCourse.has(g.course)) byCourse.set(g.course, new Set());
    byCourse.get(g.course).add(g.number);
  }
  return Array.from(byCourse.entries())
    .sort((a, b) => a[0] - b[0])
    .map(([course, numsSet]) => {
      const nums = Array.from(numsSet).sort((a, b) => a - b);
      return `${course} курс · гр. ${nums.join(', ')}`;
    })
    .join(' · ');
}

function parseGroupId(gid) {
  const [cStr, nStr] = String(gid).split('-');
  return {
    gid,
    course: Number(cStr) || 0,
    number: Number(nStr) || 0,
  };
}

/**
 * Строит дедуплицированный индекс всех преподавателей факультета.
 * Объединяет потоковые лекции, идущие одновременно у нескольких групп.
 */
export function buildTeacherIndex(scheduleData, selectedGroupId = null) {
  if (!scheduleData?.schedules) return [];

  const teacherMap = new Map();

  for (const [gid, days] of Object.entries(scheduleData.schedules)) {
    const groupInfo = parseGroupId(gid);
    for (const [dateIso, lessons] of Object.entries(days)) {
      for (const lesson of lessons) {
        const rawTeacher = String(lesson.t || '').trim();
        if (!rawTeacher) continue;

        const key = teacherCanonicalKey(rawTeacher);
        if (!key) continue;

        let rec = teacherMap.get(key);
        if (!rec) {
          rec = {
            key,
            name: rawTeacher,
            searchText: '',
            subjects: new Set(),
            isMyGroupTeacher: false,
            lessonMap: new Map(),
          };
          teacherMap.set(key, rec);
        } else if (rawTeacher.length > rec.name.length && rawTeacher.includes(' ')) {
          // Предпочитаем более аккуратную запись с пробелом после звания
          rec.name = rawTeacher;
        }

        if (gid === selectedGroupId) {
          rec.isMyGroupTeacher = true;
        }
        rec.subjects.add(lesson.subj);

        const slotKey = `${dateIso}|${lesson.s}|${lesson.e}|${lesson.subj}|${lesson.r || ''}`;
        let item = rec.lessonMap.get(slotKey);
        if (!item) {
          item = {
            dateIso,
            n: lesson.n,
            s: lesson.s,
            e: lesson.e,
            subj: lesson.subj,
            type: lesson.type,
            r: lesson.r || '',
            url: lesson.url || '',
            c: Boolean(lesson.c),
            groups: [],
          };
          rec.lessonMap.set(slotKey, item);
        }
        item.groups.push(groupInfo);
      }
    }
  }

  const list = [];
  for (const rec of teacherMap.values()) {
    const lessons = Array.from(rec.lessonMap.values())
      .map((item) => ({
        ...item,
        groupLabel: formatGroupTag(item.groups),
      }))
      .sort((a, b) =>
        a.dateIso !== b.dateIso
          ? a.dateIso.localeCompare(b.dateIso)
          : a.s.localeCompare(b.s)
      );

    const subjectsArr = Array.from(rec.subjects);
    list.push({
      key: rec.key,
      name: rec.name,
      subjects: subjectsArr,
      isMyGroupTeacher: rec.isMyGroupTeacher,
      lessons,
      searchIndex: normalizeSearchStr(`${rec.name} ${subjectsArr.join(' ')}`),
    });
  }

  list.sort((a, b) => a.name.localeCompare(b.name, 'ru'));
  return list;
}

function toMin(hhmm) {
  const [h, m] = hhmm.split(':').map(Number);
  return h * 60 + m;
}

export function getTeacherLiveStatus(teacher, minskNow) {
  const todayIso = toIsoDate(minskNow);
  const nowMin =
    minskNow.getUTCHours() * 60 +
    minskNow.getUTCMinutes() +
    minskNow.getUTCSeconds() / 60;

  let liveLesson = null;
  let todayCount = 0;

  for (const l of teacher.lessons) {
    if (l.dateIso !== todayIso || l.c) continue;
    todayCount += 1;
    const sMin = toMin(l.s);
    const eMin = toMin(l.e);
    if (nowMin >= sMin && nowMin < eMin) {
      liveLesson = l;
    }
  }

  return {
    isLiveNow: Boolean(liveLesson),
    liveLesson,
    todayCount,
  };
}
