const SCHEDULE_CACHE_KEY = 'bsu_law_schedule_cache_v1';

export function readCachedSchedule() {
  try {
    const raw = localStorage.getItem(SCHEDULE_CACHE_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw);
    if (parsed && parsed.courses && parsed.schedules) {
      return parsed;
    }
    return null;
  } catch {
    return null;
  }
}

export function writeCachedSchedule(data) {
  try {
    localStorage.setItem(SCHEDULE_CACHE_KEY, JSON.stringify(data));
  } catch {
    // Превышена квота или приватный режим — игнорируем
  }
}

export async function fetchScheduleData(forceRefresh = false) {
  const url = forceRefresh
    ? `./schedule.json?t=${Date.now()}`
    : `./schedule.json`;

  try {
    const resp = await fetch(url, {
      cache: forceRefresh ? 'no-store' : 'no-cache',
    });
    if (!resp.ok) {
      throw new Error(`HTTP ${resp.status}`);
    }
    const data = await resp.json();
    if (!data?.courses || !data?.schedules) {
      throw new Error('Некорректный формат schedule.json');
    }
    writeCachedSchedule(data);
    return { data, fromCache: false, error: null };
  } catch (err) {
    const cached = readCachedSchedule();
    if (cached) {
      return {
        data: cached,
        fromCache: true,
        error: err instanceof Error ? err.message : 'Нет сети',
      };
    }
    throw err;
  }
}
