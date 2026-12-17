import React from 'react';

export type BrandSectionId =
  | 'home'
  | 'learn'
  | 'code_studio'
  | 'challenges'
  | 'projects'
  | 'tutorials'
  | 'profile'
  | 'achievements'
  | 'notes'
  | 'chat';

/**
 * Primary Gamer's Coding Dual-Chamfer Monogram.
 * Unboxed architectural silhouette pairing an outer sculpted G, nested interlocking C,
 * and a bronze crossbar focal wedge. Theme-aware for light and dark surfaces.
 */
export const GCLogo: React.FC<{
  size?: number;
  inverted?: boolean;
  className?: string;
}> = ({ size = 36, inverted = false, className = '' }) => (
  <svg
    width={size}
    height={size}
    viewBox="0 0 64 64"
    fill="none"
    aria-hidden="true"
    className={`shrink-0 ${className}`}
  >
    {/* Outer Sculpted Chamfered G */}
    <path
      d="M 52 15 L 45 8 H 17 L 8 17 V 47 L 17 56 H 47 L 56 47 V 28.5 H 34 L 32 30.5 V 33.5 L 34 35.5 H 48 V 44 L 44.5 47.5 H 20 L 16.5 44 V 20 L 20 16.5 H 42.5 L 46.5 20.5 Z"
      className={inverted ? 'fill-[#F1F5F9]' : 'fill-[#0F172A] dark:fill-[#F1F5F9]'}
    />
    {/* Interlocking Inner Peacock-Teal C */}
    <path
      d="M 42.5 19.5 L 44.5 21.5 V 25 H 27.5 L 25 27.5 V 36.5 L 27.5 39 H 44.5 V 42.5 L 42.5 44.5 H 23 L 19.5 41 V 23 L 23 19.5 Z"
      className={inverted ? 'fill-[#14B8A6]' : 'fill-[#0F766E] dark:fill-[#14B8A6]'}
    />
    {/* Brushed Bronze Execution Wedge */}
    <path
      d="M 33.6 29.2 H 39.2 V 34.8 H 33.6 L 32 33.2 V 30.8 Z"
      className={inverted ? 'fill-[#F59E0B]' : 'fill-[#D97706] dark:fill-[#F59E0B]'}
    />
  </svg>
);

export const GCWordmark: React.FC<{
  subtitle?: string;
  compact?: boolean;
  inverted?: boolean;
}> = ({ subtitle = 'Visual Studio', compact = false, inverted = false }) => (
  <span className="inline-flex items-center gap-2.5 text-left">
    <GCLogo size={compact ? 30 : 36} inverted={inverted} />
    <span className="flex flex-col leading-none">
      <span
        className={`font-display text-[13.5px] font-extrabold uppercase tracking-[0.06em] sm:text-[15px] ${
          inverted ? 'text-[#F8FAFC]' : 'text-[var(--ink-primary)]'
        }`}
      >
        Gamer&rsquo;s{' '}
        <span className={inverted ? 'text-[#2DD4BF]' : 'text-[#0F766E] dark:text-[#2DD4BF]'}>
          Coding
        </span>
      </span>
      {!compact && (
        <span
          className={`mt-1 flex items-center gap-1.5 text-[9px] font-bold uppercase tracking-[0.2em] ${
            inverted ? 'text-[#94A3B8]' : 'text-[var(--ink-secondary)]'
          }`}
        >
          <span className="inline-block h-[1px] w-3 bg-[#D97706]" />
          {subtitle}
        </span>
      )}
    </span>
  </span>
);

