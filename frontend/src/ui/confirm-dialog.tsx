import type { ReactNode } from 'react';
import { Button } from './button.tsx';
import { Dialog } from './dialog.tsx';
import { Notice } from './notice.tsx';
import { useSubmit } from './use-submit.ts';

type ConfirmDialogProps = {
  title: string;
  children: ReactNode;
  action: string;
  onConfirm: () => Promise<unknown>;
  onClose: () => void;
};

// For what cannot be undone. Stays open if it fails, to say why.
export const ConfirmDialog = ({
  title,
  children,
  action,
  onConfirm,
  onClose,
}: ConfirmDialogProps) => {
  const { pending, error, submit } = useSubmit();

  return (
    <Dialog title={title} onClose={onClose}>
      <div className="space-y-5">
        <p className="text-muted">{children}</p>
        {error && <Notice tone="error">{error}</Notice>}
        <div className="flex justify-end gap-2">
          <Button variant="quiet" onClick={onClose}>
            Cancel
          </Button>
          <Button variant="danger" disabled={pending} onClick={() => submit(onConfirm)}>
            {action}
          </Button>
        </div>
      </div>
    </Dialog>
  );
};
