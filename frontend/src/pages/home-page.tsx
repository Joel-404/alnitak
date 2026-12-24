import { OrionBelt } from '../components/orion-belt.tsx';

export const HomePage = () => (
  <div className="grid flex-1 items-center gap-12 md:grid-cols-[3fr_2fr]">
    <div>
      <h1 className="max-w-xl text-4xl font-bold tracking-tight text-balance sm:text-5xl">
        Know where every job application stands
      </h1>
      <p className="mt-5 max-w-lg text-lg text-muted">
        Keep your applications and their history in one place, and see how your CV matches each
        offer before you send it.
      </p>
    </div>
    <div className="flex justify-center md:justify-end">
      <OrionBelt />
    </div>
  </div>
);
