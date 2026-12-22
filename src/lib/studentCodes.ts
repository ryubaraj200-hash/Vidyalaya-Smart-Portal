import { GRADES } from '../constants/school';
import { Student, StudentCaste } from '../types/portal';

/** Parse a single RFC-4180 CSV line supporting quoted fields and escaped quotes. */
export function parseCsvLine(line: string): string[] {
  const result: string[] = [];
  let current = '';
  let inQuotes = false;

  for (let i = 0; i < line.length; i++) {
    const ch = line[i];
    if (inQuotes) {
      if (ch === '"') {
        if (i + 1 < line.length && line[i + 1] === '"') {
          current += '"';
          i++;
        } else {
          inQuotes = false;
        }
      } else {
        current += ch;
      }
    } else if (ch === '"') {
      inQuotes = true;
    } else if (ch === ',') {
      result.push(current.trim());
      current = '';
    } else {
      current += ch;
    }
  }
  result.push(current.trim());
  return result;
}

export function parseCsvText(rawText: string): { headers: string[]; rows: string[][] } {
  const clean = rawText.replace(/^\uFEFF/, '').replace(/\r\n/g, '\n').replace(/\r/g, '\n');
  const lines = clean.split('\n').filter((ln) => ln.trim().length > 0);
  if (lines.length === 0) return { headers: [], rows: [] };
  const headers = parseCsvLine(lines[0]);
  const rows = lines.slice(1).map(parseCsvLine);
  return { headers, rows };
}

function normHeader(h: string): string {
  return h.toLowerCase().replace(/[^a-z0-9\u0900-\u097f]+/g, ' ').trim();
}

function findCol(headers: string[], aliases: string[]): number {
  const normalized = headers.map(normHeader);
  for (const alias of aliases) {
    const exact = normalized.indexOf(normHeader(alias));
    if (exact >= 0) return exact;
  }
  for (const alias of aliases) {
    const target = normHeader(alias);
    const partial = normalized.findIndex((h) => h.includes(target));
    if (partial >= 0) return partial;
  }
  return -1;
}

export function normalizeGrade(raw: string, fallback = 'Class 1'): string {
  const s = raw.trim();
  if (!s) return fallback;
  const low = s.toLowerCase();
  if (low.includes('ecd') || low.includes('nursery') || low.includes('ppc') || s.includes('बाल')) {
    return 'ECD';
  }
  const numMatch = s.match(/\d+/);
  if (numMatch) {
    const n = Number(numMatch[0]);
    if (n >= 1 && n <= 10) return `Class ${n}`;
    if (n > 10) return `Class ${n}`.slice(0, 40);
  }
  const exact = GRADES.find((g) => g.toLowerCase() === low);
  return exact || fallback;
}

export function normalizeGender(raw: string): 'Girl' | 'Boy' | 'Other' {
  const s = raw.trim().toLowerCase();
  if (!s) return 'Boy';
  if (
    s.startsWith('g') ||
    s.startsWith('f') ||
    s.includes('छात्रा') ||
    s.includes('महिला') ||
    s.includes('केटी')
  ) {
    return 'Girl';
  }
  if (s.startsWith('o') || s.includes('अन्य')) return 'Other';
  return 'Boy';
}

export function normalizeCaste(raw: string): StudentCaste {
  const s = raw.trim().toLowerCase();
  if (s.includes('dalit') || s.includes('दलित')) return 'Dalit';
  if (s.includes('brahmin') || s.includes('bahun') || s.includes('ब्राह्मण') || s.includes('बाहुन')) {
    return 'Brahmin';
  }
  if (s.includes('chhetri') || s.includes('kshetri') || s.includes('क्षेत्री') || s.includes('छेत्री')) {
    return 'Chhetri';
  }
  if (
    s.includes('janajati') ||
    s.includes('adibasi') ||
    s.includes('aadiwasi') ||
    s.includes('rai') ||
    s.includes('limbu') ||
    s.includes('magar') ||
    s.includes('tamang') ||
    s.includes('gurung') ||
    s.includes('newar') ||
    s.includes('tharu') ||
    s.includes('sherpa') ||
    s.includes('जनजाति') ||
    s.includes('आदिवासी')
  ) {
    return 'Adibasi/Janajati';
  }
  if (s.includes('other') || s.includes('अन्य') || s.includes('muslim') || s.includes('madhesi')) {
    return 'Others';
  }
  return 'Adibasi/Janajati';
}

