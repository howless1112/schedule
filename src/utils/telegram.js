const CLOUD_KEY = 'bsu_law_selected_group_v1';
const LOCAL_KEY = 'bsu_law_selected_group_v1';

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

export async function loadSavedGroup() {
  let localVal = null;
  try {
    const raw = localStorage.getItem(LOCAL_KEY);
    if (raw) localVal = JSON.parse(raw);
  } catch {
    localVal = null;
  }

  const tg = getTelegramWebApp();
  if (tg?.CloudStorage && typeof tg.CloudStorage.getItem === 'function') {
    try {
      const cloudVal = await new Promise((resolve) => {
        const timer = setTimeout(() => resolve(null), 1200);
        tg.CloudStorage.getItem(CLOUD_KEY, (err, value) => {
          clearTimeout(timer);
          if (err || !value) {
            resolve(null);
            return;
          }
          try {
            resolve(JSON.parse(value));
          } catch {
            resolve(null);
          }
        });
      });
      if (cloudVal?.id) {
        try {
          localStorage.setItem(LOCAL_KEY, JSON.stringify(cloudVal));
        } catch {
          // noop
        }
        return cloudVal;
      }
    } catch {
      // fallback на localStorage
    }
  }

  return localVal;
}

export function saveSelectedGroup(groupObj) {
  const serialized = JSON.stringify(groupObj);
  try {
    localStorage.setItem(LOCAL_KEY, serialized);
  } catch {
    // noop
  }

  const tg = getTelegramWebApp();
  if (tg?.CloudStorage && typeof tg.CloudStorage.setItem === 'function') {
    try {
      tg.CloudStorage.setItem(CLOUD_KEY, serialized);
    } catch {
      // noop
    }
  }
}
