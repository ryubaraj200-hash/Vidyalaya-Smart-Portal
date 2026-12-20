export interface IllustrationMeta {
  key: string;
  label: string;
  keywords: string[];
}

export const CALENDAR_ILLUSTRATIONS: IllustrationMeta[] = [
  { key: 'dashain', label: 'Dashain / Tika (दशैं/टीका)', keywords: ['dashain', 'dasain', 'dasai', 'dasi', 'दशैं', 'दसैं', 'tika', 'टीका', 'vijaya', 'दशहरा', 'jamara', 'जमरा', 'fulpati', 'फूलपाती', 'astami', 'nawami'] },
  { key: 'tihar', label: 'Tihar / Mala (तिहार/माला)', keywords: ['tihar', 'तिहार', 'diwali', 'deepawali', 'भाइटीका', 'bhaitika', 'deusi', 'देउसी', 'भैलो', 'mala', 'माला', 'laxmi', 'लक्ष्मी'] },
  { key: 'chhath', label: 'Chhath / Surya (छठ/सूर्य)', keywords: ['chhath', 'chat', 'chhat', 'छठ', 'arghya', 'अर्घ्य', 'surya', 'सूर्य'] },
  { key: 'sakela', label: 'Udhauli / Ubhauli (साकेला)', keywords: ['udhauli', 'ubhauli', 'sakela', 'sakel', 'उधौली', 'उभौली', 'साकेला', 'chandi', 'चण्डी', 'kirat', 'किरात'] },
  { key: 'rakhi', label: 'Janai Purnima / Rakhi (राखी)', keywords: ['janai', 'rakhi', 'raksha', 'जनै', 'राखी', 'रक्षाबन्धन', 'purnima', 'पूर्णिमा', 'kwati'] },
  { key: 'ganatantra', label: 'Ganatantra / Diwas (दिवस)', keywords: ['ganatantra', 'republic', 'loktantra', 'sambidhan', 'constitution', 'democracy', 'diwas', 'dias', 'गणतन्त्र', 'लोकतन्त्र', 'संविधान', 'प्रजातन्त्र', 'राष्ट्रिय', 'दिवस'] },
  { key: 'holi', label: 'Holi / Fagu (होली)', keywords: ['holi', 'fagu', 'phagu', 'होली', 'फागु', 'color', 'रङ'] },
  { key: 'saraswati', label: 'Shree Panchami / Saraswati (सरस्वती)', keywords: ['saraswati', 'panchami', 'panchmi', 'shree', 'basanta', 'सरस्वती', 'श्रीपञ्चमी', 'बसन्त', 'पञ्चमी'] },
  { key: 'christmas', label: 'Christmas (क्रिसमस)', keywords: ['christmas', 'christ', 'shristmas', 'xmas', 'क्रिसमस', 'tree'] },
  { key: 'lhosar', label: 'Lhosar (तमु/ग्याल्पो/सोनाम ल्होसार)', keywords: ['lhosar', 'losar', 'tamu', 'tmu', 'gyalpo', 'gyalbo', 'sonam', 'ल्होसार', 'तमु', 'ग्याल्पो', 'सोनाम'] },
  { key: 'maghi', label: 'Maghi / Tarul (माघी/तरुल)', keywords: ['maghi', 'magi', 'maghe', 'tarul', 'trul', 'माघी', 'माघे', 'तरुल', 'संक्रान्ति', 'sankranti', 'chaku'] },
  { key: 'jatra', label: 'Gai / Hile Jatra (जात्रा)', keywords: ['jatra', 'gaijatra', 'gai jatra', 'hilejatra', 'hile jatra', 'जात्रा', 'गाईजात्रा', 'हिलेजात्रा', 'गाई', 'हिले', 'indra'] },
  { key: 'barkhe', label: 'Barkhe / Rain Holiday (वर्षे बिदा)', keywords: ['barkhe', 'barse', 'monsoon', 'rain', 'rainy', 'वर्षे', 'वर्षा', 'पानी', 'बर्खे', 'बर्षा'] },
  { key: 'exam', label: 'Exam / Terminal (परीक्षा)', keywords: ['exam', 'pariksha', 'terminal', 'midterm', 'final', 'परीक्षा', 'त्रैमासिक', 'अर्धवार्षिक', 'वार्षिक परीक्षा', 'test'] },
  { key: 'result', label: 'Result Day (नतिजा प्रकाशन)', keywords: ['result', 'natija', 'नतिजा', 'रिजल्ट', 'marksheet', 'certificate', 'grade'] },
  { key: 'dance', label: 'Dance (नृत्य)', keywords: ['dance', 'nach', 'नृत्य', 'cultural', 'नाच'] },
  { key: 'singing', label: 'Singing (गायन/गीत)', keywords: ['sing', 'song', 'git', 'geet', 'gaji', 'गायन', 'music', 'गीत', 'संगीत'] },
  { key: 'quiz', label: 'Quiz (हाजिरीजवाफ/क्विज)', keywords: ['quiz', 'quize', 'हाजिरीजवाफ', 'क्विज', 'competition', 'debate', 'trophy'] },
  { key: 'picnic', label: 'Picnic / Tour (पिकनिक)', keywords: ['picnic', 'oicnic', 'tour', 'पिकनिक', 'भ्रमण', 'वनभोज', 'banbhoj', 'excursion', 'trip'] },
  { key: 'sarsafai', label: 'Sarsafai / Cleaning (सरसफाइ)', keywords: ['sarsafai', 'sarsaai', 'safai', 'clean', 'सरसफाइ', 'सफाइ', 'झाडु'] },
  { key: 'fulbari', label: 'Fulbari / Godmel (फूलबारी/गोडमेल)', keywords: ['fulbari', 'phulbari', 'godmel', 'godme', 'garden', 'plant', 'flower', 'फूलबारी', 'गोडमेल', 'बगैंचा', 'बिरुवा', 'रोपण'] },
  { key: 'sports', label: 'Sports / Khel (खेलकुद)', keywords: ['football', 'volleyball', 'sport', 'khel', 'khol', 'bol', 'खेल', 'खेलकुद', 'race', 'athletic', 'match', 'badminton', 'cricket'] },
  { key: 'kabita', label: 'Kabita / Speech (कविता वाचन)', keywords: ['kabita', 'poem', 'कविता', 'speech', 'वक्तृत्व', 'निबन्ध', 'essay'] },
  { key: 'meeting', label: 'Meeting (बैठक)', keywords: ['meeting', 'बैठक', 'smc', 'pta', 'staff', 'assembly', 'भेल'] },
  { key: 'holiday', label: 'Holiday / Sunday (बिदा/आइतबार)', keywords: ['sunday', 'आइतबार', 'saturday', 'शनिबार', 'holiday', 'bida', 'बिदा'] },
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
        <svg viewBox="0 0 64 64" className={className} aria-label="Dancing">
          <circle cx="32" cy="11" r="6" fill="#0f2744" />
          <path d="M16 22 C24 16, 28 24, 32 22 C36 20, 42 13, 49 16" stroke="#9f1239" strokeWidth="4" strokeLinecap="round" fill="none" />
          <path d="M32 21 L22 43 L42 43 Z" fill="#e11d48" />
          <path d="M26 43 L18 56 M38 43 L47 54" stroke="#0f2744" strokeWidth="3.5" strokeLinecap="round" />
          <path d="M12 29 Q15 21 21 24" stroke="#f59e0b" strokeWidth="2.5" fill="none" />
          <circle cx="50" cy="11" r="2.5" fill="#f59e0b" />
        </svg>
      );
    case 'singing':
      return (
        <svg viewBox="0 0 64 64" className={className} aria-label="Singing">
          <circle cx="26" cy="15" r="6.5" fill="#0f2744" />
          <path d="M26 23 L26 43 M18 55 L26 43 L34 55" stroke="#0f2744" strokeWidth="4" strokeLinecap="round" />
          <path d="M26 27 L40 24" stroke="#9f1239" strokeWidth="3.5" strokeLinecap="round" />
          <rect x="39" y="17" width="6" height="10" rx="3" fill="#334155" transform="rotate(-18 42 22)" />
          <path d="M49 13 Q54 17 49 22 M54 10 Q60 17 54 25" stroke="#d97706" strokeWidth="2.2" fill="none" strokeLinecap="round" />
          <circle cx="51" cy="36" r="3" fill="#9f1239" />
          <path d="M54 36 V26 L60 24" stroke="#9f1239" strokeWidth="2" fill="none" />
        </svg>
      );
    case 'sports':
      return (
        <svg viewBox="0 0 64 64" className={className} aria-label="Sports">
          <circle cx="23" cy="13" r="6" fill="#0f2744" />
          <path d="M23 20 L26 36 M26 36 L16 50 M26 36 L37 45" stroke="#0f2744" strokeWidth="4" strokeLinecap="round" />
          <path d="M23 24 L12 31 M23 24 L35 21" stroke="#059669" strokeWidth="3.5" strokeLinecap="round" />
          <circle cx="48" cy="48" r="8" fill="#ffffff" stroke="#0f2744" strokeWidth="2.5" />
          <path d="M48 41 L52 46 L45 49 Z" fill="#0f2744" />
        </svg>
      );
    case 'quiz':
      return (
        <svg viewBox="0 0 64 64" className={className} aria-label="Quiz">
          <circle cx="20" cy="18" r="6" fill="#0f2744" />
          <path d="M20 25 L20 44 M13 55 L20 44 L28 55 M20 30 L34 25" stroke="#0f2744" strokeWidth="4" strokeLinecap="round" />
          <path d="M38 16 H54 L51 29 C50 33 42 33 41 29 Z" fill="#f59e0b" stroke="#b45309" strokeWidth="1.5" />
          <path d="M46 32 V40 M39 40 H53" stroke="#b45309" strokeWidth="3" strokeLinecap="round" />
          <text x="7" y="14" fontSize="14" fontWeight="bold" fill="#9f1239">?</text>
        </svg>
      );
    case 'kabita':
      return (
        <svg viewBox="0 0 64 64" className={className} aria-label="Poem recital">
          <circle cx="28" cy="14" r="6" fill="#0f2744" />
          <path d="M28 21 L28 36 M28 26 L40 28" stroke="#0f2744" strokeWidth="4" strokeLinecap="round" />
          <rect x="33" y="25" width="13" height="9" rx="1" fill="#fef3c7" stroke="#b45309" strokeWidth="1.5" />
          <path d="M18 35 H46 L42 56 H22 Z" fill="#9f1239" />
          <line x1="25" y1="43" x2="39" y2="43" stroke="#fecdd3" strokeWidth="2" />
        </svg>
      );
    case 'sarsafai':
      return (
        <svg viewBox="0 0 64 64" className={className} aria-label="Cleaning">
          <circle cx="22" cy="15" r="6" fill="#0f2744" />
          <path d="M22 22 L24 41 M16 55 L24 41 L31 55 M22 27 L36 37" stroke="#0f2744" strokeWidth="4" strokeLinecap="round" />
          <line x1="15" y1="25" x2="43" y2="51" stroke="#92400e" strokeWidth="3" />
          <path d="M40 46 L52 54 L36 56 Z" fill="#d97706" />
          <path d="M46 18 L48 22 L52 24 L48 26 L46 30 L44 26 L40 24 L44 22 Z" fill="#0ea5e9" />
        </svg>
      );
    case 'fulbari':
      return (
        <svg viewBox="0 0 64 64" className={className} aria-label="Gardening and flowers">
          <circle cx="19" cy="18" r="5.5" fill="#0f2744" />
          <path d="M19 24 L21 43 M15 54 L21 43 L27 54 M19 29 L33 36" stroke="#0f2744" strokeWidth="3.5" strokeLinecap="round" />
          <path d="M45 54 V33" stroke="#15803d" strokeWidth="3.5" strokeLinecap="round" />
          <path d="M45 45 Q37 40 36 36 Q42 36 45 42 Z" fill="#16a34a" />
          <circle cx="45" cy="27" r="7" fill="#f43f5e" />
          <circle cx="45" cy="27" r="3" fill="#facc15" />
          <rect x="33" y="49" width="24" height="6" rx="2" fill="#92400e" />
        </svg>
      );
    case 'picnic':
      return (
        <svg viewBox="0 0 64 64" className={className} aria-label="Picnic">
          <rect x="14" y="34" width="6" height="18" fill="#78350f" />
          <circle cx="17" cy="25" r="11" fill="#16a34a" />
          <circle cx="50" cy="14" r="6" fill="#f59e0b" />
          <path d="M24 52 L34 40 H54 L58 52 Z" fill="#f43f5e" opacity="0.85" />
          <rect x="38" y="36" width="12" height="8" rx="1.5" fill="#b45309" />
          <path d="M40 36 Q44 29 48 36" stroke="#78350f" strokeWidth="2" fill="none" />
          <line x1="6" y1="53" x2="58" y2="53" stroke="#15803d" strokeWidth="3" strokeLinecap="round" />
        </svg>
      );
    case 'dashain':
      return (
        <svg viewBox="0 0 64 64" className={className} aria-label="Dashain Tika and Jamara">
          <circle cx="19" cy="21" r="6.5" fill="#0f2744" />
          <path d="M12 50 C12 34, 26 34, 26 50" fill="#9f1239" />
          <circle cx="45" cy="26" r="6" fill="#1e3a8a" />
          <path d="M38 52 C38 38, 52 38, 52 52" fill="#15803d" />
          <path d="M24 27 L39 24" stroke="#b45309" strokeWidth="3.5" strokeLinecap="round" />
          <circle cx="43" cy="24" r="2.8" fill="#dc2626" />
          <path d="M39 12 L42 20 L46 10 L49 19" stroke="#eab308" strokeWidth="2.5" fill="none" strokeLinecap="round" />
        </svg>
      );
    case 'tihar':
      return (
        <svg viewBox="0 0 64 64" className={className} aria-label="Tihar garland and diyo">
          <circle cx="32" cy="17" r="6.5" fill="#0f2744" />
          <path d="M21 47 C21 30, 43 30, 43 47" fill="#9f1239" />
          <path d="M24 27 Q32 43 40 27" stroke="#f59e0b" strokeWidth="5" strokeDasharray="3.5 2" fill="none" />
          <path d="M8 50 Q16 57 24 50 Z" fill="#b45309" />
          <path d="M16 40 Q20 45 16 49 Q12 45 16 40 Z" fill="#facc15" />
          <path d="M40 50 Q48 57 56 50 Z" fill="#b45309" />
          <path d="M48 40 Q52 45 48 49 Q44 45 48 40 Z" fill="#facc15" />
        </svg>
      );
    case 'chhath':
      return (
        <svg viewBox="0 0 64 64" className={className} aria-label="Chhath Surya Arghya">
          <circle cx="39" cy="22" r="11" fill="#f59e0b" />
          <path d="M39 6 V9 M53 22 H56 M49 12 L51 10 M29 12 L27 10" stroke="#ea580c" strokeWidth="2.5" strokeLinecap="round" />
          <path d="M5 42 Q19 36 33 42 T59 42 V58 H5 Z" fill="#0284c7" opacity="0.8" />
          <circle cx="19" cy="26" r="5" fill="#0f2744" />
          <path d="M19 32 V49 M19 35 L31 32" stroke="#9f1239" strokeWidth="3.5" strokeLinecap="round" />
          <path d="M28 29 Q35 24 36 33" stroke="#d97706" strokeWidth="2.5" fill="none" />
        </svg>
      );
    case 'sakela':
      return (
        <svg viewBox="0 0 64 64" className={className} aria-label="Udhauli Ubhauli Sakela dance">
          <circle cx="20" cy="18" r="5.5" fill="#0f2744" />
          <path d="M20 24 L14 42 H26 Z" fill="#0f766e" />
          <path d="M14 29 L8 21 M26 29 L31 24" stroke="#0f2744" strokeWidth="3" strokeLinecap="round" />
          <circle cx="44" cy="18" r="5.5" fill="#0f2744" />
          <path d="M44 24 L38 42 H50 Z" fill="#9f1239" />
          <path d="M38 29 L33 24 M50 29 L56 21" stroke="#0f2744" strokeWidth="3" strokeLinecap="round" />
          <ellipse cx="32" cy="36" rx="7" ry="5" fill="#b45309" stroke="#78350f" strokeWidth="1.5" />
          <path d="M17 42 V54 M23 42 V54 M41 42 V54 M47 42 V54" stroke="#0f2744" strokeWidth="3" strokeLinecap="round" />
          <path d="M18 12 L16 6 M44 12 L46 6" stroke="#f59e0b" strokeWidth="2" strokeLinecap="round" />
        </svg>
      );
    case 'rakhi':
      return (
        <svg viewBox="0 0 64 64" className={className} aria-label="Janai Purnima Rakhi">
          <rect x="6" y="25" width="52" height="14" rx="7" fill="#fde68a" stroke="#b45309" strokeWidth="2" />
          <line x1="6" y1="32" x2="58" y2="32" stroke="#dc2626" strokeWidth="4" />
          <circle cx="32" cy="32" r="10" fill="#e11d48" stroke="#facc15" strokeWidth="3" />
          <circle cx="32" cy="32" r="4" fill="#fef08a" />
          <circle cx="17" cy="32" r="2.5" fill="#f59e0b" />
          <circle cx="47" cy="32" r="2.5" fill="#f59e0b" />
        </svg>
      );
    case 'ganatantra':
      return (
        <svg viewBox="0 0 64 64" className={className} aria-label="Ganatantra Diwas Nepal Flag">
          <line x1="18" y1="8" x2="18" y2="56" stroke="#334155" strokeWidth="4" strokeLinecap="round" />
          <path d="M20 10 L46 25 H28 L49 41 H20 Z" fill="#dc143c" stroke="#003893" strokeWidth="3" strokeLinejoin="round" />
          <circle cx="27" cy="21" r="2.5" fill="#ffffff" />
          <circle cx="28" cy="34" r="3" fill="#ffffff" />
          <path d="M48 10 L50 14 L54 15 L50 17 L48 21 L46 17 L42 15 L46 14 Z" fill="#f59e0b" />
          <circle cx="18" cy="56" r="3" fill="#0f2744" />
        </svg>
      );
    case 'holi':
      return (
        <svg viewBox="0 0 64 64" className={className} aria-label="Holi colors">
          <circle cx="24" cy="24" r="11" fill="#ec4899" opacity="0.85" />
          <circle cx="42" cy="28" r="10" fill="#facc15" opacity="0.9" />
          <circle cx="31" cy="41" r="11" fill="#06b6d4" opacity="0.85" />
          <circle cx="16" cy="42" r="5" fill="#22c55e" />
          <circle cx="48" cy="14" r="4.5" fill="#a855f7" />
          <circle cx="14" cy="14" r="3.5" fill="#f97316" />
          <circle cx="50" cy="45" r="4" fill="#ef4444" />
        </svg>
      );
    case 'saraswati':
      return (
        <svg viewBox="0 0 64 64" className={className} aria-label="Saraswati Puja">
          <circle cx="32" cy="22" r="8" fill="#fef3c7" stroke="#f59e0b" strokeWidth="2" />
          <path d="M12 44 C18 32, 46 32, 52 44 C44 50, 20 50, 12 44 Z" fill="#f472b6" stroke="#be185d" strokeWidth="1.5" />
          <path d="M22 43 C26 30, 38 30, 42 43 Z" fill="#fbcfe8" />
          <rect x="20" y="45" width="24" height="9" rx="2" fill="#facc15" stroke="#b45309" strokeWidth="1.8" />
          <line x1="32" y1="45" x2="32" y2="54" stroke="#b45309" strokeWidth="1.8" />
          <circle cx="32" cy="12" r="3" fill="#dc2626" />
        </svg>
      );
    case 'christmas':
      return (
        <svg viewBox="0 0 64 64" className={className} aria-label="Christmas tree">
          <polygon points="32,6 35,14 43,14 36,19 39,26 32,21 25,26 28,19 21,14 29,14" fill="#facc15" />
          <polygon points="32,16 18,33 46,33" fill="#16a34a" />
          <polygon points="32,26 14,47 50,47" fill="#15803d" />
          <rect x="27" y="47" width="10" height="10" fill="#78350f" />
          <circle cx="27" cy="30" r="2.5" fill="#ef4444" />
          <circle cx="37" cy="38" r="2.5" fill="#facc15" />
          <circle cx="24" cy="42" r="2.5" fill="#3b82f6" />
          <circle cx="41" cy="43" r="2.2" fill="#ef4444" />
        </svg>
      );
    case 'exam':
      return (
        <svg viewBox="0 0 64 64" className={className} aria-label="Terminal exam book and pen">
          <path d="M10 18 Q22 14 32 20 Q42 14 54 18 V48 Q42 44 32 50 Q22 44 10 48 Z" fill="#fef3c7" stroke="#0f2744" strokeWidth="2.5" strokeLinejoin="round" />
          <line x1="32" y1="20" x2="32" y2="50" stroke="#0f2744" strokeWidth="2.2" />
          <line x1="15" y1="26" x2="27" y2="26" stroke="#64748b" strokeWidth="2" />
          <line x1="15" y1="33" x2="27" y2="33" stroke="#64748b" strokeWidth="2" />
          <line x1="37" y1="26" x2="49" y2="26" stroke="#64748b" strokeWidth="2" />
          <path d="M36 42 L51 12 L56 15 L41 45 L35 47 Z" fill="#9f1239" stroke="#7f1d1d" strokeWidth="1" />
        </svg>
      );
    case 'result':
      return (
        <svg viewBox="0 0 64 64" className={className} aria-label="Result report card">
          <rect x="14" y="10" width="36" height="44" rx="4" fill="#ffffff" stroke="#0f2744" strokeWidth="2.5" />
          <text x="32" y="31" textAnchor="middle" fontSize="15" fontWeight="bold" fill="#15803d">A+</text>
          <line x1="22" y1="38" x2="42" y2="38" stroke="#64748b" strokeWidth="2.5" />
          <line x1="22" y1="45" x2="36" y2="45" stroke="#64748b" strokeWidth="2.5" />
          <circle cx="48" cy="14" r="7" fill="#facc15" stroke="#b45309" strokeWidth="1.5" />
        </svg>
      );
    case 'lhosar':
      return (
        <svg viewBox="0 0 64 64" className={className} aria-label="Lhosar prayer flags">
          <path d="M6 16 Q32 28 58 14" stroke="#334155" strokeWidth="2" fill="none" />
          <rect x="9" y="17" width="8" height="11" fill="#2563eb" />
          <rect x="19" y="21" width="8" height="11" fill="#ffffff" stroke="#cbd5e1" />
          <rect x="29" y="23" width="8" height="11" fill="#dc2626" />
          <rect x="39" y="21" width="8" height="11" fill="#16a34a" />
          <rect x="48" y="17" width="8" height="11" fill="#facc15" />
          <circle cx="32" cy="44" r="6" fill="#0f2744" />
          <path d="M22 57 C22 48, 42 48, 42 57" fill="#9f1239" />
          <path d="M26 49 Q32 54 38 49" stroke="#facc15" strokeWidth="3" fill="none" />
        </svg>
      );
    case 'maghi':
      return (
        <svg viewBox="0 0 64 64" className={className} aria-label="Maghi Tarul">
          <ellipse cx="32" cy="42" rx="22" ry="10" fill="#fef3c7" stroke="#92400e" strokeWidth="2.5" />
          <path d="M18 40 Q24 22 36 28 Q42 36 28 42 Z" fill="#a16207" stroke="#713f12" strokeWidth="2" />
          <circle cx="42" cy="39" r="5" fill="#d97706" />
          <circle cx="37" cy="34" r="4" fill="#b45309" />
          <path d="M24 20 Q22 14 26 10 M34 19 Q32 13 36 9" stroke="#94a3b8" strokeWidth="2" fill="none" strokeLinecap="round" />
        </svg>
      );
    case 'barkhe':
      return (
        <svg viewBox="0 0 64 64" className={className} aria-label="Monsoon rain holiday">
          <path d="M18 32 H48 C54 32 56 22 47 21 C45 12 31 11 26 19 C17 17 11 27 18 32 Z" fill="#38bdf8" stroke="#0369a1" strokeWidth="2" />
          <path d="M20 40 L17 48 M30 40 L27 48 M40 40 L37 48 M50 40 L47 48" stroke="#0284c7" strokeWidth="3" strokeLinecap="round" />
          <path d="M22 52 L19 57 M34 52 L31 57 M45 52 L42 57" stroke="#0284c7" strokeWidth="2.5" strokeLinecap="round" />
        </svg>
      );
    case 'jatra':
      return (
        <svg viewBox="0 0 64 64" className={className} aria-label="Gai Jatra / Hile Jatra">
          <path d="M14 26 Q32 6 50 26 Z" fill="#e11d48" stroke="#881337" strokeWidth="2" />
          <path d="M14 26 Q23 30 32 26 Q41 30 50 26" fill="none" stroke="#facc15" strokeWidth="2.5" />
          <line x1="32" y1="26" x2="32" y2="54" stroke="#78350f" strokeWidth="3" />
          <circle cx="22" cy="40" r="6" fill="#fef3c7" stroke="#92400e" strokeWidth="2" />
          <circle cx="42" cy="40" r="6" fill="#fde68a" stroke="#92400e" strokeWidth="2" />
          <path d="M17 55 L22 46 L27 55 M37 55 L42 46 L47 55" stroke="#0f2744" strokeWidth="2.5" fill="none" />
        </svg>
      );
    case 'meeting':
      return (
        <svg viewBox="0 0 64 64" className={className} aria-label="Meeting">
          <circle cx="17" cy="21" r="5" fill="#0f2744" />
          <circle cx="32" cy="17" r="5.5" fill="#9f1239" />
          <circle cx="47" cy="21" r="5" fill="#0f2744" />
          <rect x="10" y="34" width="44" height="12" rx="3" fill="#b45309" />
          <rect x="16" y="46" width="5" height="9" fill="#78350f" />
          <rect x="43" y="46" width="5" height="9" fill="#78350f" />
          <rect x="26" y="30" width="12" height="6" rx="1" fill="#f8fafc" stroke="#cbd5e1" />
        </svg>
      );
    case 'holiday':
      return (
        <svg viewBox="0 0 64 64" className={className} aria-label="Holiday">
          <rect x="12" y="14" width="40" height="38" rx="6" fill="#fee2e2" stroke="#9f1239" strokeWidth="3" />
          <rect x="12" y="14" width="40" height="12" rx="4" fill="#9f1239" />
          <path d="M23 36 L30 43 L42 30" stroke="#9f1239" strokeWidth="4" strokeLinecap="round" strokeLinejoin="round" fill="none" />
        </svg>
      );
    default:
      return null;
  }
}
