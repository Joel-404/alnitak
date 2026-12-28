import { useState } from 'react';
import { cx } from './cx.ts';
import { Field } from './field.tsx';

const number = new Intl.NumberFormat('en');

type TextAreaFieldProps = {
  label: string;
  name: string;
  maxLength: number;
  rows: number;
  defaultValue?: string;
  hint?: string;
  error?: string;
  required?: boolean;
  readOnly?: boolean;
};

// No maxLength on the element: the browser would cut a pasted text in silence.
// Here the counter says how much is left over, and the form does not send it.
export const TextAreaField = ({
  label,
  maxLength,
  defaultValue = '',
  hint,
  error,
  ...props
}: TextAreaFieldProps) => {
  const [length, setLength] = useState(defaultValue.length);
  const excess = length - maxLength;
  const tooLong = `${number.format(excess)} characters over the limit`;

  return (
    <div>
      <Field label={label} hint={hint} error={excess > 0 ? tooLong : error}>
        {({ className, ...control }) => (
          <textarea
            {...props}
            {...control}
            defaultValue={defaultValue}
            onChange={(event) => {
              const { value } = event.target;
              setLength(value.length);
              event.target.setCustomValidity(
                value.length > maxLength ? 'This text is too long' : '',
              );
            }}
            className={cx(className, 'resize-y')}
          />
        )}
      </Field>
      <p className="mt-1 text-right text-sm text-muted">
        {number.format(length)} of {number.format(maxLength)}
      </p>
    </div>
  );
};
