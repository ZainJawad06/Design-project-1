import type { ReactNode } from 'react';
import type { TapeColor } from '../../types';
import { Tape } from './Tape';

interface PolaroidProps {
  tapeColor?: TapeColor;
  children: ReactNode;
  footer?: ReactNode;
  className?: string;
}

export function Polaroid({
  tapeColor = 'stone',
  children,
  footer,
  className = '',
}: PolaroidProps) {
  return (
    <article
      className={`relative flex flex-col border border-[#BEB8AD] bg-[#F6F4EE] p-3 pt-5 transition-colors hover:border-[#333333] ${className}`}
    >
      <div className="absolute -top-2.5 left-1/2 -translate-x-1/2 -rotate-2">
        <Tape color={tapeColor} />
      </div>
      <div className="bg-lined-paper flex-1 border border-[#E6E1D7] px-3 py-2">
        {children}
      </div>
      {footer ? (
        <div className="mt-2.5 flex items-center justify-between gap-2 pt-1">
          {footer}
        </div>
      ) : null}
    </article>
  );
}
