export interface IllustrationMeta {
  key: string;
  label: string;
  keywords: string[];
}

export const CALENDAR_ILLUSTRATIONS: IllustrationMeta[] = [
  { key: 'dance', label: 'Dance (नृत्य)', keywords: ['dance', 'नृत्य', 'cultural', 'नाच'] },
  { key: 'singing', label: 'Singing (गायन)', keywords: ['sing', 'गायन', 'music', 'गीत', 'song'] },
  { key: 'sports', label: 'Football / Sports (खेलकुद)', keywords: ['football', 'volleyball', 'sport', 'खेलकुद', 'race', 'athletic', 'match'] },
  { key: 'quiz', label: 'Quiz (हाजिरीजवाफ)', keywords: ['quiz', 'हाजिरीजवाफ', 'competition', 'debate', 'trophy'] },
  { key: 'kabita', label: 'Kabita Bachan (कविता वाचन)', keywords: ['kabita', 'poem', 'कविता', 'speech', 'वक्तृत्व'] },
  { key: 'sarsafai', label: 'Sarsafai / Fulbari (सरसफाइ)', keywords: ['sarsafai', 'fulbari', 'clean', 'सरसफाइ', 'फूलबारी', 'garden', 'plant'] },
  { key: 'picnic', label: 'Picnic / Tour (पिकनिक/भ्रमण)', keywords: ['picnic', 'tour', 'पिकनिक', 'भ्रमण', 'excursion', 'trip'] },
  { key: 'dashain', label: 'Dashain (दशैं)', keywords: ['dashain', 'दशैं', 'tika', 'vijaya', 'दशहरा'] },
  { key: 'tihar', label: 'Tihar (तिहार)', keywords: ['tihar', 'तिहार', 'diwali', 'deepawali', 'भाइटीका', 'deusi'] },
  { key: 'chhath', label: 'Chhath (छठ)', keywords: ['chhath', 'छठ', 'arghya'] },
  { key: 'result', label: 'Result Day (नतिजा प्रकाशन)', keywords: ['result', 'नतिजा', 'exam', 'परीक्षा', 'marksheet', 'certificate'] },
  { key: 'meeting', label: 'Staff / SMC / PTA Meeting', keywords: ['meeting', 'बैठक', 'smc', 'pta', 'staff', 'assembly'] },
];

export function matchIllustrationByKeyword(title: string): string {
  const lower = title.toLowerCase();
  for (const item of CALENDAR_ILLUSTRATIONS) {
    if (item.keywords.some((kw) => lower.includes(kw.toLowerCase()))) {
      return item.key;
    }
  }
  return '';
}