export function gradeNumericCode(grade: string): string {
  const low = grade.toLowerCase();
  if (low.includes('ecd')) return '00';
  const m = grade.match(/\d+/);
  return m ? m[0].padStart(2, '0') : '00';
}

export function generateStudentCode(yearBs: string, grade: string, rollNo: number): string {
  const yr = (yearBs || '2083').replace(/\D/g, '').slice(-4) || '2083';
  const g = gradeNumericCode(grade);
  const r = String(Math.max(0, Math.round(rollNo))).padStart(2, '0');
  return `VSP-${yr}-${g}${r}`.slice(0, 60);
}

export function generateRegistrationNo(
  schoolIemis: string,
  yearBs: string,
  grade: string,
  rollNo: number,
  customPrefix?: string
): string {
  const yr2 = (yearBs || '2083').replace(/\D/g, '').slice(-2) || '83';
  const iemisClean = (schoolIemis || '').replace(/[^a-zA-Z0-9]/g, '').slice(0, 12) || 'REG';
  const prefix = customPrefix && customPrefix.trim() ? customPrefix.trim() : `${iemisClean}-${yr2}`;
  const g = gradeNumericCode(grade);
  const r = String(Math.max(1, Math.round(rollNo))).padStart(3, '0');
  return `${prefix}-${g}-${r}`.slice(0, 60);
}

export function generateSymbolNo(
  yearBs: string,
  grade: string,
  rollNo: number,
  sequenceStart?: number
): string {
  if (typeof sequenceStart === 'number' && Number.isFinite(sequenceStart) && sequenceStart > 0) {
    return String(Math.round(sequenceStart)).slice(0, 60);
  }
  const yr2 = (yearBs || '2083').replace(/\D/g, '').slice(-2) || '83';
  const g = gradeNumericCode(grade);
  const r = String(Math.max(1, Math.round(rollNo))).padStart(3, '0');
  return `${yr2}${g}${r}`.slice(0, 60);
}

export function generateStudentIemisNo(
  schoolIemis: string,
  yearBs: string,
  grade: string,
  rollNo: number,
  customPrefix?: string
): string {
  const yr2 = (yearBs || '2083').replace(/\D/g, '').slice(-2) || '83';
  const iemisClean = (schoolIemis || '').replace(/\D/g, '').slice(0, 12) || '000000';
  const prefix = customPrefix && customPrefix.trim() ? customPrefix.trim() : iemisClean;
  const g = gradeNumericCode(grade);
  const r = String(Math.max(1, Math.round(rollNo))).padStart(3, '0');
  return `${prefix}${yr2}${g}${r}`.slice(0, 60);
}

export interface ParsedImportStudent {
  studentCode: string;
  fullName: string;
  fullNameNp: string;
  grade: string;
  rollNo: number;
  gender: 'Girl' | 'Boy' | 'Other';
  caste: StudentCaste;
  guardianName: string;
  guardianMobile: string;
  registrationNo: string;
  symbolNo: string;
  iemisStudentNo: string;
  matchedExistingId?: string;
}

