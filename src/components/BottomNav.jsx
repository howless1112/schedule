import { CalendarDays, Compass, UserSearch } from 'lucide-react';
import { hapticSelection } from '../utils/telegram';

const TABS = [
  { id: 'schedule', label: 'Расписание', Icon: CalendarDays },
  { id: 'teachers', label: 'Преподаватели', Icon: UserSearch },
  { id: 'links', label: 'Ссылки', Icon: Compass },
];

export default function BottomNav({ activeTab, notesCount = 0, onChangeTab }) {
  return (
    <nav
      aria-label="Основная навигация"
      className="fixed bottom-0 left-0 right-0 z-30 bottom-nav-blur border-t"
      style={{
        borderColor: 'var(--card-border)',
        paddingBottom: 'env(safe-area-inset-bottom, 0px)',
      }}
    >
      <div className="max-w-lg mx-auto grid grid-cols-3 px-2 py-1.5">
        {TABS.map(({ id, label, Icon }) => {
          const active = activeTab === id;
          return (
            <button
              key={id}
              type="button"
              onClick={() => {
                if (activeTab === id) return;
                hapticSelection();
                onChangeTab(id);
              }}
              className="relative flex flex-col items-center justify-center py-1.5 rounded-xl transition-transform active:scale-95"
              style={{
                color: active
                  ? 'var(--tg-theme-button-color)'
                  : 'var(--tg-theme-hint-color)',
              }}
            >
              <div className="relative">
                <Icon className="w-5 h-5" strokeWidth={active ? 2.2 : 1.8} />
                {id === 'links' && notesCount > 0 && (
                  <span
                    className="absolute -top-0.5 -right-1.5 w-2 h-2 rounded-full"
                    style={{ backgroundColor: 'var(--tg-theme-button-color)' }}
                  />
                )}
              </div>
              <span
                className={`text-[11px] mt-1 tracking-tight ${
                  active ? 'font-semibold' : 'font-medium'
                }`}
              >
                {label}
              </span>
            </button>
          );
        })}
      </div>
    </nav>
  );
}
