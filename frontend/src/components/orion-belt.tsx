// The three stars of Orion's Belt. Alnitak, the project's name, is the highlighted one.
export const OrionBelt = () => (
  <svg
    viewBox="0 0 320 240"
    role="img"
    aria-label="Orion's Belt, with the star Alnitak highlighted"
    className="w-full max-w-sm"
  >
    <path d="M264 48 168 116 64 184" fill="none" strokeWidth="1.5" className="stroke-line" />
    <circle cx="264" cy="48" r="6" className="fill-muted" />
    <circle cx="168" cy="116" r="7" className="fill-muted" />
    <circle cx="64" cy="184" r="30" className="fill-accent/15" />
    <circle cx="64" cy="184" r="12" className="fill-accent" />
    <g fontSize="13" className="fill-muted">
      <text x="264" y="28" textAnchor="middle">
        Mintaka
      </text>
      <text x="168" y="96" textAnchor="middle">
        Alnilam
      </text>
      <text x="108" y="189" fontWeight="700" className="fill-ink">
        Alnitak
      </text>
    </g>
  </svg>
);
