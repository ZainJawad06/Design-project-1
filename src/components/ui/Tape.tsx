import type { TapeColor } from '../../types';

interface TapeProps {
  color?: TapeColor;
  className?: string;
}

const TAPE_STYLES: Record<TapeColor, { bg: string; border: string }> = {
  linen: { bg: '#E6E1D7', border: '#BEB8AD' },
  stone: { bg: '#BEB8AD', border: '#777777' },
  slate: { bg: '#777777', border: '#333333' },
  charcoal: { bg: '#333333', border: '#111111' },
  ink: { bg: '#111111', border: '#111111' },
};

export const TAPE_OPTIONS: { value: TapeColor; label: string; hex: string }[] = [
  { value: 'linen', label: 'Linen', hex: '#E6E1D7' },
  { value: 'stone', label: 'Stone', hex: '#BEB8AD' },
  { value: 'slate', label: 'Slate', hex: '#777777' },
  { value: 'charcoal', label: 'Charcoal', hex: '#333333' },
  { value: 'ink', label: 'Ink', hex: '#111111' },
];

export function Tape({ color = 'stone', className = '' }: TapeProps) {
  const palette = TAPE_STYLES[color] ?? TAPE_STYLES.stone;
  return (
    <div
      aria-hidden="true"
      className={`pointer-events-none relative h-5 w-24 select-none ${className}`}
      style={{
        backgroundColor: palette.bg,
        borderTop: `1px solid ${palette.border}`,
        borderBottom: `1px solid ${palette.border}`,
        clipPath:
          'polygon(4% 0%, 96% 0%, 100% 25%, 97% 50%, 100% 75%, 96% 100%, 4% 100%, 0% 75%, 3% 50%, 0% 25%)',
      }}
    />
  );
}
