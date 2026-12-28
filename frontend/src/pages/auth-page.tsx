import type { ReactNode } from 'react';
import { DemoButton } from '../session/demo-button.tsx';

type AuthPageProps = { title: string; children: ReactNode; footer: ReactNode };

// Frame shared by login and register, with the demo always one click away.
export const AuthPage = ({ title, children, footer }: AuthPageProps) => (
  <div className="mx-auto w-full max-w-sm">
    <h1 className="text-3xl font-bold tracking-tight">{title}</h1>
    <div className="mt-8">{children}</div>
    <p className="mt-6 text-sm text-muted">{footer}</p>
    <div className="mt-8 border-t border-line pt-6">
      <p className="mb-3 text-sm text-muted">Just looking? The demo needs no account.</p>
      <DemoButton variant="secondary" />
    </div>
  </div>
);
