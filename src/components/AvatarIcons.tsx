import React from 'react';

export interface AvatarOption {
  id: string;
}

export const AVATAR_OPTIONS: AvatarOption[] = [
  { id: 'avatar_1' },
  { id: 'avatar_2' },
  { id: 'avatar_3' },
  { id: 'avatar_4' },
  { id: 'avatar_5' },
  { id: 'avatar_6' },
  { id: 'avatar_7' },
  { id: 'avatar_8' },
  { id: 'avatar_9' },
  { id: 'avatar_10' },
];

export const getAvatarById = (avatarId?: string | null): AvatarOption => {
  const found = AVATAR_OPTIONS.find((a) => a.id === avatarId);
  return found || AVATAR_OPTIONS[0];
};

/**
 * High-definition vector portrait illustrations for all 10 avatars
 */
export const AvatarGraphic: React.FC<{ id: string; className?: string }> = ({ id, className = '' }) => {
  switch (id) {
    case 'avatar_1': // Alexander - Sharp suit & side part
      return (
        <svg viewBox="0 0 100 100" fill="none" xmlns="http://www.w3.org/2000/svg" className={className}>
          <circle cx="50" cy="50" r="48" fill="#182232" stroke="#2563EB" strokeWidth="2" />
          {/* Collar & Suit */}
          <path d="M22 96C25 80 34 74 50 74C66 74 75 80 78 96" fill="#1E293B" />
          <path d="M43 74L50 86L57 74L50 96Z" fill="#3B82F6" />
          <path d="M42 74L50 84L46 96H32C30 88 35 78 42 74Z" fill="#0F172A" />
          <path d="M58 74L50 84L54 96H68C70 88 65 78 58 74Z" fill="#0F172A" />
          {/* Neck */}
          <rect x="44" y="60" width="12" height="16" rx="3" fill="#E2B18E" />
          {/* Head */}
          <rect x="36" y="32" width="28" height="34" rx="14" fill="#F7CAAA" />
          {/* Eyes & Brows */}
          <rect x="42" y="44" width="4" height="2.5" rx="1" fill="#0F172A" />
          <rect x="54" y="44" width="4" height="2.5" rx="1" fill="#0F172A" />
          <path d="M41 41C43 39 46 40 47 41" stroke="#472A1A" strokeWidth="1.5" strokeLinecap="round" />
          <path d="M53 41C54 40 57 39 59 41" stroke="#472A1A" strokeWidth="1.5" strokeLinecap="round" />
          {/* Nose & Smile */}
          <path d="M50 47V52L52 52" stroke="#D79E78" strokeWidth="1.5" strokeLinecap="round" />
          <path d="M46 57C48 59 52 59 54 57" stroke="#9A5B32" strokeWidth="1.5" strokeLinecap="round" />
          {/* Hair: Slicked Side Part */}
          <path d="M34 38C34 26 42 22 56 22C64 22 67 26 67 36C63 32 58 31 52 31C44 31 38 33 34 38Z" fill="#2E1B10" />
          <path d="M34 38V46L37 42V35C35 36 34 37 34 38Z" fill="#2E1B10" />
          <path d="M66 38V44L63 41V35C65 36 66 37 66 38Z" fill="#2E1B10" />
        </svg>
      );

    case 'avatar_2': // Elena - Quant with round wireframe glasses & sleek bun
      return (
        <svg viewBox="0 0 100 100" fill="none" xmlns="http://www.w3.org/2000/svg" className={className}>
          <circle cx="50" cy="50" r="48" fill="#241B35" stroke="#8B5CF6" strokeWidth="2" />
          {/* Bun */}
          <circle cx="50" cy="22" r="10" fill="#261C14" />
          {/* Shoulders & Turtleneck */}
          <path d="M22 96C24 80 34 75 50 75C66 75 76 80 78 96" fill="#4C1D95" />
          <rect x="42" y="66" width="16" height="12" rx="4" fill="#6D28D9" />
          {/* Neck */}
          <rect x="44" y="58" width="12" height="12" fill="#ECC3A8" />
          {/* Head */}
          <rect x="36" y="32" width="28" height="32" rx="14" fill="#FCD9C2" />
          {/* Hair framing */}
          <path d="M35 38C35 27 41 26 50 26C59 26 65 27 65 38C61 33 55 31 50 31C45 31 39 33 35 38Z" fill="#261C14" />
          <path d="M35 36C35 44 37 48 37 52C35 50 34 44 34 39C34 38 34.5 37 35 36Z" fill="#261C14" />
          <path d="M65 36C65 44 63 48 63 52C65 50 66 44 66 39C66 38 65.5 37 65 36Z" fill="#261C14" />
          {/* Round Glasses */}
          <circle cx="43" cy="46" r="5.5" stroke="#C4B5FD" strokeWidth="1.5" />
          <circle cx="57" cy="46" r="5.5" stroke="#C4B5FD" strokeWidth="1.5" />
          <line x1="48.5" y1="46" x2="51.5" y2="46" stroke="#C4B5FD" strokeWidth="1.5" />
          {/* Eyes inside glasses */}
          <circle cx="43" cy="46" r="1.5" fill="#4C1D95" />
          <circle cx="57" cy="46" r="1.5" fill="#4C1D95" />
          {/* Smile */}
          <path d="M47 56C49 57.5 51 57.5 53 56" stroke="#B87040" strokeWidth="1.5" strokeLinecap="round" />
        </svg>
      );

    case 'avatar_3': // Marcus - Clean fade with trimmed beard
      return (
        <svg viewBox="0 0 100 100" fill="none" xmlns="http://www.w3.org/2000/svg" className={className}>
          <circle cx="50" cy="50" r="48" fill="#14261F" stroke="#10B981" strokeWidth="2" />
          {/* Shoulders */}
          <path d="M22 96C25 80 34 74 50 74C66 74 75 80 78 96" fill="#064E3B" />
          <path d="M44 74L50 84L56 74Z" fill="#10B981" />
          {/* Neck */}
          <rect x="44" y="60" width="12" height="16" fill="#8C5835" />
          {/* Head */}
          <rect x="36" y="32" width="28" height="34" rx="14" fill="#A86E45" />
          {/* Beard */}
          <path d="M37 50C37 64 43 68 50 68C57 68 63 64 63 50C63 58 57 63 50 63C43 63 37 58 37 50Z" fill="#1E140E" />
          {/* Hair: Clean High Fade */}
          <path d="M35 34C35 24 43 23 50 23C57 23 65 24 65 34C62 30 57 28 50 28C43 28 38 30 35 34Z" fill="#1E140E" />
          {/* Eyes & Brows */}
          <rect x="42" y="44" width="4" height="2" rx="1" fill="#1E140E" />
          <rect x="54" y="44" width="4" height="2" rx="1" fill="#1E140E" />
          <path d="M41 41C43 40 46 40 47 41" stroke="#1E140E" strokeWidth="1.5" strokeLinecap="round" />
          <path d="M53 41C54 40 57 40 59 41" stroke="#1E140E" strokeWidth="1.5" strokeLinecap="round" />
          <path d="M46 58C48 59 52 59 54 58" stroke="#FDE68A" strokeWidth="1.5" strokeLinecap="round" />
        </svg>
      );

    case 'avatar_4': // Sophia - Sovereign VIP with pearl & styled bob
      return (
        <svg viewBox="0 0 100 100" fill="none" xmlns="http://www.w3.org/2000/svg" className={className}>
          <circle cx="50" cy="50" r="48" fill="#291E13" stroke="#F59E0B" strokeWidth="2" />
          {/* Shoulders & Silk Blazer */}
          <path d="M22 96C25 80 34 74 50 74C66 74 75 80 78 96" fill="#78350F" />
          <path d="M44 74L50 86L56 74Z" fill="#FBBF24" />
          {/* Neck */}
          <rect x="44" y="58" width="12" height="16" fill="#F5CBA7" />
          <circle cx="50" cy="68" r="2.5" fill="#FEF3C7" />
          {/* Head */}
          <rect x="36" y="32" width="28" height="32" rx="14" fill="#FDE2CE" />
          {/* Chic Bob Hair */}
          <path d="M34 36C34 25 41 24 50 24C59 24 66 25 66 36V54C66 56 63 56 62 52L62 38C58 32 52 30 48 30C42 30 38 34 38 40V52C37 56 34 56 34 54V36Z" fill="#3E2723" />
          {/* Eyes & Lashes */}
          <path d="M42 45C43 43 46 43 47 45" stroke="#3E2723" strokeWidth="2" strokeLinecap="round" />
          <path d="M53 45C54 43 57 43 58 45" stroke="#3E2723" strokeWidth="2" strokeLinecap="round" />
          {/* Lips */}
          <path d="M46 56C48 58 52 58 54 56" stroke="#BE123C" strokeWidth="2" strokeLinecap="round" />
          {/* Pearl Earring */}
          <circle cx="34" cy="48" r="2" fill="#FFFBEB" />
          <circle cx="66" cy="48" r="2" fill="#FFFBEB" />
        </svg>
      );

    case 'avatar_5': // David - Tech / Headset trader
      return (
        <svg viewBox="0 0 100 100" fill="none" xmlns="http://www.w3.org/2000/svg" className={className}>
          <circle cx="50" cy="50" r="48" fill="#2E182A" stroke="#EC4899" strokeWidth="2" />
          {/* Shoulders */}
          <path d="M22 96C25 80 34 74 50 74C66 74 75 80 78 96" fill="#831843" />
          <path d="M42 74H58V96H42Z" fill="#18181B" />
          {/* Neck */}
          <rect x="44" y="60" width="12" height="15" fill="#E8BFA2" />
          {/* Head */}
          <rect x="36" y="32" width="28" height="34" rx="14" fill="#F8CEB1" />
          {/* Hair: Textured Crop */}
          <path d="M33 34C34 23 42 22 50 22C58 22 66 23 67 34C63 30 56 28 50 29C44 29 38 31 33 34Z" fill="#172554" />
          {/* Minimalist Headset / Earbud */}
          <circle cx="33" cy="46" r="3.5" fill="#06B6D4" />
          <path d="M33 46C33 33 40 25 50 25C60 25 67 33 67 46" stroke="#06B6D4" strokeWidth="1.5" fill="none" />
          <circle cx="67" cy="46" r="3.5" fill="#06B6D4" />
          {/* Eyes */}
          <rect x="42" y="44" width="4" height="2.5" rx="1" fill="#0F172A" />
          <rect x="54" y="44" width="4" height="2.5" rx="1" fill="#0F172A" />
          <path d="M46 57C48 58.5 52 58.5 54 57" stroke="#9A3412" strokeWidth="1.5" strokeLinecap="round" />
        </svg>
      );

    case 'avatar_6': // Amara - Portfolio Head with gold glasses & braided crown
      return (
        <svg viewBox="0 0 100 100" fill="none" xmlns="http://www.w3.org/2000/svg" className={className}>
          <circle cx="50" cy="50" r="48" fill="#2E1C12" stroke="#F97316" strokeWidth="2" />
          {/* Shoulders */}
          <path d="M22 96C25 80 34 74 50 74C66 74 75 80 78 96" fill="#7C2D12" />
          <path d="M45 74L50 86L55 74Z" fill="#FDBA74" />
          {/* Neck */}
          <rect x="44" y="58" width="12" height="16" fill="#6B3F23" />
          {/* Head */}
          <rect x="36" y="32" width="28" height="34" rx="14" fill="#8D532D" />
          {/* Braided Crown Hair */}
          <circle cx="50" cy="24" r="9" fill="#1C140E" />
          <path d="M34 34C34 23 42 22 50 22C58 22 66 23 66 34C62 29 57 28 50 28C43 28 38 29 34 34Z" fill="#1C140E" />
          {/* Gold Hex Glasses */}
          <rect x="39" y="42" width="8" height="8" rx="2" stroke="#FDE047" strokeWidth="1.5" />
          <rect x="53" y="42" width="8" height="8" rx="2" stroke="#FDE047" strokeWidth="1.5" />
          <line x1="47" y1="46" x2="53" y2="46" stroke="#FDE047" strokeWidth="1.5" />
          <circle cx="43" cy="46" r="1.5" fill="#FEF08A" />
          <circle cx="57" cy="46" r="1.5" fill="#FEF08A" />
          {/* Smile */}
          <path d="M46 58C48 60 52 60 54 58" stroke="#FDBA74" strokeWidth="2" strokeLinecap="round" />
        </svg>
      );

    case 'avatar_7': // Viktor - Arbitrage Alpha with slicked platinum hair
      return (
        <svg viewBox="0 0 100 100" fill="none" xmlns="http://www.w3.org/2000/svg" className={className}>
          <circle cx="50" cy="50" r="48" fill="#112726" stroke="#14B8A6" strokeWidth="2" />
          {/* Turtleneck */}
          <path d="M22 96C25 80 34 74 50 74C66 74 75 80 78 96" fill="#042F2E" />
          <rect x="42" y="64" width="16" height="14" rx="4" fill="#134E4A" />
          {/* Neck */}
          <rect x="44" y="58" width="12" height="12" fill="#E2C1A8" />
          {/* Head */}
          <rect x="36" y="32" width="28" height="34" rx="14" fill="#F5D2B8" />
          {/* Platinum Slicked Hair */}
          <path d="M34 36C34 23 42 20 52 20C62 20 66 23 66 34C62 28 57 26 51 26C45 26 39 28 34 36Z" fill="#CBD5E1" />
          <path d="M34 36V45L37 42V34Z" fill="#94A3B8" />
          <path d="M66 36V45L63 42V34Z" fill="#94A3B8" />
          {/* Eyes */}
          <rect x="42" y="44" width="4" height="2" rx="1" fill="#0F172A" />
          <rect x="54" y="44" width="4" height="2" rx="1" fill="#0F172A" />
          {/* Serious Firm Expression */}
          <line x1="46" y1="58" x2="54" y2="58" stroke="#9A3412" strokeWidth="1.5" strokeLinecap="round" />
        </svg>
      );

    case 'avatar_8': // Chloe - Venture Partner with rose wavy hair & glasses
      return (
        <svg viewBox="0 0 100 100" fill="none" xmlns="http://www.w3.org/2000/svg" className={className}>
          <circle cx="50" cy="50" r="48" fill="#2D1530" stroke="#D946EF" strokeWidth="2" />
          {/* Shoulders */}
          <path d="M22 96C25 80 34 74 50 74C66 74 75 80 78 96" fill="#701A75" />
          <path d="M43 74L50 86L57 74Z" fill="#F0ABFC" />
          {/* Neck */}
          <rect x="44" y="58" width="12" height="16" fill="#F2C7B0" />
          {/* Head */}
          <rect x="36" y="32" width="28" height="32" rx="14" fill="#FCE0CF" />
          {/* Wavy Auburn Hair */}
          <path d="M33 38C33 24 41 22 50 22C59 22 67 24 67 38V56C67 59 63 58 62 54L62 38C58 32 52 30 48 30C42 30 38 34 38 40V54C37 58 33 59 33 56V38Z" fill="#78350F" />
          {/* Rose Gold Cat-Eye Glasses */}
          <path d="M39 44C41 42 46 43 47 47C45 47 41 46 39 44Z" stroke="#F472B6" strokeWidth="1.5" />
          <path d="M61 44C59 42 54 43 53 47C55 47 59 46 61 44Z" stroke="#F472B6" strokeWidth="1.5" />
          <line x1="47" y1="45" x2="53" y2="45" stroke="#F472B6" strokeWidth="1.5" />
          {/* Smile */}
          <path d="M46 56C48 58 52 58 54 56" stroke="#BE185D" strokeWidth="2" strokeLinecap="round" />
        </svg>
      );

    case 'avatar_9': // Sterling - Distinguished Senior Banker with silver temples & tie
      return (
        <svg viewBox="0 0 100 100" fill="none" xmlns="http://www.w3.org/2000/svg" className={className}>
          <circle cx="50" cy="50" r="48" fill="#1C1E24" stroke="#94A3B8" strokeWidth="2" />
          {/* Pinstripe Suit */}
          <path d="M22 96C25 80 34 74 50 74C66 74 75 80 78 96" fill="#334155" />
          <path d="M44 74L50 88L56 74L50 96Z" fill="#E2E8F0" />
          <path d="M42 74L50 84L45 96H32C30 88 35 78 42 74Z" fill="#1E293B" />
          <path d="M58 74L50 84L55 96H68C70 88 65 78 58 74Z" fill="#1E293B" />
          {/* Neck */}
          <rect x="44" y="60" width="12" height="16" fill="#ECC3A8" />
          {/* Head */}
          <rect x="36" y="32" width="28" height="34" rx="14" fill="#F8CEB1" />
          {/* Silver Side Hair */}
          <path d="M34 36C34 23 43 21 50 21C57 21 66 23 66 36C62 30 57 28 50 28C43 28 38 30 34 36Z" fill="#94A3B8" />
          <path d="M34 36V46L37 42V34Z" fill="#E2E8F0" />
          <path d="M66 36V46L63 42V34Z" fill="#E2E8F0" />
          {/* Eyes & Distinguished Brow */}
          <rect x="42" y="44" width="4" height="2" rx="1" fill="#334155" />
          <rect x="54" y="44" width="4" height="2" rx="1" fill="#334155" />
          <path d="M40 40C43 38 46 39 47 40" stroke="#475569" strokeWidth="1.5" strokeLinecap="round" />
          <path d="M53 40C54 39 57 38 60 40" stroke="#475569" strokeWidth="1.5" strokeLinecap="round" />
          {/* Trimmed Gray Mustache */}
          <path d="M44 54C47 52 53 52 56 54C54 55 46 55 44 54Z" fill="#CBD5E1" />
        </svg>
      );

    case 'avatar_10': // Kai - Algorithmic Nomad with modern beanie & headphones
      return (
        <svg viewBox="0 0 100 100" fill="none" xmlns="http://www.w3.org/2000/svg" className={className}>
          <circle cx="50" cy="50" r="48" fill="#1E1E38" stroke="#6366F1" strokeWidth="2" />
          {/* Hoodie */}
          <path d="M22 96C25 80 34 74 50 74C66 74 75 80 78 96" fill="#312E81" />
          <path d="M42 74C42 84 45 88 50 88C55 88 58 84 58 74" fill="#4338CA" />
          {/* Neck */}
          <rect x="44" y="60" width="12" height="15" fill="#E8BFA2" />
          {/* Head */}
          <rect x="36" y="32" width="28" height="34" rx="14" fill="#FCD9C2" />
          {/* Beanie Hat */}
          <path d="M33 34C33 21 41 18 50 18C59 18 67 21 67 34H33Z" fill="#18181B" />
          <rect x="32" y="31" width="36" height="5" rx="2" fill="#27272A" />
          {/* Audio Headphones */}
          <rect x="30" y="42" width="5" height="10" rx="2.5" fill="#818CF8" />
          <rect x="65" y="42" width="5" height="10" rx="2.5" fill="#818CF8" />
          <path d="M32 44C32 28 38 22 50 22C62 22 68 28 68 44" stroke="#818CF8" strokeWidth="2" fill="none" />
          {/* Eyes & Confident Smirk */}
          <rect x="42" y="44" width="4" height="2" rx="1" fill="#18181B" />
          <rect x="54" y="44" width="4" height="2" rx="1" fill="#18181B" />
          <path d="M46 56C49 57.5 54 56 55 54" stroke="#9A3412" strokeWidth="1.5" strokeLinecap="round" />
        </svg>
      );

    default:
      return <AvatarGraphic id="avatar_1" className={className} />;
  }
};

interface UserAvatarProps {
  avatarId?: string | null;
  size?: 'sm' | 'md' | 'lg' | 'xl';
  className?: string;
}

export const UserAvatar: React.FC<UserAvatarProps> = ({
  avatarId,
  size = 'md',
  className = '',
}) => {
  const avatar = getAvatarById(avatarId);

  const sizeClasses = {
    sm: 'w-8 h-8 rounded-full',
    md: 'w-10 h-10 rounded-full',
    lg: 'w-14 h-14 rounded-full',
    xl: 'w-16 h-16 rounded-full',
  }[size];

  return (
    <div
      className={`relative inline-flex items-center justify-center shrink-0 overflow-hidden shadow-md transition-transform ${sizeClasses} ${className}`}
    >
      <AvatarGraphic id={avatar.id} className="w-full h-full object-cover" />
    </div>
  );
};
