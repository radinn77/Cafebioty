import React from 'react';
import { CB_MAIN_LOGO_PATH } from '../lib/avatar';

interface BrandLogoProps {
  size?: 'xs' | 'sm' | 'md' | 'lg' | 'xl';
  layout?: 'icon' | 'stacked' | 'inline';
  shape?: 'circle' | 'rounded';
  showWordmark?: boolean;
  className?: string;
}

const SIZE_MAP = {
  xs: { img: 'w-8 h-8', radius: 'rounded-xl', wordmark: 'text-[10px] sm:text-xs' },
  sm: { img: 'w-10 h-10', radius: 'rounded-2xl', wordmark: 'text-xs sm:text-sm' },
  md: { img: 'w-11 h-11 sm:w-12 sm:h-12', radius: 'rounded-2xl', wordmark: 'text-sm sm:text-base' },
  lg: { img: 'w-14 h-14 sm:w-16 sm:h-16', radius: 'rounded-3xl', wordmark: 'text-base sm:text-lg' },
  xl: { img: 'w-16 h-16 sm:w-20 sm:h-20', radius: 'rounded-3xl', wordmark: 'text-lg sm:text-xl' },
} as const;

export const BrandLogo: React.FC<BrandLogoProps> = ({
  size = 'sm',
  layout = 'inline',
  shape = 'circle',
  showWordmark = false,
  className = '',
}) => {
  const cfg = SIZE_MAP[size];
  const frameRadius = shape === 'circle' ? 'rounded-full' : cfg.radius;

  const mark = (
    <span
      className={`relative inline-flex items-center justify-center overflow-hidden bg-white ring-1 ring-[#E27396]/35 shadow-[0_6px_18px_rgba(226,115,150,0.22)] shrink-0 ${frameRadius} ${cfg.img}`}
    >
      <img
        src={CB_MAIN_LOGO_PATH}
        alt="cafebioty"
        referrerPolicy="no-referrer"
        className="w-full h-full object-contain scale-[1.06] select-none pointer-events-none"
      />
    </span>
  );

  if (!showWordmark || layout === 'icon') {
    return <span className={`inline-flex items-center justify-center ${className}`}>{mark}</span>;
  }

  if (layout === 'stacked') {
    return (
      <span
        dir="ltr"
        className={`inline-flex flex-col items-center justify-center leading-none select-none ${className}`}
      >
        {mark}
        <span
          className={`mt-1 font-['Plus_Jakarta_Sans',system-ui,sans-serif] font-semibold lowercase tracking-[0.14em] leading-none text-[#2B1822] whitespace-nowrap ${cfg.wordmark}`}
        >
          cafebioty
        </span>
      </span>
    );
  }

  return (
    <span
      dir="ltr"
      className={`inline-flex items-center gap-2.5 leading-none select-none ${className}`}
    >
      {mark}
      <span
        className={`font-['Plus_Jakarta_Sans',system-ui,sans-serif] font-semibold lowercase tracking-[0.14em] leading-none text-[#2B1822] whitespace-nowrap ${cfg.wordmark}`}
      >
        cafebioty
      </span>
    </span>
  );
};
