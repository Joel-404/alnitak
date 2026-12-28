import { useEffect, useId, useRef, useState } from 'react';
import { Link } from 'react-router';
import { isClosed, STAGES } from '../applications/stages.ts';
import { cx } from '../ui/cx.ts';
import { layoutSky, starLabel, type PlacedStar, type SkyStar } from './sky-layout.ts';

const dayFormat = new Intl.DateTimeFormat('en', { month: 'short', day: 'numeric' });

// The drawing follows the real width in pixels, so text keeps its size on a phone.
const useWidth = (initial: number) => {
  const ref = useRef<HTMLDivElement>(null);
  const [width, setWidth] = useState(initial);

  useEffect(() => {
    if (!ref.current || typeof ResizeObserver === 'undefined') {
      return;
    }
    const observer = new ResizeObserver(([entry]) =>
      setWidth(Math.max(280, entry.contentRect.width)),
    );
    observer.observe(ref.current);
    return () => observer.disconnect();
  }, []);

  return [ref, width] as const;
};

const describe = (star: SkyStar) => {
  const { status, at } = star.events[star.events.length - 1];
  const score = star.score === null ? '' : `, ${star.score}% match`;
  return `${star.company}, ${star.position}: ${STAGES[status].label} since ${dayFormat.format(at)}${score}`;
};

type StarProps = {
  star: PlacedStar;
  index: number;
  dimmed: boolean;
  showLabel: boolean;
  glow: string;
};

const Star = ({ star, index, dimmed, showLabel, glow }: StarProps) => {
  const { points, head, radius, label } = star;
  const closed = isClosed(head.status);
  const climb = closed ? points.slice(0, -1) : points;
  const last = climb[climb.length - 1];
  const delay = { animationDelay: `${index * 120}ms` };

  return (
    <g className={cx('transition-opacity', dimmed && 'opacity-20')}>
      <polyline
        points={climb.map(({ x, y }) => `${x},${y}`).join(' ')}
        fill="none"
        strokeWidth="1.5"
        pathLength="1"
        strokeDasharray="1"
        className={cx('animate-draw', STAGES[last?.status ?? head.status].stroke)}
        strokeOpacity="0.65"
        style={delay}
      />
      {closed && last && (
        <line
          x1={last.x}
          y1={last.y}
          x2={head.x}
          y2={head.y}
          strokeWidth="1.5"
          strokeDasharray="2 5"
          className="animate-rise stroke-stage-closed"
          style={delay}
        />
      )}
      {points.slice(0, -1).map((point) => (
        <circle
          key={point.at + point.status}
          cx={point.x}
          cy={point.y}
          r="3"
          className={STAGES[point.status].fill}
        />
      ))}
      {!closed && <circle cx={head.x} cy={head.y} r={radius * 3} fill={`url(#${glow})`} />}
      <circle
        cx={head.x}
        cy={head.y}
        r={closed ? 5 : radius}
        strokeWidth={closed ? 2 : 0}
        className={
          closed ? cx('fill-canvas', STAGES[head.status].stroke) : STAGES[head.status].fill
        }
      />
      {/* Easier to hit with a finger than the star itself */}
      <circle cx={head.x} cy={head.y} r="20" fill="transparent" />
      {showLabel && (
        <text
          x={label.x}
          y={label.y}
          textAnchor={label.anchor}
          className={cx('sky-label text-sm font-medium', closed ? 'fill-muted' : 'fill-ink')}
        >
          {starLabel(star.company)}
        </text>
      )}
    </g>
  );
};

type SkyMapProps = {
  stars: SkyStar[];
  label: string;
  height?: number;
  now?: number;
  // When given, each star is a link.
  hrefFor?: (id: string) => string;
  // The line of text under the map
  caption?: boolean;
};

const MAX_LABELS = 16;

export const SkyMap = ({
  stars,
  label,
  height = 440,
  now,
  hrefFor,
  caption = true,
}: SkyMapProps) => {
  const [ref, width] = useWidth(960);
  const [openedAt] = useState(() => Date.now());
  const [activeId, setActiveId] = useState<string | null>(null);
  const glowPrefix = useId();

  const sky = layoutSky(stars, { width, height, now: now ?? openedAt });
  const active = stars.find((star) => star.id === activeId);

  return (
    <div ref={ref}>
      <svg
        width={width}
        height={height}
        viewBox={`0 0 ${width} ${height}`}
        role="group"
        aria-label={label}
        className="block max-w-full overflow-visible"
      >
        <defs>
          {sky.bands.map(({ status }) => (
            <radialGradient
              key={status}
              id={`${glowPrefix}${status}`}
              className={STAGES[status].text}
            >
              <stop offset="0.3" stopColor="currentColor" stopOpacity="0.35" />
              <stop offset="1" stopColor="currentColor" stopOpacity="0" />
            </radialGradient>
          ))}
        </defs>

        {sky.bands.map((band, level) => (
          <g key={band.status}>
            <path
              d={band.path}
              fill="none"
              className={level === 0 ? 'stroke-muted' : 'stroke-line'}
              strokeWidth={level === 0 ? 1.5 : 1}
            />
            <text
              x={band.label.x}
              y={band.label.y}
              className={cx('sky-label text-sm', STAGES[band.status].fill)}
            >
              {STAGES[band.status].label}
            </text>
          </g>
        ))}
        <text x={sky.bands[0].label.x} y={height - 42} className="fill-stage-closed text-sm">
          Closed
        </text>

        {sky.ticks.map(({ at, x, y }, index) => (
          <text
            key={at}
            x={x}
            y={y}
            textAnchor={index === sky.ticks.length - 1 && width < 600 ? 'end' : 'middle'}
            className="fill-muted text-xs"
          >
            {index === sky.ticks.length - 1 ? 'Today' : dayFormat.format(at)}
          </text>
        ))}

        {sky.stars.map((star, index) => {
          const events = {
            onPointerEnter: () => setActiveId(star.id),
            onPointerLeave: () => setActiveId(null),
            onFocus: () => setActiveId(star.id),
            onBlur: () => setActiveId(null),
          };
          const drawing = (
            <Star
              star={star}
              index={index}
              dimmed={activeId !== null && activeId !== star.id}
              showLabel={stars.length <= MAX_LABELS || activeId === star.id}
              glow={`${glowPrefix}${star.head.status}`}
            />
          );

          return hrefFor ? (
            <Link key={star.id} to={hrefFor(star.id)} aria-label={describe(star)} {...events}>
              {drawing}
            </Link>
          ) : (
            <g key={star.id} role="img" aria-label={describe(star)} {...events}>
              {drawing}
            </g>
          );
        })}
      </svg>
      {caption && (
        <p aria-hidden="true" className="mt-3 min-h-6 text-sm text-muted">
          {active
            ? describe(active)
            : 'Each star is an application. It climbs with every stage, and grows with how well your CV matches.'}
        </p>
      )}
    </div>
  );
};
