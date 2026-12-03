export default function SkeletonList() {
  return (
    <div className="space-y-3" aria-busy="true" aria-label="Загрузка расписания">
      {[0, 1, 2, 3].map((item) => (
        <div
          key={item}
          className="rounded-2xl p-4 flex gap-3.5"
          style={{ backgroundColor: 'var(--tg-theme-secondary-bg-color)' }}
        >
          <div className="w-[60px] shrink-0 space-y-2 pt-0.5">
            <div className="h-4 w-12 rounded-md skeleton-shimmer" />
            <div className="h-3 w-10 rounded-md skeleton-shimmer" />
          </div>
          <div className="flex-1 space-y-2.5">
            <div className="h-4 w-20 rounded-full skeleton-shimmer" />
            <div className="h-4 w-4/5 rounded-md skeleton-shimmer" />
            <div className="flex gap-3 pt-0.5">
              <div className="h-3 w-16 rounded-md skeleton-shimmer" />
              <div className="h-3 w-28 rounded-md skeleton-shimmer" />
            </div>
          </div>
        </div>
      ))}
    </div>
  );
}
