import { ButtonLink } from '../ui/button.tsx';

export const NotFoundPage = () => (
  <div>
    <h1 className="text-3xl font-bold tracking-tight">Page not found</h1>
    <p className="mt-3 mb-6 text-muted">This address does not match any page in Alnitak.</p>
    <ButtonLink to="/">Go to the home page</ButtonLink>
  </div>
);
