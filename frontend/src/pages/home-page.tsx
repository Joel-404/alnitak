import { useState } from 'react';
import { sampleReport } from '../home/sample-report.ts';
import { sampleSky } from '../home/sample-sky.ts';
import { AnalysisReport } from '../matches/analysis-report.tsx';
import { DemoButton } from '../session/demo-button.tsx';
import { AFTER_LOGIN } from '../session/after-login.ts';
import { useSession } from '../session/session.tsx';
import { SkyMap } from '../sky/sky-map.tsx';
import { ButtonLink } from '../ui/button.tsx';

export const HomePage = () => {
  const { session } = useSession();
  const [now] = useState(() => Date.now());

  return (
    <>
      <div className="grid items-end gap-x-12 gap-y-8 lg:grid-cols-[3fr_2fr]">
        <h1 className="text-5xl leading-[1.02] font-extrabold tracking-tight text-balance sm:text-7xl">
          Chart your way to an offer
        </h1>
        <div>
          <p className="max-w-md text-lg text-muted">
            Alnitak keeps every job application and its history in one place, and shows how your CV
            matches each offer, with evidence.
          </p>
          <div className="mt-6 flex flex-col gap-3 sm:flex-row sm:items-start">
            {session ? (
              <ButtonLink to={AFTER_LOGIN}>Open your applications</ButtonLink>
            ) : (
              <>
                <DemoButton />
                <ButtonLink to="/register" variant="secondary">
                  Create an account
                </ButtonLink>
              </>
            )}
          </div>
        </div>
      </div>
      <section className="mt-12 sm:mt-16" aria-label="Example">
        <SkyMap stars={sampleSky(now)} now={now} label="Sky map of a sample job search" />
      </section>
      <section className="mt-16 border-t border-line pt-12 sm:mt-24 sm:pt-16">
        <h2 className="max-w-2xl text-3xl font-bold tracking-tight text-balance sm:text-4xl">
          Know what to fix before you send your CV
        </h2>
        <p className="mt-4 mb-10 max-w-prose text-lg text-muted">
          Every strength quotes your CV and every gap points to the offer, so you can check the
          answer instead of trusting a number. This is a sample.
        </p>
        <AnalysisReport report={sampleReport} />
      </section>
    </>
  );
};
