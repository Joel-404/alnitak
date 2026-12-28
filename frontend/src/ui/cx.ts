// Joins class names and skips the ones whose condition is false.
export const cx = (...classes: (string | false | null | undefined)[]) =>
  classes.filter(Boolean).join(' ');
