import { useState, type DragEvent } from 'react';
import { Link } from 'react-router';
import type { Application, ApplicationJourney, ApplicationStatus } from '../api/types.ts';
import { cx } from '../ui/cx.ts';
import { daysAgo, formatDays } from './insights.ts';
import { MoveSelect } from './move-select.tsx';
import { StageDot } from './stage-mark.tsx';
import { ACTIVE_STATUSES, CLOSED_STATUSES, isClosed, STAGES, TRANSITIONS } from './stages.ts';

type Column = { key: ApplicationStatus | 'closed'; label: string; statuses: ApplicationStatus[] };

const COLUMNS: Column[] = [
  ...ACTIVE_STATUSES.map((status) => ({
    key: status,
    label: STAGES[status].label,
    statuses: [status],
  })),
  { key: 'closed', label: 'Closed', statuses: [...CLOSED_STATUSES] },
];

type Move = (application: Application, to: ApplicationStatus | 'closed') => void;

type CardProps = {
  application: Application;
  journey?: ApplicationJourney;
  now: number;
  onMove: Move;
  onDragStart: (event: DragEvent) => void;
  onDragEnd: () => void;
  dragging: boolean;
};

const Card = ({
  application,
  journey,
  now,
  onMove,
  onDragStart,
  onDragEnd,
  dragging,
}: CardProps) => {
  const { id, company, position, status, createdAt } = application;
  const since = journey?.events.at(-1)?.changedAt ?? createdAt;
  const days = daysAgo(since, now);
  const closed = isClosed(status);
  const timeInStage = closed
    ? `${STAGES[status].label} ${days === 0 ? 'today' : `${formatDays(days)} ago`}`
    : days === 0
      ? 'Since today'
      : `${formatDays(days)} here`;

  return (
    <li
      draggable={!closed}
      onDragStart={onDragStart}
      onDragEnd={onDragEnd}
      className={cx(
        'relative rounded-lg border border-line bg-surface p-3 transition-colors hover:border-muted',
        !closed && 'lg:cursor-grab',
        dragging && 'opacity-40',
      )}
    >
      <Link
        to={`/applications/${id}`}
        // The link covers the whole card, and its text stays short for screen readers.
        className="font-semibold after:absolute after:inset-0 after:rounded-lg"
        draggable={false}
      >
        {company}
      </Link>
      <p className="mt-0.5 text-sm text-muted">{position}</p>
      <p className="mt-3 flex flex-wrap gap-x-3 text-sm">
        {typeof journey?.latestScore === 'number' && (
          <span className="font-semibold">{journey.latestScore}% match</span>
        )}
        <span className="whitespace-nowrap text-muted">{timeInStage}</span>
      </p>
      <MoveSelect
        application={application}
        onMove={(to) => onMove(application, to)}
        className="relative mt-3"
      />
    </li>
  );
};

type BoardProps = {
  applications: Application[];
  journeys: Record<string, ApplicationJourney>;
  now: number;
  onMove: Move;
};

export const Board = ({ applications, journeys, now, onMove }: BoardProps) => {
  const [dragged, setDragged] = useState<Application | null>(null);
  const [over, setOver] = useState<Column['key'] | null>(null);

  const accepts = (column: Column) =>
    dragged !== null &&
    column.statuses.some((status) => TRANSITIONS[dragged.status].includes(status));

  const stop = () => {
    setDragged(null);
    setOver(null);
  };

  return (
    <div className="grid gap-x-3 gap-y-8 lg:grid-cols-6">
      {COLUMNS.map((column) => {
        const items = applications.filter(({ status }) => column.statuses.includes(status));
        const accepting = accepts(column);

        return (
          <section
            key={column.key}
            aria-label={`${column.label}, ${items.length}`}
            onDragOver={(event) => {
              if (accepting) {
                // Without this the browser does not allow the drop.
                event.preventDefault();
                setOver(column.key);
              }
            }}
            onDragLeave={(event) => {
              if (!event.currentTarget.contains(event.relatedTarget as Node | null)) {
                setOver(null);
              }
            }}
            onDrop={(event) => {
              event.preventDefault();
              if (dragged && accepting) {
                onMove(dragged, column.key);
              }
              stop();
            }}
            className={cx(
              'rounded-xl outline-2 -outline-offset-2 transition lg:min-h-96 lg:p-2',
              items.length === 0 && 'max-lg:hidden',
              !accepting && 'outline-transparent',
              accepting && over !== column.key && 'outline-accent/50 outline-dashed',
              accepting && over === column.key && 'bg-accent/15 outline-accent',
              dragged && !accepting && !column.statuses.includes(dragged.status) && 'opacity-40',
            )}
          >
            <h2 className="mb-3 flex items-center gap-2 px-1 font-semibold">
              <StageDot status={column.statuses[0]} />
              {column.label}
              <span className="ml-auto font-normal text-muted">{items.length}</span>
            </h2>
            <ul className="space-y-2">
              {items.map((application) => (
                <Card
                  key={application.id}
                  application={application}
                  journey={journeys[application.id]}
                  now={now}
                  onMove={onMove}
                  dragging={dragged?.id === application.id}
                  onDragStart={(event) => {
                    event.dataTransfer.effectAllowed = 'move';
                    // Firefox only starts a drag that carries data.
                    event.dataTransfer.setData('text/plain', application.company);
                    setDragged(application);
                  }}
                  onDragEnd={stop}
                />
              ))}
            </ul>
          </section>
        );
      })}
    </div>
  );
};
