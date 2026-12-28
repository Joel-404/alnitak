import type { MatchAnalysis } from '../api/types.ts';

const VERDICTS = { strong: 'Strong match', partial: 'Partial match', weak: 'Weak match' };

// The same limits the prompt gives to the model: 50 and 80.
const ZONES = [
  { label: 'Weak', from: 0, to: 50 },
  { label: 'Partial', from: 50, to: 80 },
  { label: 'Strong', from: 80, to: 100 },
];

// A position on a scale instead of a lone number: it shows how far the next level is.
export const ScoreScale = ({ score, verdict }: Pick<MatchAnalysis, 'score' | 'verdict'>) => (
  <div>
    <p className="text-2xl font-bold tracking-tight">
      {VERDICTS[verdict]}, {score} of 100
    </p>
    <div aria-hidden="true" className="relative mt-5 flex gap-1">
      {ZONES.map(({ label, from, to }) => (
        <div key={label} style={{ width: `${to - from}%` }}>
          <div className={`h-1.5 rounded-full ${score >= from ? 'bg-accent/35' : 'bg-line'}`} />
          <p className="mt-3 text-sm text-muted">{label}</p>
        </div>
      ))}
      <span
        className="absolute top-[3px] size-5 -translate-x-1/2 -translate-y-1/2 rounded-full bg-accent ring-4 ring-canvas"
        style={{ left: `${Math.min(Math.max(score, 2), 98)}%` }}
      />
    </div>
  </div>
);