export const MayuraEmblem: React.FC<{
  size?: number;
  className?: string;
}> = ({ size = 28, className = '' }) => (
  <svg
    width={size}
    height={size}
    viewBox="0 0 64 64"
    fill="none"
    aria-hidden="true"
    className={`shrink-0 ${className}`}
  >
    <polygon points="14,4 50,4 60,14 60,50 50,60 14,60 4,50 4,14" fill="#0F766E" />
    <path d="M 32 46 C 20 40 16 25 22 15 C 26 21 30 28 32 46 Z" fill="#14B8A6" opacity="0.55" />
    <path d="M 32 46 C 44 40 48 25 42 15 C 38 21 34 28 32 46 Z" fill="#14B8A6" opacity="0.55" />
    <line x1="32" y1="21" x2="26" y2="12" stroke="#FBBF24" strokeWidth="2" strokeLinecap="round" />
    <line x1="32" y1="21" x2="32" y2="10" stroke="#FBBF24" strokeWidth="2" strokeLinecap="round" />
    <line x1="32" y1="21" x2="38" y2="12" stroke="#FBBF24" strokeWidth="2" strokeLinecap="round" />
    <circle cx="26" cy="12" r="2" fill="#FBBF24" />
    <circle cx="32" cy="10" r="2.2" fill="#F8FAFC" />
    <circle cx="38" cy="12" r="2" fill="#FBBF24" />
    <path d="M 22 50 C 22 39 25.5 34 32 34 C 38.5 34 42 39 42 50 Z" fill="#1E3A8A" />
    <circle cx="32" cy="28" r="8.5" fill="#1D4ED8" stroke="#F8FAFC" strokeWidth="1.6" />
    <circle cx="29" cy="27.5" r="2.2" fill="#F8FAFC" />
    <circle cx="35" cy="27.5" r="2.2" fill="#F8FAFC" />
    <circle cx="29" cy="27.5" r="1.1" fill="#0F172A" />
    <circle cx="35" cy="27.5" r="1.1" fill="#0F172A" />
    <polygon points="30,30.5 34,30.5 32,34.5" fill="#F59E0B" />
  </svg>
);

const SECTION_BADGE_BG: Record<BrandSectionId, string> = {
  home: '#0F172A',
  learn: '#0F766E',
  code_studio: '#1E40AF',
  challenges: '#B45309',
  projects: '#0F172A',
  tutorials: '#0D9488',
  profile: '#1E293B',
  achievements: '#D97706',
  notes: '#334155',
  chat: '#0F766E',
};

