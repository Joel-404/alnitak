// The day in the user's time zone, as YYYY-MM-DD. toISOString() would give the UTC day.
export const localDay = (date: Date) =>
  [
    date.getFullYear(),
    String(date.getMonth() + 1).padStart(2, '0'),
    String(date.getDate()).padStart(2, '0'),
  ].join('-');
