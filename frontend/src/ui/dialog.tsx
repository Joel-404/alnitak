import { useEffect, useId, useRef, type ReactNode } from 'react';
import { cx } from './cx.ts';

type DialogProps = {
  title: string;
  onClose: () => void;
  children: ReactNode;
  className?: string;
  hideTitle?: boolean;
};

// Render it only while it is open. The native element traps the focus, closes with Escape and
// gives the focus back to the button that opened it.
export const Dialog = ({ title, onClose, children, className, hideTitle }: DialogProps) => {
  const ref = useRef<HTMLDialogElement>(null);
  const titleId = useId();

  useEffect(() => {
    const dialog = ref.current;
    dialog?.showModal();
    return () => dialog?.close();
  }, []);

  return (
    <dialog
      ref={ref}
      aria-labelledby={titleId}
      // Escape: React decides when it disappears, by not rendering it.
      onCancel={(event) => {
        event.preventDefault();
        onClose();
      }}
      // A click on the backdrop reaches the <dialog> itself, one on the content does not.
      onMouseDown={(event) => event.target === event.currentTarget && onClose()}
      className={cx(
        'm-auto w-[calc(100%-2rem)] max-w-lg rounded-2xl border border-line bg-canvas p-0 text-ink',
        className,
      )}
    >
      <div className={cx(!hideTitle && 'p-6')}>
        <h2 id={titleId} className={cx(hideTitle ? 'sr-only' : 'mb-5 text-xl font-bold')}>
          {title}
        </h2>
        {children}
      </div>
    </dialog>
  );
};
