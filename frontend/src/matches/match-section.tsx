import { useEffect, useState } from 'react';
import { Link } from 'react-router';
import type { Application, MatchAnalysis, ResumeSummary } from '../api/types.ts';
import { useApplications } from '../applications/store.tsx';
import { useSession } from '../session/session.tsx';
import { Button } from '../ui/button.tsx';
import { Notice } from '../ui/notice.tsx';
import { errorMessage, useSubmit } from '../ui/use-submit.ts';
import { AnalysisReport } from './analysis-report.tsx';

const SAMPLE_MODEL = 'handwritten-sample';

const dateFormat = new Intl.DateTimeFormat('en', { dateStyle: 'medium' });

type Loaded = { analyses: MatchAnalysis[]; resumes: ResumeSummary[] };

export const MatchSection = ({ application }: { application: Application }) => {
  const { api } = useSession();
  const { setScore } = useApplications();
  const [loaded, setLoaded] = useState<Loaded | null>(null);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [resumeId, setResumeId] = useState('');
  const [selectedId, setSelectedId] = useState('');
  const { pending, error, submit } = useSubmit();
  const { id, jobDescription } = application;

  useEffect(() => {
    const controller = new AbortController();
    const { signal } = controller;

    Promise.all([
      api.get<{ items: MatchAnalysis[] }>(`/applications/${id}/matches`, { signal }),
      api.get<{ items: ResumeSummary[] }>('/resumes', { signal }),
    ]).then(
      ([matches, resumes]) => {
        if (!signal.aborted) {
          setLoaded({ analyses: matches.items, resumes: resumes.items });
          setResumeId(resumes.items[0]?.id ?? '');
        }
      },
      (err) => {
        if (!signal.aborted) {
          setLoadError(errorMessage(err));
        }
      },
    );

    return () => controller.abort();
  }, [api, id]);

  if (loadError) {
    return <Notice tone="error">The analyses could not be loaded. {loadError}</Notice>;
  }

  if (!loaded) {
    return <p className="text-muted">Loading the analyses…</p>;
  }

  const { analyses, resumes } = loaded;
  const analysis = analyses.find((item) => item.id === selectedId) ?? analyses[0];

  const analyze = () =>
    submit(async () => {
      const result = await api.post<{ analysis: MatchAnalysis; cached: boolean }>(
        `/applications/${id}/match`,
        { resumeId },
      );
      // A cached answer is already in the list: moving it to the top is enough.
      const others = analyses.filter((item) => item.id !== result.analysis.id);
      setLoaded({ resumes, analyses: [result.analysis, ...others] });
      setSelectedId(result.analysis.id);
      if (!result.cached) {
        setScore(id, result.analysis.score);
      }
    });

  const missing = !jobDescription ? (
    'Add the job description to this application to compare it with your CV.'
  ) : resumes.length === 0 ? (
    <>
      <Link to="/resumes" className="text-accent underline">
        Add a CV
      </Link>{' '}
      to compare it with this offer.
    </>
  ) : null;

  return (
    <div>
      {missing ? (
        <p className="text-muted">{missing}</p>
      ) : (
        <div className="flex flex-wrap items-center gap-3">
          <select
            aria-label="CV to compare"
            value={resumeId}
            onChange={(event) => setResumeId(event.target.value)}
            className="min-h-10 max-w-full rounded-lg border border-line bg-surface px-3 py-2"
          >
            {resumes.map(({ id: value, title }) => (
              <option key={value} value={value}>
                {title}
              </option>
            ))}
          </select>
          <Button variant={analysis ? 'secondary' : 'primary'} onClick={analyze} disabled={pending}>
            {pending ? 'Comparing…' : analysis ? 'Compare again' : 'Compare with this offer'}
          </Button>
        </div>
      )}
      {error && (
        <Notice tone="error" className="mt-4">
          {error}
        </Notice>
      )}

      {analysis && (
        <div className="mt-8">
          {analysis.model === SAMPLE_MODEL && (
            <p className="mb-6 text-sm text-muted">
              This is a sample written by hand for the demo, not an answer from an AI model.
            </p>
          )}
          <AnalysisReport report={analysis} />
          {analyses.length > 1 && (
            <label className="mt-8 flex flex-wrap items-center gap-3 text-sm text-muted">
              Other analyses of this offer
              <select
                value={analysis.id}
                onChange={(event) => setSelectedId(event.target.value)}
                className="rounded-md border border-line bg-surface px-2 py-1 text-ink"
              >
                {analyses.map((item) => (
                  <option key={item.id} value={item.id}>
                    {dateFormat.format(new Date(item.createdAt))}: {item.score} of 100
                  </option>
                ))}
              </select>
            </label>
          )}
        </div>
      )}
    </div>
  );
};
