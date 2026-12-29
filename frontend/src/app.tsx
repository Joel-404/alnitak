import { Route, Routes } from 'react-router';
import { Layout } from './components/layout.tsx';
import { Workspace } from './components/workspace.tsx';
import { AccountPage } from './pages/account-page.tsx';
import { ApplicationPage } from './pages/application-page.tsx';
import { ApplicationsPage } from './pages/applications-page.tsx';
import { HomePage } from './pages/home-page.tsx';
import { LoginPage } from './pages/login-page.tsx';
import { NotFoundPage } from './pages/not-found-page.tsx';
import { RegisterPage } from './pages/register-page.tsx';
import { ResumesPage } from './pages/resumes-page.tsx';
import { RequireSession } from './session/require-session.tsx';

export const App = () => (
  <Routes>
    <Route element={<Layout />}>
      <Route index element={<HomePage />} />
      <Route path="login" element={<LoginPage />} />
      <Route path="register" element={<RegisterPage />} />
      <Route element={<RequireSession />}>
        <Route element={<Workspace />}>
          <Route path="applications" element={<ApplicationsPage />} />
          <Route path="applications/:id" element={<ApplicationPage />} />
          <Route path="resumes" element={<ResumesPage />} />
          <Route path="account" element={<AccountPage />} />
        </Route>
      </Route>
      <Route path="*" element={<NotFoundPage />} />
    </Route>
  </Routes>
);
