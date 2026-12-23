import { NavLink } from 'react-router-dom';

const items = [
  { to: '/', label: 'Home', end: true, path: 'M3 10.5 12 3l9 7.5V21h-6v-6H9v6H3z' },
  { to: '/learn', label: 'Learn', end: false, path: 'M4 5a2 2 0 0 1 2-2h12v18H6a2 2 0 0 1-2-2zm3 2v2h9V7zm0 4v2h9v-2z' },
  { to: '/flashcards', label: 'Cards', end: false, path: 'M7 3h12a2 2 0 0 1 2 2v12h-2V5H7zM3 7h12a2 2 0 0 1 2 2v10a2 2 0 0 1-2 2H3a2 2 0 0 1-2-2V9a2 2 0 0 1 2-2zm0 2v10h12V9z' },
  { to: '/practice', label: 'Practice', end: false, path: 'M9 11.5 4.5 7 6 5.5 9 8.5l8.5-8L19 2zM4 14h16v2H4zm0 4h16v2H4z' },
  { to: '/labs', label: 'Labs', end: false, path: 'M4 4h16a1 1 0 0 1 1 1v14a1 1 0 0 1-1 1H4a1 1 0 0 1-1-1V5a1 1 0 0 1 1-1zm3 4 3 4-3 4 1.5 1 3.5-5-3.5-5zm7 7h5v2h-5z' },
  { to: '/progress', label: 'Progress', end: false, path: 'M4 20h16v2H4zM6 10h3v8H6zm5-6h3v14h-3zm5 4h3v10h-3z' },
  { to: '/settings', label: 'Settings', end: false, path: 'M12 8a4 4 0 1 0 0 8 4 4 0 0 0 0-8zm9 4-1.9-1.1.3-2.2-2.1-.6L16 6l-2.1.6-.6-2.1-2.2.3L10 3l-1.1 1.9-2.2-.3-.6 2.1L4 6l-.6 2.1-2.1.6.3 2.2L0 12l1.6 1.1-.3 2.2 2.1.6L4 18l2.1-.6.6 2.1 2.2-.3L10 21l1.1-1.9 2.2.3.6-2.1L16 18l.6-2.1 2.1-.6-.3-2.2z' },
];

export function BottomNav() {
  return (
    <nav
      aria-label="Main navigation"
      className="fixed inset-x-0 bottom-0 z-20 border-t border-slate-800 bg-slate-950/95 backdrop-blur"
    >
      <div className="mx-auto grid max-w-2xl grid-cols-7">
        {items.map((item) => (
          <NavLink
            key={item.to}
            to={item.to}
            end={item.end}
            className={({ isActive }) =>
              `flex flex-col items-center gap-1 px-1 py-2 text-[11px] font-medium transition-colors focus-visible:outline-2 focus-visible:outline-sky-400 ${
                isActive ? 'text-sky-400' : 'text-slate-400 hover:text-slate-200'
              }`
            }
          >
            {({ isActive }) => (
              <>
                <svg
                  viewBox="0 0 24 24"
                  className="h-5 w-5"
                  fill={isActive ? 'currentColor' : 'none'}
                  stroke="currentColor"
                  strokeWidth="1.8"
                  strokeLinecap="round"
                  strokeLinejoin="round"
                  aria-hidden="true"
                >
                  <path d={item.path} />
                </svg>
                <span>{item.label}</span>
              </>
            )}
          </NavLink>
        ))}
      </div>
    </nav>
  );
}
