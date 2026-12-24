import { Navigate, Outlet, useLocation } from 'react-router';
import { useSession } from './session.tsx';

// Wraps the routes that need a signed-in user. The login page receives the address the
// visitor wanted in location.state.from, to send them back there afterwards.
export const RequireSession = () => {
  const { session } = useSession();
  const { pathname, search } = useLocation();

  if (!session) {
    return <Navigate to="/login" replace state={{ from: `${pathname}${search}` }} />;
  }

  return <Outlet />;
};