export function HumanActionIllustration({
  illustrationKey,
  className = 'w-11 h-11',
}: {
  illustrationKey?: string;
  className?: string;
}) {
  switch (illustrationKey) {
    case 'dance':
      return (
        <svg viewBox="0 0 64 64" className={className} aria-label="Dancing student">
          <circle cx="32" cy="12" r="6" fill="#0f2744" />
          <path d="M18 22 C24 18, 28 24, 32 23 C36 22, 42 14, 48 16" stroke="#9f1239" strokeWidth="4" strokeLinecap="round" fill="none" />
          <path d="M32 22 L24 42 L40 42 Z" fill="#9f1239" />
          <path d="M27 42 L20 55 M37 42 L46 53" stroke="#0f2744" strokeWidth="3.5" strokeLinecap="round" />
          <path d="M14 28 Q16 20 22 24" stroke="#f59e0b" strokeWidth="2" fill="none" />
          <circle cx="49" cy="12" r="2" fill="#f59e0b" />
        </svg>
      );
    case 'singing':
      return (
        <svg viewBox="0 0 64 64" className={className} aria-label="Singing with microphone">
          <circle cx="28" cy="15" r="6.5" fill="#0f2744" />
          <path d="M28 23 L28 43 M20 55 L28 43 L35 55" stroke="#0f2744" strokeWidth="4" strokeLinecap="round" />
          <path d="M28 27 L41 24" stroke="#9f1239" strokeWidth="3.5" strokeLinecap="round" />
          <rect x="40" y="18" width="5" height="9" rx="2.5" fill="#334155" transform="rotate(-18 42 22)" />
          <path d="M48 14 Q52 17 48 21 M53 11 Q59 17 53 24" stroke="#d97706" strokeWidth="2" fill="none" strokeLinecap="round" />
          <path d="M28 27 L19 35" stroke="#0f2744" strokeWidth="3.5" strokeLinecap="round" />
        </svg>
      );
    case 'sports':
      return (
        <svg viewBox="0 0 64 64" className={className} aria-label="Athlete kicking football">
          <circle cx="24" cy="13" r="6" fill="#0f2744" />
          <path d="M24 20 L27 36 M27 36 L17 49 M27 36 L38 44" stroke="#0f2744" strokeWidth="4" strokeLinecap="round" />
          <path d="M24 24 L13 30 M24 24 L36 22" stroke="#9f1239" strokeWidth="3.5" strokeLinecap="round" />
          <circle cx="48" cy="48" r="7" fill="#ffffff" stroke="#0f2744" strokeWidth="2.5" />
          <path d="M48 41 L51 46 L45 48 Z" fill="#0f2744" />
          <path d="M36 48 H40" stroke="#f59e0b" strokeWidth="2" strokeLinecap="round" />
        </svg>
      );
    case 'quiz':
      return (
        <svg viewBox="0 0 64 64" className={className} aria-label="Quiz trophy and student">
          <circle cx="22" cy="18" r="6" fill="#0f2744" />
          <path d="M22 25 L22 44 M15 55 L22 44 L29 55 M22 30 L34 25" stroke="#0f2744" strokeWidth="4" strokeLinecap="round" />
          <path d="M39 16 H53 L50 28 C49 32 43 32 42 28 Z" fill="#f59e0b" stroke="#b45309" strokeWidth="1.5" />
          <path d="M46 31 V38 M40 38 H52" stroke="#b45309" strokeWidth="3" strokeLinecap="round" />
          <text x="11" y="13" fontSize="10" fontWeight="bold" fill="#9f1239">?</text>
        </svg>
      );
    case 'kabita':
      return (
        <svg viewBox="0 0 64 64" className={className} aria-label="Student reciting poem at podium">
          <circle cx="28" cy="14" r="6" fill="#0f2744" />
          <path d="M28 21 L28 36 M28 26 L40 28" stroke="#0f2744" strokeWidth="4" strokeLinecap="round" />
          <rect x="33" y="25" width="13" height="9" rx="1" fill="#fef3c7" stroke="#b45309" strokeWidth="1.5" />
          <path d="M18 35 H46 L42 56 H22 Z" fill="#9f1239" />
          <line x1="25" y1="43" x2="39" y2="43" stroke="#fecdd3" strokeWidth="2" />
        </svg>
      );
    case 'sarsafai':
      return (
        <svg viewBox="0 0 64 64" className={className} aria-label="Students cleaning and watering flowers">
          <circle cx="22" cy="16" r="5.5" fill="#0f2744" />
          <path d="M22 23 L24 41 M17 54 L24 41 L30 54 M22 28 L35 36" stroke="#0f2744" strokeWidth="3.5" strokeLinecap="round" />
          <line x1="16" y1="26" x2="40" y2="52" stroke="#92400e" strokeWidth="2.5" />
          <path d="M38 48 L47 54 L36 56 Z" fill="#d97706" />
          <path d="M51 54 V40" stroke="#15803d" strokeWidth="3" strokeLinecap="round" />
          <circle cx="51" cy="36" r="5" fill="#f43f5e" />
          <circle cx="51" cy="36" r="2" fill="#facc15" />
        </svg>
      );
    case 'picnic':
      return (
        <svg viewBox="0 0 64 64" className={className} aria-label="Outdoor picnic and tour">
          <path d="M8 50 L28 24 L48 50 Z" fill="#16a34a" opacity="0.25" />
          <path d="M12 48 L26 24 L40 48 Z" fill="#0f2744" />
          <path d="M26 24 L26 48 L32 48 Z" fill="#9f1239" />
          <circle cx="48" cy="16" r="6" fill="#f59e0b" />
          <circle cx="48" cy="36" r="4.5" fill="#0f2744" />
          <path d="M48 41 V52 M43 55 L48 50 L53 55" stroke="#0f2744" strokeWidth="2.8" strokeLinecap="round" />
          <line x1="6" y1="52" x2="58" y2="52" stroke="#15803d" strokeWidth="3" strokeLinecap="round" />
        </svg>
      );
    case 'dashain':
      return (
        <svg viewBox="0 0 64 64" className={className} aria-label="Dashain Tika and Jamara">
          <circle cx="20" cy="20" r="6.5" fill="#0f2744" />
          <path d="M14 48 C14 34, 26 34, 26 48" fill="#9f1239" />
          <circle cx="44" cy="26" r="5.5" fill="#1e3a8a" />
          <path d="M38 50 C38 38, 50 38, 50 50" fill="#15803d" />
          <path d="M25 26 L39 24" stroke="#b45309" strokeWidth="3" strokeLinecap="round" />
          <circle cx="42" cy="24" r="2.2" fill="#dc2626" />
          <path d="M38 14 L41 20 L44 12 L47 20" stroke="#eab308" strokeWidth="2" fill="none" />
        </svg>
      );
    case 'tihar':
      return (
        <svg viewBox="0 0 64 64" className={className} aria-label="Tihar garland and diyo lights">
          <circle cx="32" cy="18" r="6.5" fill="#0f2744" />
          <path d="M22 46 C22 31, 42 31, 42 46" fill="#9f1239" />
          <path d="M25 28 Q32 42 39 28" stroke="#f59e0b" strokeWidth="4" strokeDasharray="3 2" fill="none" />
          <path d="M10 50 Q17 56 24 50 Z" fill="#b45309" />
          <path d="M17 42 Q20 46 17 49 Q14 46 17 42 Z" fill="#facc15" />
          <path d="M40 50 Q47 56 54 50 Z" fill="#b45309" />
          <path d="M47 42 Q50 46 47 49 Q44 46 47 42 Z" fill="#facc15" />
        </svg>
      );
    case 'chhath':
      return (
        <svg viewBox="0 0 64 64" className={className} aria-label="Chhath Arghya to rising sun">
          <circle cx="38" cy="22" r="10" fill="#f59e0b" />
          <path d="M6 44 Q18 39 30 44 T58 44 V56 H6 Z" fill="#0284c7" opacity="0.7" />
          <circle cx="19" cy="26" r="5" fill="#0f2744" />
          <path d="M19 32 V48 M19 35 L31 32" stroke="#9f1239" strokeWidth="3.5" strokeLinecap="round" />
          <path d="M28 29 Q34 25 35 33" stroke="#d97706" strokeWidth="2.5" fill="none" />
        </svg>
      );
    case 'result':
      return (
        <svg viewBox="0 0 64 64" className={className} aria-label="Teacher handing report card">
          <circle cx="19" cy="18" r="6" fill="#0f2744" />
          <path d="M13 50 V31 C13 26, 25 26, 25 31 V50" fill="#0f2744" />
          <circle cx="45" cy="23" r="5.5" fill="#9f1239" />
          <path d="M40 50 V34 C40 30, 50 30, 50 34 V50" fill="#1e40af" />
          <rect x="27" y="29" width="12" height="15" rx="1.5" fill="#fef3c7" stroke="#b45309" strokeWidth="1.5" />
          <line x1="29" y1="34" x2="37" y2="34" stroke="#92400e" strokeWidth="1.5" />
          <line x1="29" y1="38" x2="35" y2="38" stroke="#92400e" strokeWidth="1.5" />
        </svg>
      );
    case 'meeting':
      return (
        <svg viewBox="0 0 64 64" className={className} aria-label="People seated around meeting table">
          <circle cx="17" cy="21" r="5" fill="#0f2744" />
          <circle cx="32" cy="17" r="5.5" fill="#9f1239" />
          <circle cx="47" cy="21" r="5" fill="#0f2744" />
          <rect x="10" y="34" width="44" height="12" rx="3" fill="#b45309" />
          <rect x="16" y="46" width="5" height="9" fill="#78350f" />
          <rect x="43" y="46" width="5" height="9" fill="#78350f" />
          <rect x="26" y="30" width="12" height="6" rx="1" fill="#f8fafc" stroke="#cbd5e1" />
        </svg>
      );
    default:
      return null;
  }
}
