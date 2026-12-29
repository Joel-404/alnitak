import { useEffect, useState, type KeyboardEvent } from 'react';
import { useNavigate } from 'react-router';
import { matchesSearch } from '../applications/insights.ts';
import { StageDot } from '../applications/stage-mark.tsx';
import { STAGES } from '../applications/stages.ts';
import { useApplications } from '../applications/store.tsx';
import { cx } from '../ui/cx.ts';
import { Dialog } from '../ui/dialog.tsx';

const MAX_RESULTS = 8;

const PAGES = [
  { to: '/applications', label: 'Board' },
  { to: '/applications?view=sky', label: 'Sky map' },
  { to: '/resumes', label: 'CVs' },
  { to: '/account', label: 'Account' },
];

const Palette = ({ onClose }: { onClose: () => void }) => {
  const { state } = useApplications();
  const navigate = useNavigate();
  const [query, setQuery] = useState('');
  const [selected, setSelected] = useState(0);

  const text = query.trim();
  const applications = state.phase === 'ready' ? state.applications : [];
  const results = [
    ...applications
      .filter((application) => matchesSearch(application, text))
      .map(({ id, company, position, status }) => ({
        to: `/applications/${id}`,
        label: company,
        detail: `${position}, ${STAGES[status].label}`,
        status,
      })),
    ...PAGES.filter(({ label }) => label.toLowerCase().includes(text.toLowerCase())).map(
      (page) => ({ ...page, detail: 'Page', status: null }),
    ),
  ].slice(0, MAX_RESULTS);

  const open = (index: number) => {
    const result = results[index];
    if (result) {
      onClose();
      navigate(result.to);
    }
  };

  const onKeyDown = (event: KeyboardEvent) => {
    if (event.key === 'ArrowDown' || event.key === 'ArrowUp') {
      event.preventDefault();
      const step = event.key === 'ArrowDown' ? 1 : -1;
      setSelected((selected + step + results.length) % Math.max(results.length, 1));
    } else if (event.key === 'Enter') {
      event.preventDefault();
      open(selected);
    }
  };

  return (
    <Dialog title="Go to" hideTitle onClose={onClose} className="mt-[12vh]">
      <input
        role="combobox"
        aria-label="Go to an application or page"
        aria-expanded="true"
        aria-controls="palette-results"
        aria-activedescendant={results[selected] ? `palette-${selected}` : undefined}
        placeholder="Company, position or page"
        autoComplete="off"
        autoFocus
        value={query}
        onChange={(event) => {
          setQuery(event.target.value);
          setSelected(0);
        }}
        onKeyDown={onKeyDown}
        className="w-full border-b border-line bg-transparent px-5 py-4 text-lg outline-none placeholder:text-muted/70"
      />
      <ul id="palette-results" role="listbox" aria-label="Results" className="p-2">
        {results.map(({ to, label, detail, status }, index) => (
          <li
            key={to}
            id={`palette-${index}`}
            role="option"
            aria-selected={index === selected}
            onPointerMove={() => setSelected(index)}
            onClick={() => open(index)}
            className={cx(
              'flex cursor-pointer items-center gap-3 rounded-lg px-3 py-2.5',
              index === selected && 'bg-accent/15',
            )}
          >
            {status ? <StageDot status={status} /> : <span className="size-3" />}
            <span className="font-medium">{label}</span>
            <span className="ml-auto truncate text-sm text-muted">{detail}</span>
          </li>
        ))}
        {results.length === 0 && <li className="px-3 py-2.5 text-muted">Nothing matches that</li>}
      </ul>
    </Dialog>
  );
};

// Ctrl+K, or Cmd+K on a Mac, from any page of the workspace.
export const CommandPalette = () => {
  const [open, setOpen] = useState(false);

  useEffect(() => {
    const onKeyDown = (event: globalThis.KeyboardEvent) => {
      if ((event.ctrlKey || event.metaKey) && event.key.toLowerCase() === 'k') {
        event.preventDefault();
        setOpen((current) => !current);
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, []);

  return open && <Palette onClose={() => setOpen(false)} />;
};
