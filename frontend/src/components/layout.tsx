import { Link, Outlet } from 'react-router';

const REPOSITORY_URL = 'https://github.com/Joel-404/alnitak';

// Shared by every page: <Outlet /> is where React Router renders the current one.
export const Layout = () => (
  <div className="flex min-h-dvh flex-col">
    <header className="border-b border-line">
      <div className="mx-auto flex max-w-5xl items-center justify-between px-5 py-4">
        <Link to="/" className="text-lg font-bold tracking-tight">
          Alnitak
        </Link>
        <a href={REPOSITORY_URL} className="text-sm text-muted hover:text-ink">
          Source code
        </a>
      </div>
    </header>
    <main className="mx-auto flex w-full max-w-5xl flex-1 flex-col px-5 py-12 sm:py-20">
      <Outlet />
    </main>
  </div>
);
