import { Link } from 'react-router';

export const NotFoundPage = () => (
  <div>
    <h1 className="text-3xl font-bold tracking-tight">Page not found</h1>
    <p className="mt-3 text-muted">This address does not match any page in Alnitak.</p>
    <Link
      to="/"
      className="mt-6 inline-block rounded-lg bg-accent px-4 py-2 font-medium text-on-accent hover:bg-accent-strong"
    >
      Go to the home page
    </Link>
  </div>
);
