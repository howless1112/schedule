const GROUP_STORAGE_KEY = 'bsu_law_selected_group_v1';

export function getTelegramWebApp() {
  return typeof window !== 'undefined' ? window.Telegram?.WebApp ?? null : null;
}

export function initTelegram() {
  const tg = getTelegramWebApp();
  if (!tg) return null;

  try {
    tg.ready();
    tg.expand();
    if (typeof tg.setHeaderColor === 'function') {
      tg.setHeaderColor('bg_color');
    }
    if (typeof tg.setBackgroundColor === 'function') {
      tg.setBackgroundColor('bg_color');
    }
  } catch {
    // Игнорируем в окружении вне Telegram
  }
  return tg;
}

export function hapticSelection() {
  try {
    window.Telegram?.WebApp?.HapticFeedback?.selectionChanged();
  } catch {
    // noop
  }
}

export function hapticImpact(style = 'light') {
  try {
    window.Telegram?.WebApp?.HapticFeedback?.impactOccurred(style);
  } catch {
    // noop
  }
}

export function hapticSuccess() {
  try {
    window.Telegram?.WebApp?.HapticFeedback?.notificationOccurred('success');
  } catch {
    // noop
  }
}

export function openExternalLink(url) {
  if (!url) return;
  const tg = getTelegramWebApp();
  if (tg && typeof tg.openLink === 'function') {
    try {
      tg.openLink(url, { try_instant_view: false });
      return;
    } catch {
      // fallback на window.open
    }
  }
  window.open(url, '_blank', 'noopener,noreferrer');
}

export async function cloudGetRaw(key) {
  let localRaw = null;
  try {
    localRaw = localStorage.getItem(key);
  } catch {
    localRaw = null;
  }

  const tg = getTelegramWebApp();
  if (tg?.CloudStorage && typeof tg.CloudStorage.getItem === 'function') {
    try {
      const cloudRaw = await new Promise((resolve) => {
        const timer = setTimeout(() => resolve(null), 1200);
        tg.CloudStorage.getItem(key, (err, value) => {
          clearTimeout(timer);
          if (err || !value) {
            resolve(null);
            return;
          }
          resolve(value);
        });
      });
      if (cloudRaw) {
        try {
          localStorage.setItem(key, cloudRaw);
        } catch {
          // noop
        }
        return cloudRaw;
      }
    } catch {
      // fallback на localStorage
    }
  }

  return localRaw;
}

export function cloudSetRaw(key, value) {
  try {
    localStorage.setItem(key, value);
  } catch {
    // noop
  }

  const tg = getTelegramWebApp();
  if (tg?.CloudStorage && typeof tg.CloudStorage.setItem === 'function') {
    try {
      tg.CloudStorage.setItem(key, value);
    } catch {
      // noop
    }
  }
}

export async function loadSavedGroup() {
  const raw = await cloudGetRaw(GROUP_STORAGE_KEY);
  if (!raw) return null;
  try {
    const parsed = JSON.parse(raw);
    return parsed?.id ? parsed : null;
  } catch {
    return null;
  }
}

export function saveSelectedGroup(groupObj) {
  cloudSetRaw(GROUP_STORAGE_KEY, JSON.stringify(groupObj));
}
