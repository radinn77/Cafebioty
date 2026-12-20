import React from 'react';

export interface CountryMeta {
  code: string;
  nameEn: string;
  nameFa: string;
  aliases: string[];
}

export const PRODUCT_COUNTRIES: CountryMeta[] = [
  { code: 'KR', nameEn: 'South Korea', nameFa: 'کره جنوبی', aliases: ['kr', 'korea', 'south korea', 'k-beauty', 'کره', 'کره جنوبی'] },
  { code: 'FR', nameEn: 'France', nameFa: 'فرانسه', aliases: ['fr', 'france', 'french', 'فرانسه'] },
  { code: 'IR', nameEn: 'Iran', nameFa: 'ایران', aliases: ['ir', 'iran', 'ایران'] },
  { code: 'DE', nameEn: 'Germany', nameFa: 'آلمان', aliases: ['de', 'germany', 'deutschland', 'آلمان'] },
  { code: 'CH', nameEn: 'Switzerland', nameFa: 'سوئیس', aliases: ['ch', 'switzerland', 'swiss', 'سوئیس'] },
  { code: 'JP', nameEn: 'Japan', nameFa: 'ژاپن', aliases: ['jp', 'japan', 'j-beauty', 'ژاپن'] },
  { code: 'US', nameEn: 'USA', nameFa: 'آمریکا', aliases: ['us', 'usa', 'united states', 'america', 'آمریکا', 'ایالات متحده'] },
  { code: 'GB', nameEn: 'United Kingdom', nameFa: 'انگلیس', aliases: ['gb', 'uk', 'united kingdom', 'england', 'britain', 'انگلیس', 'بریتانیا'] },
  { code: 'IT', nameEn: 'Italy', nameFa: 'ایتالیا', aliases: ['it', 'italy', 'ایتالیا'] },
  { code: 'ES', nameEn: 'Spain', nameFa: 'اسپانیا', aliases: ['es', 'spain', 'اسپانیا'] },
  { code: 'TR', nameEn: 'Turkey', nameFa: 'ترکیه', aliases: ['tr', 'turkey', 'turkiye', 'ترکیه'] },
  { code: 'CA', nameEn: 'Canada', nameFa: 'کانادا', aliases: ['ca', 'canada', 'کانادا'] },
  { code: 'SE', nameEn: 'Sweden', nameFa: 'سوئد', aliases: ['se', 'sweden', 'سوئد'] },
  { code: 'PL', nameEn: 'Poland', nameFa: 'لهستان', aliases: ['pl', 'poland', 'لهستان'] },
  { code: 'AU', nameEn: 'Australia', nameFa: 'استرالیا', aliases: ['au', 'australia', 'استرالیا'] },
  { code: 'CN', nameEn: 'China', nameFa: 'چین', aliases: ['cn', 'china', 'چین'] },
];

const COUNTRY_MAP = new Map(PRODUCT_COUNTRIES.map((c) => [c.code, c]));

export function normalizeCountryCode(raw?: string | null): string {
  const cleaned = String(raw || '').trim().toLowerCase();
  if (!cleaned) return 'KR';
  const upper = cleaned.toUpperCase();
  if (COUNTRY_MAP.has(upper)) return upper;

  for (const country of PRODUCT_COUNTRIES) {
    if (
      country.nameEn.toLowerCase() === cleaned ||
      country.nameFa === raw?.trim() ||
      country.aliases.includes(cleaned)
    ) {
      return country.code;
    }
  }
  return upper.slice(0, 2) || 'KR';
}

export function getCountryMeta(raw?: string | null): CountryMeta {
  const code = normalizeCountryCode(raw);
  return (
    COUNTRY_MAP.get(code) || {
      code,
      nameEn: code,
      nameFa: code,
      aliases: [],
    }
  );
}

