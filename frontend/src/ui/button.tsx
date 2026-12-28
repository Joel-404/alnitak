import type { ComponentProps } from 'react';
import { Link } from 'react-router';
import { cx } from './cx.ts';

const variants = {
  primary: 'bg-accent text-on-accent hover:bg-accent-strong',
  secondary: 'border border-line bg-surface text-ink hover:border-muted',
  quiet: 'text-muted hover:text-ink',
  danger: 'border border-danger/50 text-danger hover:border-danger',
};

type Variant = keyof typeof variants;

const classes = (variant: Variant, className?: string) =>
  cx(
    'inline-flex min-h-10 items-center justify-center gap-2 rounded-lg px-4 py-2 font-medium',
    'transition-colors disabled:cursor-not-allowed disabled:opacity-50',
    variants[variant],
    className,
  );

type ButtonProps = ComponentProps<'button'> & { variant?: Variant };

// type="button" by default: inside a form, the browser's default would submit it.
export const Button = ({
  variant = 'primary',
  className,
  type = 'button',
  ...props
}: ButtonProps) => <button type={type} className={classes(variant, className)} {...props} />;

type ButtonLinkProps = ComponentProps<typeof Link> & { variant?: Variant };

export const ButtonLink = ({ variant = 'primary', className, ...props }: ButtonLinkProps) => (
  <Link className={classes(variant, className)} {...props} />
);
