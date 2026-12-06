/**
 * Shown the moment a menu item or link is tapped, while the page's records load.
 * Without it the screen would sit unchanged until the server answers, which feels slow.
 */
export default function Loading() {
  return (
    <div aria-busy="true" aria-label="Loading">
      <div className="skeleton h-9 w-56" />
      <div className="skeleton mt-3 h-4 w-72 max-w-full" />
      <div className="mt-7 grid gap-5 sm:grid-cols-2 lg:grid-cols-4">
        {[0, 1, 2, 3].map((i) => (
          <div key={i} className="glass h-28 rounded-2xl p-5">
            <div className="skeleton h-3.5 w-24" />
            <div className="skeleton mt-4 h-7 w-32" />
          </div>
        ))}
      </div>
      <div className="glass mt-6 rounded-2xl p-5">
        {[0, 1, 2, 3, 4].map((i) => (
          <div key={i} className="flex items-center gap-4 py-3">
            <div className="skeleton size-11 shrink-0 rounded-2xl" />
            <div className="min-w-0 flex-1">
              <div className="skeleton h-4 w-2/5" />
              <div className="skeleton mt-2 h-3 w-3/5" />
            </div>
            <div className="skeleton h-5 w-20" />
          </div>
        ))}
      </div>
    </div>
  );
}
