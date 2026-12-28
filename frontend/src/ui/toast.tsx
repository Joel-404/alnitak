import { createContext, useCallback, useContext, useEffect, useState, type ReactNode } from 'react';
import { cx } from './cx.ts';

type Toast = { message: string; tone: 'info' | 'error' };

const VISIBLE_MS = 6_000;

const ToastContext = createContext<(message: string, tone?: Toast['tone']) => void>(() => {});

// One short message at a time about something that just happened.
export const ToastProvider = ({ children }: { children: ReactNode }) => {
  const [toast, setToast] = useState<Toast | null>(null);

  useEffect(() => {
    if (!toast) {
      return;
    }
    const timer = setTimeout(() => setToast(null), VISIBLE_MS);
    return () => clearTimeout(timer);
  }, [toast]);

  const notify = useCallback(
    (message: string, tone: Toast['tone'] = 'info') => setToast({ message, tone }),
    [],
  );

  return (
    <ToastContext value={notify}>
      {children}
      {/* Always in the page: a live region has to exist before its text changes. */}
      <div
        role="status"
        className="pointer-events-none fixed inset-x-4 bottom-6 z-20 flex justify-center"
      >
        {toast && (
          <p
            className={cx(
              'rounded-lg border bg-surface px-4 py-3 font-medium shadow-lg',
              toast.tone === 'error' ? 'border-danger text-danger' : 'border-line',
            )}
          >
            {toast.message}
          </p>
        )}
      </div>
    </ToastContext>
  );
};

export const useToast = () => useContext(ToastContext);
