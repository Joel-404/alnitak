import type { MatchAnalysis } from '../api/types.ts';
import { ScoreScale } from './score-scale.tsx';

export type Report = Pick<
  MatchAnalysis,
  'score' | 'verdict' | 'summary' | 'strengths' | 'gaps' | 'suggestions'
>;

// Must-haves first: they decide whether it is worth applying.
const byImportance = (gaps: Report['gaps']) =>
  [...gaps].sort(
    (a, b) => Number(b.importance === 'must_have') - Number(a.importance === 'must_have'),
  );

export const AnalysisReport = ({ report }: { report: Report }) => (
  <div>
    <ScoreScale score={report.score} verdict={report.verdict} />
    <p className="mt-6 max-w-prose text-lg">{report.summary}</p>

    <div className="mt-8 grid gap-x-10 gap-y-8 md:grid-cols-2">
      <section>
        <h3 className="mb-3 font-semibold">What fits</h3>
        {report.strengths.length === 0 && (
          <p className="text-muted">Nothing in the CV matches this offer.</p>
        )}
        <ul className="space-y-5">
          {report.strengths.map(({ point, evidence }) => (
            <li key={point}>
              <p className="font-medium">{point}</p>
              <blockquote className="mt-1 border-l-2 border-accent pl-3 text-sm text-muted">
                {evidence}
              </blockquote>
            </li>
          ))}
        </ul>
      </section>
      <section>
        <h3 className="mb-3 font-semibold">What is missing</h3>
        {report.gaps.length === 0 && <p className="text-muted">The CV covers every requirement.</p>}
        <ul className="space-y-5">
          {byImportance(report.gaps).map(({ requirement, importance, detail }) => (
            <li key={requirement}>
              <p className="font-medium">
                {requirement}{' '}
                <span
                  className={
                    importance === 'must_have'
                      ? 'text-sm text-danger'
                      : 'text-sm font-normal text-muted'
                  }
                >
                  {importance === 'must_have' ? 'Required' : 'Optional'}
                </span>
              </p>
              <p className="mt-1 text-sm text-muted">{detail}</p>
            </li>
          ))}
        </ul>
      </section>
    </div>

    {report.suggestions.length > 0 && (
      <section className="mt-8">
        <h3 className="mb-3 font-semibold">Before you send this CV</h3>
        <ul className="max-w-prose list-disc space-y-2 pl-5 marker:text-accent">
          {report.suggestions.map((suggestion) => (
            <li key={suggestion}>{suggestion}</li>
          ))}
        </ul>
      </section>
    )}
  </div>
);
