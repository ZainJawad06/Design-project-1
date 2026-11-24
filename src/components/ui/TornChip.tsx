interface TornChipProps {
  label: string;
  active?: boolean;
  onClick?: () => void;
}

export function TornChip({ label, active = false, onClick }: TornChipProps) {
  const baseClass = `inline-flex items-center gap-1.5 px-2.5 py-0.5 text-[11px] font-dm-mono uppercase tracking-[0.12em] whitespace-nowrap shrink-0 transition-colors ${
    active
      ? 'bg-[#111111] text-[#F6F4EE]'
      : 'bg-[#E6E1D7] text-[#111111] hover:bg-[#BEB8AD]'
  }`;

  const clipStyle = {
    clipPath:
      'polygon(0% 0%, 96% 0%, 100% 22%, 95% 44%, 100% 68%, 95% 88%, 98% 100%, 2% 100%, 0% 80%, 3% 54%, 0% 26%)',
  };

  if (onClick) {
    return (
      <button
        type="button"
        onClick={onClick}
        style={clipStyle}
        className={`${baseClass} cursor-pointer`}
      >
        <span>{label}</span>
      </button>
    );
  }

  return (
    <span style={clipStyle} className={baseClass}>
      <span>{label}</span>
    </span>
  );
}
