import { cloudGetRaw, cloudSetRaw } from './telegram.js';
import { addDaysIso, getMinskNow, toIsoDate } from './time.js';

const NOTES_STORAGE_KEY = 'bsu_law_notes_v1';
const MAX_CLOUD_BYTES = 3800;

export function makeNoteKey(groupId, dateIso, lesson) {
  const subjPart = String(lesson?.subj || '').trim().slice(0, 32);
  return `${groupId}|${dateIso}|${lesson?.s || ''}|${subjPart}`;
}

function pruneNotes(notesMap) {
  const cutoffIso = addDaysIso(toIsoDate(getMinskNow()), -30);
  const entries = Object.entries(notesMap || {}).filter(([, item]) => {
    if (!item || typeof item.text !== 'string' || !item.text.trim()) return false;
    if (item.dateIso && item.dateIso < cutoffIso) return false;
    return true;
  });

  // Сортируем по дате обновления (новые сохраняем при достижении лимита Telegram CloudStorage 4 КБ)
  entries.sort((a, b) => (b[1].updatedAt || 0) - (a[1].updatedAt || 0));

  const kept = {};
  const encoder = typeof TextEncoder !== 'undefined' ? new TextEncoder() : null;
  for (const [k, v] of entries) {
    const candidate = { ...kept, [k]: v };
    const serialized = JSON.stringify(candidate);
    const byteLen = encoder ? encoder.encode(serialized).length : serialized.length * 2;
    if (byteLen > MAX_CLOUD_BYTES) break;
    kept[k] = v;
  }
  return kept;
}

export async function loadNotes() {
  let localMap = {};
  try {
    const localRaw = localStorage.getItem(NOTES_STORAGE_KEY);
    if (localRaw) localMap = JSON.parse(localRaw) || {};
  } catch {
    localMap = {};
  }

  let cloudMap = {};
  try {
    const raw = await cloudGetRaw(NOTES_STORAGE_KEY);
    if (raw) cloudMap = JSON.parse(raw) || {};
  } catch {
    cloudMap = {};
  }

  // Объединяем: при конфликте побеждает более свежая заметка
  const merged = { ...localMap };
  for (const [k, v] of Object.entries(cloudMap)) {
    if (!merged[k] || (v?.updatedAt || 0) > (merged[k]?.updatedAt || 0)) {
      merged[k] = v;
    }
  }
  return pruneNotes(merged);
}

export function saveNotes(notesMap) {
  const pruned = pruneNotes(notesMap);
  cloudSetRaw(NOTES_STORAGE_KEY, JSON.stringify(pruned));
  return pruned;
}