export const SectionLogo: React.FC<{
  section: BrandSectionId;
  variant?: 'badge' | 'glyph';
  size?: number;
  className?: string;
}> = ({ section, variant = 'badge', size = 28, className = '' }) => {
  const isBadge = variant === 'badge';
  const strokeMain = isBadge ? '#F8FAFC' : 'currentColor';
  const accentGold = isBadge ? '#F59E0B' : 'currentColor';
  const accentSoft = isBadge ? '#5EEAD4' : 'currentColor';

  const renderPaths = () => {
    switch (section) {
      case 'home':
        return (
          <>
            <path d="M 7.5 15 L 16 8 L 24.5 15" stroke={strokeMain} strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" />
            <path d="M 10 13.5 V 23.5 H 22 V 13.5" stroke={strokeMain} strokeWidth="1.9" strokeLinecap="round" strokeLinejoin="round" />
            <rect x="14" y="17" width="4" height="6.5" rx="0.8" fill={accentGold} />
          </>
        );
      case 'learn':
        return (
          <>
            <path d="M 10 24 V 14 C 10 10.7 12.7 8 16 8 C 19.3 8 22 10.7 22 14 V 24" stroke={strokeMain} strokeWidth="2" strokeLinecap="round" />
            <path d="M 16 8 V 24" stroke={accentSoft} strokeWidth="1.5" strokeDasharray="2.5 2.5" />
            <circle cx="16" cy="14" r="2.5" fill={accentGold} />
            <path d="M 8 24 H 24" stroke={strokeMain} strokeWidth="2" strokeLinecap="round" />
          </>
        );
      case 'code_studio':
        return (
          <>
            <path d="M 11.5 11.5 L 7 16 L 11.5 20.5" stroke={strokeMain} strokeWidth="2.1" strokeLinecap="round" strokeLinejoin="round" />
            <path d="M 20.5 11.5 L 25 16 L 20.5 20.5" stroke={strokeMain} strokeWidth="2.1" strokeLinecap="round" strokeLinejoin="round" />
            <path d="M 17.6 10 L 14.4 22" stroke={isBadge ? '#93C5FD' : 'currentColor'} strokeWidth="2" strokeLinecap="round" />
            {isBadge && <circle cx="24" cy="8.5" r="2.1" fill={accentGold} />}
          </>
        );
      case 'challenges':
        return (
          <>
            <polygon points="16,6 26,16 16,26 6,16" stroke={strokeMain} strokeWidth="2" strokeLinejoin="round" />
            <path d="M 12.2 16.2 L 14.8 18.8 L 19.8 13.5" stroke={isBadge ? '#FEF3C7' : 'currentColor'} strokeWidth="2.1" strokeLinecap="round" strokeLinejoin="round" />
          </>
        );
      case 'projects':
        return (
          <>
            <rect x="7" y="8" width="8" height="7" rx="1.7" stroke={strokeMain} strokeWidth="1.8" />
            <rect x="17" y="8" width="8" height="7" rx="1.7" stroke={accentSoft} strokeWidth="1.8" />
            <rect x="12" y="18" width="8" height="6.5" rx="1.7" fill={accentGold} />
            <path d="M 11 15 V 17 H 21 V 15 M 16 17 V 18" stroke={isBadge ? '#94A3B8' : 'currentColor'} strokeWidth="1.5" strokeLinecap="round" />
          </>
        );
      case 'tutorials':
        return (
          <>
            <circle cx="16" cy="9.5" r="2.5" fill={accentGold} stroke={strokeMain} strokeWidth="1.4" />
            <circle cx="10.5" cy="21.5" r="2.3" fill={strokeMain} />
            <circle cx="21.5" cy="21.5" r="2.3" fill={strokeMain} />
            <path d="M 14.6 11.7 L 11.6 19.2 M 17.4 11.7 L 20.4 19.2" stroke={accentSoft} strokeWidth="1.8" strokeLinecap="round" />
          </>
        );
      case 'profile':
        return (
          <>
            <circle cx="16" cy="12" r="3.4" stroke={strokeMain} strokeWidth="1.9" />
            <path d="M 9.5 23.5 C 9.5 19.8 12.4 17.5 16 17.5 C 19.6 17.5 22.5 19.8 22.5 23.5" stroke={accentSoft} strokeWidth="2" strokeLinecap="round" />
            {isBadge && <circle cx="23.5" cy="9" r="2" fill={accentGold} />}
          </>
        );
      case 'achievements':
        return (
          <>
            <polygon points="16,6.5 23.5,11 23.5,19 16,23.5 8.5,19 8.5,11" stroke={strokeMain} strokeWidth="1.9" strokeLinejoin="round" />
            <polygon points="16,10.5 19.8,14.5 16,18.5 12.2,14.5" fill={isBadge ? '#FEF3C7' : 'currentColor'} />
            <path d="M 12.5 22 V 26.5 L 16 24.7 L 19.5 26.5 V 22" stroke={strokeMain} strokeWidth="1.6" strokeLinejoin="round" />
          </>
        );
      case 'notes':
        return (
          <>
            <rect x="8.5" y="7" width="15" height="18" rx="2.3" stroke={strokeMain} strokeWidth="1.9" />
            <path d="M 12 12.5 H 20 M 12 16.5 H 18 M 12 20.5 H 16" stroke={isBadge ? '#CBD5E1' : 'currentColor'} strokeWidth="1.7" strokeLinecap="round" />
            <path d="M 18 7 V 13 L 20 11.4 L 22 13 V 7" fill={accentGold} />
          </>
        );
      case 'chat':
        return (
          <>
            <path
              d="M 8 10.5 C 8 9.1 9.1 8 10.5 8 H 21.5 C 22.9 8 24 9.1 24 10.5 V 18.5 C 24 19.9 22.9 21 21.5 21 H 14 L 10 24.5 V 21 H 10.5 C 9.1 21 8 19.9 8 18.5 V 10.5 Z"
              stroke={strokeMain}
              strokeWidth="1.9"
              strokeLinejoin="round"
            />
            <circle cx="16" cy="14.5" r="2.8" fill={accentGold} />
          </>
        );
    }
  };

  return (
    <svg
      width={size}
      height={size}
      viewBox="0 0 32 32"
      fill="none"
      aria-hidden="true"
      className={`shrink-0 ${className}`}
    >
      {/* Matching 45-degree chamfered octagonal badge silhouette */}
      {isBadge && (
        <polygon
          points="7,2 25,2 30,7 30,25 25,30 7,30 2,25 2,7"
          fill={SECTION_BADGE_BG[section]}
        />
      )}
      {renderPaths()}
    </svg>
  );
};

