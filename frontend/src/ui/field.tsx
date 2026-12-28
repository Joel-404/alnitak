import { useId, type ComponentProps, type ReactNode } from 'react';
import { cx } from './cx.ts';

const controlClasses =
  'w-full rounded-lg border bg-surface px-3 py-2 text-ink placeholder:text-muted/70 disabled:opacity-60';

type FieldProps = {
  label: string;
  hint?: ReactNode;
  error?: string;
  className?: string;
  children: (control: {
    id: string;
    className: string;
    'aria-invalid': boolean;
    'aria-describedby': string | undefined;
  }) => ReactNode;
};

// Connects a control with its label, hint and error, so screen readers announce all of them.
export const Field = ({ label, hint, error, className, children }: FieldProps) => {
  const id = useId();
  const note = error ?? hint;

  return (
    <div className={className}>
      <label htmlFor={id} className="mb-1.5 block text-sm font-medium">
        {label}
      </label>
      {children({
        id,
        className: cx(controlClasses, error ? 'border-danger' : 'border-line'),
        'aria-invalid': Boolean(error),
        'aria-describedby': note ? `${id}-note` : undefined,
      })}
      {note && (
        <p id={`${id}-note`} className={cx('mt-1.5 text-sm', error ? 'text-danger' : 'text-muted')}>
          {note}
        </p>
      )}
    </div>
  );
};

type TextFieldProps = Omit<ComponentProps<'input'>, 'className'> &
  Pick<FieldProps, 'label' | 'hint' | 'error' | 'className'>;

export const TextField = ({ label, hint, error, className, ...props }: TextFieldProps) => (
  <Field label={label} hint={hint} error={error} className={className}>
    {(control) => <input {...props} {...control} />}
  </Field>
);
