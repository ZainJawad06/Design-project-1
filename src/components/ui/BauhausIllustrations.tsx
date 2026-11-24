export function CatRunnerIcon({ className = 'h-10 w-12' }: { className?: string }) {
  return (
    <svg
      viewBox="0 0 64 48"
      fill="none"
      aria-hidden="true"
      className={className}
    >
      {/* Minimal flat ink cat silhouette echoing the reference concept sheet */}
      <line x1="6" y1="26" x2="14" y2="26" stroke="#777777" strokeWidth="1.5" strokeLinecap="round" />
      <line x1="4" y1="31" x2="11" y2="31" stroke="#777777" strokeWidth="1.5" strokeLinecap="round" />
      <path
        d="M19 30 C19 23, 27 20, 37 21 C42 21, 46 18, 49 16 L51 11 L53 16 L57 12 L57 19 C59 22, 58 28, 53 31 L56 37 L51 37 L48 32 L32 32 L27 37 L22 37 L25 31 C21 31, 19 30, 19 30 Z"
        fill="#111111"
      />
      <circle cx="48" cy="24" r="4" fill="#F6F4EE" />
      <circle cx="53.5" cy="20" r="1" fill="#F6F4EE" />
    </svg>
  );
}

export function CatJumpIcon({ className = 'h-10 w-12' }: { className?: string }) {
  return (
    <svg
      viewBox="0 0 64 48"
      fill="none"
      aria-hidden="true"
      className={className}
    >
      <path
        d="M16 34 C14 25, 22 18, 34 17 C40 16, 44 13, 47 10 L49 6 L51 10 L55 7 L55 14 C57 18, 55 24, 49 27 C43 30, 32 31, 24 34 L18 39 L15 36 Z"
        fill="#F6F4EE"
        stroke="#111111"
        strokeWidth="1.75"
        strokeLinejoin="round"
      />
      <path d="M29 19 C33 18, 37 20, 37 24 C34 25, 30 23, 29 19 Z" fill="#111111" />
      <path d="M47 10 L55 14 L51 17 L46 14 Z" fill="#111111" />
      <circle cx="51" cy="14.5" r="0.9" fill="#F6F4EE" />
      <line x1="11" y1="36" x2="15" y2="33" stroke="#777777" strokeWidth="1.4" strokeLinecap="round" />
      <line x1="13" y1="41" x2="17" y2="38" stroke="#777777" strokeWidth="1.4" strokeLinecap="round" />
    </svg>
  );
}

export function CatRestIcon({ className = 'h-10 w-12' }: { className?: string }) {
  return (
    <svg
      viewBox="0 0 64 48"
      fill="none"
      aria-hidden="true"
      className={className}
    >
      <path
        d="M20 38 C17 30, 21 20, 31 19 C36 18, 41 19, 44 21 L46 16 L49 20 L53 16 L54 23 C56 27, 54 36, 46 38 Z"
        fill="#F6F4EE"
        stroke="#111111"
        strokeWidth="1.75"
        strokeLinejoin="round"
      />
      <path d="M21 28 C25 25, 30 28, 29 34 C25 36, 21 34, 21 28 Z" fill="#111111" />
      <circle cx="48" cy="25" r="1" fill="#111111" />
      <circle cx="52" cy="25" r="1" fill="#111111" />
      <path d="M49 28 Q50 29.5 51 28" stroke="#111111" strokeWidth="1.2" strokeLinecap="round" />
    </svg>
  );
}

export function PaletteStrip() {
  const swatches = [
    { hex: '#111111', label: '111111' },
    { hex: '#333333', label: '333333' },
    { hex: '#777777', label: '777777' },
    { hex: '#BEB8AD', label: 'BEB8AD' },
    { hex: '#E6E1D7', label: 'E6E1D7' },
    { hex: '#F6F4EE', label: 'F6F4EE', bordered: true },
  ];

  return (
    <div className="flex flex-wrap items-center gap-4">
      {swatches.map((s) => (
        <div key={s.label} className="flex flex-col items-center gap-1.5">
          <span
            className={`h-6 w-6 rounded-full ${
              s.bordered ? 'border border-[#777777]' : ''
            }`}
            style={{ backgroundColor: s.hex }}
            aria-hidden="true"
          />
          <span className="font-dm-mono text-[10px] tracking-[0.08em] text-[#777777] tabular-nums">
            {s.label}
          </span>
        </div>
      ))}
    </div>
  );
}
