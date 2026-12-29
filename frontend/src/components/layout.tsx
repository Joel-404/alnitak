import { Link, NavLink, Outlet } from 'react-router';
import { useSession } from '../session/session.tsx';
import { Button, ButtonLink } from '../ui/button.tsx';
import { cx } from '../ui/cx.ts';
import { Logo } from '../ui/logo.tsx';

const REPOSITORY_URL = 'https://github.com/Joel-404/alnitak';

const SECTIONS = [
  { to: '/applications', label: 'Applications' },
  { to: '/resumes', label: 'CVs' },
];

// Shared by every page: <Outlet /> is where React Router renders the current one.
export const Layout = () => {
  const { session, logout } = useSession();

  return (
    <div className="flex min-h-dvh flex-col">
      <header className="border-b border-line">
        <div className="mx-auto flex max-w-7xl flex-wrap items-center justify-between gap-x-4 gap-y-2 px-5 py-3 sm:gap-x-6">
          <Link to="/" className="flex items-center gap-2 text-lg font-bold tracking-tight">
            <Logo />
            Alnitak
          </Link>
          {session && (
            <nav aria-label="Main" className="mr-auto flex gap-3 text-sm font-medium sm:gap-5">
              {SECTIONS.map(({ to, label }) => (
                <NavLink
                  key={to}
                  to={to}
                  className={({ isActive }) =>
                    cx('py-2', isActive ? 'text-ink' : 'text-muted hover:text-ink')
                  }
                >
                  {label}
                </NavLink>
              ))}
            </nav>
          )}
          {session ? (
            <div className="flex items-center gap-2 text-sm">
              <NavLink
                to="/account"
                className={({ isActive }) =>
                  cx('py-2 font-medium', isActive ? 'text-ink' : 'text-muted hover:text-ink')
                }
              >
                {/* On a phone there is no room for a long name. */}
                <span className="block max-w-40 truncate max-sm:sr-only">{session.user.name}</span>
                <span aria-hidden="true" className="sm:hidden">
                  Account
                </span>
              </NavLink>
              {/* On a phone it is in the account page. */}
              <Button variant="quiet" onClick={logout} className="px-2 max-sm:hidden">
                Log out
              </Button>
            </div>
          ) : (
            <ButtonLink to="/login" variant="quiet" className="text-sm">
              Log in
            </ButtonLink>
          )}
        </div>
      </header>
      <main className="mx-auto w-full max-w-7xl flex-1 px-5 py-10 sm:py-14">
        <Outlet />
      </main>
      <footer className="border-t border-line">
        <p className="mx-auto max-w-7xl px-5 py-5 text-sm text-muted">
          Alnitak is the easternmost star of Orion’s Belt.{' '}
          <a href={REPOSITORY_URL} className="underline hover:text-ink">
            See the source code
          </a>
        </p>
      </footer>
    </div>
  );
};