export const BrandCustomIcon: React.FC<{
  kind: 'streak' | 'glossary' | 'bookmark' | 'voice' | 'check' | 'node';
  size?: number;
  className?: string;
}> = ({ kind, size = 16, className = '' }) => (
  <svg width={size} height={size} viewBox="0 0 24 24" fill="none" aria-hidden="true" className={`shrink-0 ${className}`}>
    {kind === 'streak' && (
      <path d="M 13 3 L 6 14 H 12 L 11 21 L 18 10 H 12 L 13 3 Z" stroke="currentColor" strokeWidth="1.9" strokeLinejoin="round" />
    )}
    {kind === 'glossary' && (
      <>
        <path d="M 4 6.5 C 4 5.4 4.9 4.5 6 4.5 H 12 V 19.5 H 6 C 4.9 19.5 4 18.6 4 17.5 V 6.5 Z" stroke="currentColor" strokeWidth="1.8" />
        <path d="M 20 6.5 C 20 5.4 19.1 4.5 18 4.5 H 12 V 19.5 H 18 C 19.1 19.5 20 18.6 20 17.5 V 6.5 Z" stroke="currentColor" strokeWidth="1.8" />
        <path d="M 7 9 H 9.5 M 14.5 9 H 17 M 14.5 13 H 17" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" />
      </>
    )}
    {kind === 'bookmark' && (
      <path d="M 6.5 4.5 H 17.5 V 20 L 12 16 L 6.5 20 V 4.5 Z" stroke="currentColor" strokeWidth="1.9" strokeLinejoin="round" />
    )}
    {kind === 'voice' && (
      <>
        <path d="M 5 9.5 H 9 L 14 5.5 V 18.5 L 9 14.5 H 5 V 9.5 Z" stroke="currentColor" strokeWidth="1.8" strokeLinejoin="round" />
        <path d="M 17 9 C 18.2 10.5 18.2 13.5 17 15 M 19.5 6.8 C 21.8 9.6 21.8 14.4 19.5 17.2" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" />
      </>
    )}
    {kind === 'check' && (
      <>
        <polygon points="7,3.5 17,3.5 20.5,7 20.5,17 17,20.5 7,20.5 3.5,17 3.5,7" stroke="currentColor" strokeWidth="1.8" />
        <path d="M 8.5 12.2 L 11 14.7 L 15.8 9.5" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" />
      </>
    )}
    {kind === 'node' && (
      <>
        <circle cx="12" cy="12" r="4" stroke="currentColor" strokeWidth="1.9" />
        <circle cx="12" cy="12" r="1.4" fill="currentColor" />
        <path d="M 12 3 V 8 M 12 16 V 21 M 3 12 H 8 M 16 12 H 21" stroke="currentColor" strokeWidth="1.7" strokeLinecap="round" />
      </>
    )}
  </svg>
);

export const BrandLoadingScreen: React.FC<{ label?: string }> = ({ label = "Loading Gamer's Coding..." }) => (
  <div className="flex min-h-[240px] flex-col items-center justify-center gap-4 text-center">
    <GCLogo size={52} />
    <span className="font-display text-xs font-bold uppercase tracking-[0.18em] text-[var(--ink-secondary)]">
      {label}
    </span>
  </div>
);
