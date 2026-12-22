import { SchoolProfile, UserRole } from '../types/portal';

export const DEVELOPER_EMAILS = [
  'ryubaraj200@gmail.com',
  'raiyubaraj928@gmail.com',
] as const;

export function isDeveloperEmail(email?: string | null): boolean {
  if (!email) return false;
  return DEVELOPER_EMAILS.includes(email.toLowerCase() as (typeof DEVELOPER_EMAILS)[number]);
}

export const APP_VERSION = '2.0.0';
export const APP_ENGINE_VERSION = 'v11';

export function getCopyrightNotice(): string {
  const year = new Date().getFullYear();
  return `© ${year} Smart Bidyalaya Portal. All Rights Reserved.`;
}

export const GENERATED_IMAGES = {
  campus: '/src/assets/images/nepal_school_campus_1797745165025.jpg',
  scienceLab: '/src/assets/images/nepal_science_lab_1797745163379.jpg',
  sportsDay: '/src/assets/images/nepal_sports_day_1797745164835.jpg',
  library: '/src/assets/images/nepal_library_study_1797745163854.jpg',
  culturalStage: '/src/assets/images/nepal_cultural_stage_1797745165955.jpg',
} as const;

export const GRADES = [
  'ECD',
  'Class 1',
  'Class 2',
  'Class 3',
  'Class 4',
  'Class 5',
  'Class 6',
  'Class 7',
  'Class 8',
  'Class 9',
  'Class 10',
] as const;

export const GRADE_LEVELS: string[] = [...GRADES];

export const BS_MONTHS = [
  'Baisakh (बैशाख)',
  'Jestha (जेठ)',
  'Asar (असार)',
  'Shrawan (साउन)',
  'Bhadra (भदौ)',
  'Aswin (असोज)',
  'Kartik (कात्तिक)',
  'Mangsir (मंसिर)',
  'Poush (पुस)',
  'Magh (माघ)',
  'Falgun (फागुन)',
  'Chaitra (चैत)',
] as const;

export const DEFAULT_SUBJECTS = [
  'नेपाली (Nepali)',
  'अंग्रेजी (English)',
  'गणित (Mathematics)',
  'विज्ञान (Science)',
  'सामाजिक (Social Studies)',
  'स्वास्थ्य (Health & PE)',
  'स्थानीय विषय (Local Curriculum)',
] as const;

export const POST_TYPES = [
  'Permanent (स्थायी)',
  'Temporary (अस्थायी)',
  'Rahat (राहत)',
  'Grant (अनुदान)',
  'Private Source (निजी स्रोत)',
] as const;

export const TEACHER_LEVELS = [
  'ECD Facilitator (बालविकास)',
  'Basic 1-5 (प्रावि)',
  'Basic 6-8 (निमावि)',
  'Secondary 9-10 (मावि)',
  'Office Staff (कर्मचारी)',
] as const;

export const CASTE_OPTIONS = [
  'Adibasi/Janajati',
  'Dalit',
  'Brahmin',
  'Chhetri',
  'Others',
] as const;

export const ROLE_LABELS: Record<UserRole, { en: string; np: string }> = {
  developer: { en: 'Developer / Super Admin', np: 'डेभलपर / सुपर एडमिन' },
  head_teacher: { en: 'Head Teacher', np: 'प्रधानाध्यापक' },
  teacher: { en: 'Subject Teacher', np: 'शिक्षक' },
  smc: { en: 'SMC Member', np: 'वि.व्य.स. सदस्य' },
  pta: { en: 'PTA Member', np: 'शि.अ.सं. सदस्य' },
  parent: { en: 'Parent / Guardian', np: 'अभिभावक' },
};

export const NEPAL_PROVINCES = [
  'Koshi Province',
  'Madhesh Province',
  'Bagmati Province',
  'Gandaki Province',
  'Lumbini Province',
  'Karnali Province',
  'Sudurpashchim Province',
] as const;

export const DEFAULT_SCHOOL_PROFILE: SchoolProfile = {
  schoolNameNp: 'श्री हिमालय माध्यमिक विद्यालय',
  schoolNameEn: 'Shree Himalaya Secondary School',
  province: 'Koshi Province',
  district: 'Khotang',
  palika: 'Diktel Rupakot Majhuwagadhi Municipality',
  ward: '1',
  iemisCode: '140120045',
  schoolLevel: 'Secondary (1-10)',
  establishedYear: '2035 BS',
  headTeacherName: 'Ram Prasad Rai',
  phone: '036-420185',
  email: 'info@himalayaschool.edu.np',
  motto: 'सा विद्या या विमुक्तये · Knowledge Empowers',
  logoDataUrl: '',
  currentYearBs: '2083',
  academicYearBs: '2083',
  fiscalYearBs: '2083/84',
  allowParentsLetterhead: false,
  allowSmcPtaLetterhead: false,
  allowParentsSip: false,
  allowSmcPtaSip: false,
  allowParentsStudents: false,
  allowSmcPtaStudents: false,
  allowParentsCalendar: false,
  allowSmcPtaCalendar: false,
  allowParentsCustomRecords: false,
  allowSmcPtaCustomRecords: false,
  allowParentsLibrary: false,
  allowSmcPtaLibrary: false,
  infrastructure: {
    rccBuildings: 2,
    semiPermanentBuildings: 2,
    totalClassrooms: 14,
    hasOffice: true,
    hasLibrary: true,
    hasScienceLab: true,
    hasComputerLab: true,
    drinkingWater: true,
    boysToilets: 3,
    girlsToilets: 4,
    menstrualHygiene: true,
    disabilityFriendly: true,
    workingComputers: 18,
    hasInternet: true,
    smartBoardProjector: 4,
    hasPlayground: true,
    hasCompoundWall: true,
  },
};

export const BACKUP_COLLECTIONS = [
  'schoolProfile',
  'letters',
  'sipPlans',
  'sipActions',
  'messages',
  'callLogs',
  'galleryPlates',
  'questions',
  'staff',
  'customSubjects',
  'studentDemographics',
  'students',
  'attendance',
  'leaveRequests',
  'signedLeaves',
  'markSheets',
  'calendarMonths',
  'calendarEvents',
  'barshikotsavDays',
  'activities',
  'customTables',
  'meetingMinutes',
  'minuteComments',
  'developerSupportConfig',
  'supportContributions',
  'feeRecords',
  'ledgerEntries',
  'libraryBooks',
  'libraryLoans',
  'inventoryItems',
  'issuedCertificates',
  'parentNotices',
  'admissionApplications',
  'busRoutes',
  'classNotes',
  'trashBin',
] as const;