export function parseIemisStudentsCsv(
  rawText: string,
  existingStudents: Student[],
  defaults: { schoolIemis: string; yearBs: string; fallbackGrade: string }
): { items: ParsedImportStudent[]; skipped: number; headers: string[] } {
  const { headers, rows } = parseCsvText(rawText);
  if (headers.length === 0 || rows.length === 0) {
    return { items: [], skipped: 0, headers };
  }

  const colCode = findCol(headers, ['student code', 'qr code', 'code', 'id code']);
  const colName = findCol(headers, ['full name', 'student name', 'name english', 'name', 'नाम']);
  const colNameNp = findCol(headers, ['full name np', 'nepali name', 'name np', 'नेपाली नाम']);
  const colGrade = findCol(headers, ['grade', 'class', 'level', 'कक्षा']);
  const colRoll = findCol(headers, ['roll no', 'roll number', 'roll', 'रोल']);
  const colGender = findCol(headers, ['gender', 'sex', 'लिङ्ग', 'लिङ्ग']);
  const colCaste = findCol(headers, ['caste', 'ethnicity', 'community', 'जात', 'जाति']);
  const colGuardian = findCol(headers, ['guardian name', 'guardian', 'father name', 'father', 'parent', 'अभिभावक']);
  const colMobile = findCol(headers, ['guardian mobile', 'mobile', 'phone', 'contact', 'मोबाइल', 'फोन']);
  const colReg = findCol(headers, ['registration no', 'registration number', 'reg no', 'registration', 'reg', 'रजिस्ट्रेसन']);
  const colSym = findCol(headers, ['symbol no', 'symbol number', 'sym no', 'symbol', 'sym', 'सिम्बोल']);
  const colIemis = findCol(headers, [
    'student iemis no',
    'student iemis',
    'iemis student no',
    'iemis id',
    'emis id',
    'student id',
    'iemis no',
    'iemis',
  ]);

  const items: ParsedImportStudent[] = [];
  let skipped = 0;

  rows.forEach((cols, idx) => {
    const get = (c: number) => (c >= 0 && c < cols.length ? (cols[c] || '').trim() : '');
    const fullName = get(colName).slice(0, 140);
    const fullNameNp = get(colNameNp).slice(0, 140);
    const effectiveName = fullName || fullNameNp;
    if (!effectiveName) {
      skipped++;
      return;
    }

    const grade = normalizeGrade(get(colGrade), defaults.fallbackGrade);
    const rawRoll = Number(get(colRoll).replace(/[^\d]/g, ''));
    const rollNo = Number.isFinite(rawRoll) && rawRoll > 0 ? Math.min(500, Math.round(rawRoll)) : idx + 1;
    const rawIemis = get(colIemis).slice(0, 60);
    // Avoid accidentally copying the school's own IEMIS code into every student's individual IEMIS field
    const iemisStudentNo =
      rawIemis && rawIemis !== defaults.schoolIemis.trim() ? rawIemis : '';
    const registrationNo = get(colReg).slice(0, 60);
    const symbolNo = get(colSym).slice(0, 60);
    const rawCode = get(colCode).slice(0, 60);
    const studentCode = rawCode || generateStudentCode(defaults.yearBs, grade, rollNo);

    // Match existing student by studentCode, iemisStudentNo, registrationNo, or (grade + rollNo)
    const matched = existingStudents.find(
      (s) =>
        (rawCode && s.studentCode.toLowerCase() === rawCode.toLowerCase()) ||
        (iemisStudentNo && (s.iemisStudentNo || '').toLowerCase() === iemisStudentNo.toLowerCase()) ||
        (registrationNo && (s.registrationNo || '').toLowerCase() === registrationNo.toLowerCase()) ||
        (s.grade === grade && s.rollNo === rollNo && s.fullName.toLowerCase() === effectiveName.toLowerCase())
    );

    items.push({
      studentCode: matched?.studentCode || studentCode,
      fullName: effectiveName,
      fullNameNp,
      grade,
      rollNo,
      gender: normalizeGender(get(colGender)),
      caste: normalizeCaste(get(colCaste)),
      guardianName: get(colGuardian).slice(0, 140),
      guardianMobile: get(colMobile).slice(0, 40),
      registrationNo,
      symbolNo,
      iemisStudentNo,
      matchedExistingId: matched?.id,
    });
  });

  return { items, skipped, headers };
}

export const IEMIS_TEMPLATE_HEADERS = [
  'Student Code',
  'Student IEMIS No.',
  'Registration No.',
  'Symbol No.',
  'Full Name',
  'Full Name (Nepali)',
  'Grade',
  'Roll No.',
  'Gender',
  'Caste',
  'Guardian Name',
  'Guardian Mobile',
];