const FlagGraphic: React.FC<{ code: string }> = ({ code }) => {
  switch (code) {
    case 'KR':
      return (
        <svg viewBox="0 0 24 24" className="w-full h-full">
          <rect width="24" height="24" fill="#FFFFFF" />
          <circle cx="12" cy="12" r="4.6" fill="#CD2E3A" />
          <path d="M12 12 A4.6 4.6 0 0 1 7.4 12 A2.3 2.3 0 0 0 12 12 Z" fill="#0047A0" />
          <path d="M12 12 A2.3 2.3 0 0 1 16.6 12 A4.6 4.6 0 0 1 7.4 12 Z" fill="#0047A0" />
          <g stroke="#111111" strokeWidth="1.15" strokeLinecap="round">
            <line x1="4.2" y1="7" x2="6.8" y2="4.4" />
            <line x1="5.4" y1="8.2" x2="8" y2="5.6" />
            <line x1="17.2" y1="19.6" x2="19.8" y2="17" />
            <line x1="16" y1="18.4" x2="18.6" y2="15.8" />
            <line x1="16" y1="5.6" x2="18.6" y2="8.2" />
            <line x1="5.4" y1="15.8" x2="8" y2="18.4" />
          </g>
        </svg>
      );
    case 'FR':
      return (
        <svg viewBox="0 0 24 24" className="w-full h-full">
          <rect x="0" y="0" width="8" height="24" fill="#0055A4" />
          <rect x="8" y="0" width="8" height="24" fill="#FFFFFF" />
          <rect x="16" y="0" width="8" height="24" fill="#EF4135" />
        </svg>
      );
    case 'IR':
      return (
        <svg viewBox="0 0 24 24" className="w-full h-full">
          <rect x="0" y="0" width="24" height="8" fill="#239F40" />
          <rect x="0" y="8" width="24" height="8" fill="#FFFFFF" />
          <rect x="0" y="16" width="24" height="8" fill="#DA0000" />
          <circle cx="12" cy="12" r="2.2" fill="#DA0000" />
          <circle cx="12" cy="11.7" r="1.35" fill="#FFFFFF" />
          <rect x="11.6" y="9.8" width="0.8" height="4.1" fill="#DA0000" rx="0.4" />
        </svg>
      );
    case 'DE':
      return (
        <svg viewBox="0 0 24 24" className="w-full h-full">
          <rect x="0" y="0" width="24" height="8" fill="#111111" />
          <rect x="0" y="8" width="24" height="8" fill="#DD0000" />
          <rect x="0" y="16" width="24" height="8" fill="#FFCE00" />
        </svg>
      );
    case 'CH':
      return (
        <svg viewBox="0 0 24 24" className="w-full h-full">
          <rect width="24" height="24" fill="#D52B1E" />
          <rect x="10" y="5" width="4" height="14" fill="#FFFFFF" rx="0.5" />
          <rect x="5" y="10" width="14" height="4" fill="#FFFFFF" rx="0.5" />
        </svg>
      );
    case 'JP':
      return (
        <svg viewBox="0 0 24 24" className="w-full h-full">
          <rect width="24" height="24" fill="#FFFFFF" />
          <circle cx="12" cy="12" r="5.5" fill="#BC002D" />
        </svg>
      );
    case 'US':
      return (
        <svg viewBox="0 0 24 24" className="w-full h-full">
          <rect width="24" height="24" fill="#FFFFFF" />
          <rect y="0" width="24" height="3.5" fill="#B22234" />
          <rect y="6.8" width="24" height="3.5" fill="#B22234" />
          <rect y="13.6" width="24" height="3.5" fill="#B22234" />
          <rect y="20.4" width="24" height="3.6" fill="#B22234" />
          <rect width="12.5" height="13.6" fill="#3C3B6E" />
          <circle cx="3.5" cy="3.8" r="0.8" fill="#FFFFFF" />
          <circle cx="6.5" cy="3.8" r="0.8" fill="#FFFFFF" />
          <circle cx="9.5" cy="3.8" r="0.8" fill="#FFFFFF" />
          <circle cx="5" cy="6.8" r="0.8" fill="#FFFFFF" />
          <circle cx="8" cy="6.8" r="0.8" fill="#FFFFFF" />
          <circle cx="3.5" cy="9.8" r="0.8" fill="#FFFFFF" />
          <circle cx="6.5" cy="9.8" r="0.8" fill="#FFFFFF" />
          <circle cx="9.5" cy="9.8" r="0.8" fill="#FFFFFF" />
        </svg>
      );
    case 'GB':
      return (
        <svg viewBox="0 0 24 24" className="w-full h-full">
          <rect width="24" height="24" fill="#012169" />
          <path d="M0 0 L24 24 M24 0 L0 24" stroke="#FFFFFF" strokeWidth="4.2" />
          <path d="M0 0 L24 24 M24 0 L0 24" stroke="#C8102E" strokeWidth="2.1" />
          <rect x="9.5" y="0" width="5" height="24" fill="#FFFFFF" />
          <rect x="0" y="9.5" width="24" height="5" fill="#FFFFFF" />
          <rect x="10.5" y="0" width="3" height="24" fill="#C8102E" />
          <rect x="0" y="10.5" width="24" height="3" fill="#C8102E" />
        </svg>
      );
    case 'IT':
      return (
        <svg viewBox="0 0 24 24" className="w-full h-full">
          <rect x="0" y="0" width="8" height="24" fill="#009246" />
          <rect x="8" y="0" width="8" height="24" fill="#FFFFFF" />
          <rect x="16" y="0" width="8" height="24" fill="#CE2B37" />
        </svg>
      );
    case 'ES':
      return (
        <svg viewBox="0 0 24 24" className="w-full h-full">
          <rect x="0" y="0" width="24" height="6" fill="#AA151B" />
          <rect x="0" y="6" width="24" height="12" fill="#F1BF00" />
          <rect x="0" y="18" width="24" height="6" fill="#AA151B" />
        </svg>
      );
    case 'TR':
      return (
        <svg viewBox="0 0 24 24" className="w-full h-full">
          <rect width="24" height="24" fill="#E30A17" />
          <circle cx="10.5" cy="12" r="5" fill="#FFFFFF" />
          <circle cx="12" cy="12" r="4" fill="#E30A17" />
          <circle cx="15.8" cy="12" r="1.6" fill="#FFFFFF" />
        </svg>
      );
    case 'CA':
      return (
        <svg viewBox="0 0 24 24" className="w-full h-full">
          <rect x="0" y="0" width="6" height="24" fill="#FF0000" />
          <rect x="6" y="0" width="12" height="24" fill="#FFFFFF" />
          <rect x="18" y="0" width="6" height="24" fill="#FF0000" />
          <path d="M12 6.5 L13.6 10 L16.2 9.4 L14.5 12.2 L15.5 14.8 L12.6 14 L12.6 17.5 L11.4 17.5 L11.4 14 L8.5 14.8 L9.5 12.2 L7.8 9.4 L10.4 10 Z" fill="#FF0000" />
        </svg>
      );
    case 'SE':
      return (
        <svg viewBox="0 0 24 24" className="w-full h-full">
          <rect width="24" height="24" fill="#006AA7" />
          <rect x="7.5" y="0" width="3.8" height="24" fill="#FECC00" />
          <rect x="0" y="10.1" width="24" height="3.8" fill="#FECC00" />
        </svg>
      );
    case 'PL':
      return (
        <svg viewBox="0 0 24 24" className="w-full h-full">
          <rect x="0" y="0" width="24" height="12" fill="#FFFFFF" />
          <rect x="0" y="12" width="24" height="12" fill="#DC143C" />
        </svg>
      );
    case 'AU':
      return (
        <svg viewBox="0 0 24 24" className="w-full h-full">
          <rect width="24" height="24" fill="#00008B" />
          <rect width="11" height="10" fill="#FFFFFF" />
          <rect x="4" y="0" width="3" height="10" fill="#FF0000" />
          <rect x="0" y="3.5" width="11" height="3" fill="#FF0000" />
          <circle cx="17.5" cy="7.5" r="1.3" fill="#FFFFFF" />
          <circle cx="16.5" cy="16.5" r="1.8" fill="#FFFFFF" />
        </svg>
      );
    case 'CN':
      return (
        <svg viewBox="0 0 24 24" className="w-full h-full">
          <rect width="24" height="24" fill="#DE2910" />
          <circle cx="6.5" cy="7.5" r="2.6" fill="#FFDE00" />
          <circle cx="11.2" cy="5.2" r="0.8" fill="#FFDE00" />
          <circle cx="12.5" cy="7.5" r="0.8" fill="#FFDE00" />
          <circle cx="11.2" cy="9.8" r="0.8" fill="#FFDE00" />
        </svg>
      );
    default:
      return (
        <svg viewBox="0 0 24 24" className="w-full h-full">
          <rect width="24" height="24" fill="#E27396" />
          <text
            x="12"
            y="15.5"
            textAnchor="middle"
            fontSize="9"
            fontWeight="700"
            fill="#FFFFFF"
          >
            {code.slice(0, 2)}
          </text>
        </svg>
      );
  }
};

export const CountryFlag: React.FC<{
  country?: string | null;
  size?: 'xs' | 'sm' | 'md' | 'lg';
  className?: string;
}> = ({ country, size = 'sm', className = '' }) => {
  const meta = getCountryMeta(country);
  const dim =
    size === 'xs'
      ? 'w-4 h-4'
      : size === 'md'
      ? 'w-7 h-7'
      : size === 'lg'
      ? 'w-8 h-8'
      : 'w-6 h-6';

  return (
    <span
      title={`${meta.nameFa} · ${meta.nameEn}`}
      aria-label={`${meta.nameEn} flag`}
      className={`inline-flex items-center justify-center rounded-full overflow-hidden shrink-0 ${dim} ${className}`}
    >
      <FlagGraphic code={meta.code} />
    </span>
  );
};
