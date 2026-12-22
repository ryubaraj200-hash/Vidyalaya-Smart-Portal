import { ExamTerm, MarkSheetRecord, Student, StudentMarkEntry } from '../types/portal';

export interface GradeCalcResult {
  grade: string;
  gpa: number;
  casLevel: string;
}

export interface CasCalcResult extends GradeCalcResult {
  learningTotal: number;
  learningObtained: number;
  pct: number;
}

export function isCasGrade(grade: string): boolean {
  const gradeNum = parseInt(grade.replace(/\D/g, '') || '0', 10);
  return gradeNum >= 1 && gradeNum <= 5;
}

export function calcNepalGrade(scoreOutOf100: number): GradeCalcResult {
  if (scoreOutOf100 >= 90) return { grade: 'A+', gpa: 4.0, casLevel: 'क (सर्वोत्कृष्ट)' };
  if (scoreOutOf100 >= 80) return { grade: 'A', gpa: 3.6, casLevel: 'ख (उत्कृष्ट)' };
  if (scoreOutOf100 >= 70) return { grade: 'B+', gpa: 3.2, casLevel: 'ख (राम्रो)' };
  if (scoreOutOf100 >= 60) return { grade: 'B', gpa: 2.8, casLevel: 'ग (सन्तोषजनक)' };
  if (scoreOutOf100 >= 50) return { grade: 'C+', gpa: 2.4, casLevel: 'ग (सुधारोन्मुख)' };
  if (scoreOutOf100 >= 40) return { grade: 'C', gpa: 2.0, casLevel: 'घ (सामान्य)' };
  if (scoreOutOf100 >= 35) return { grade: 'D', gpa: 1.6, casLevel: 'घ (आधारभूत)' };
  return { grade: 'NG', gpa: 0.0, casLevel: 'ङ (पुनः अभ्यास)' };
}

export function gpaToGradeLetter(gpa: number, hasAnyRecord = true): string {
  if (!hasAnyRecord) return '—';
  if (gpa > 3.6) return 'A+';
  if (gpa > 3.2) return 'A';
  if (gpa > 2.8) return 'B+';
  if (gpa > 2.4) return 'B';
  if (gpa > 2.0) return 'C+';
  if (gpa > 1.6) return 'C';
  if (gpa >= 1.2) return 'D';
  return 'NG';
}

export function gpaToCasLevel(gpa: number, hasAnyRecord = true): string {
  if (!hasAnyRecord) return '—';
  if (gpa > 3.6) return 'क (सर्वोत्कृष्ट)';
  if (gpa > 3.2) return 'ख (उत्कृष्ट)';
  if (gpa > 2.8) return 'ख (राम्रो)';
  if (gpa > 2.4) return 'ग (सन्तोषजनक)';
  if (gpa > 2.0) return 'ग (सुधारोन्मुख)';
  if (gpa > 1.6) return 'घ (सामान्य)';
  if (gpa >= 1.2) return 'घ (आधारभूत)';
  return 'ङ (पुनः अभ्यास)';
}

export function calcCasFromLearning(obtainedRaw: number, totalRaw: number): CasCalcResult {
  const safeTotal = Number.isFinite(totalRaw) && totalRaw > 0 ? Math.min(1000, totalRaw) : 0;
  if (safeTotal <= 0) {
    const base = calcNepalGrade(0);
    return {
      learningTotal: 0,
      learningObtained: 0,
      pct: 0,
      ...base,
    };
  }
  const safeObtained = Math.min(
    safeTotal,
    Math.max(0, Number.isFinite(obtainedRaw) ? obtainedRaw : 0)
  );
  const rawPct = (safeObtained / safeTotal) * 100;
  const pct = Math.round(rawPct * 100) / 100;
  const gradeInfo = calcNepalGrade(rawPct);
  return {
    learningTotal: safeTotal,
    learningObtained: safeObtained,
    pct,
    ...gradeInfo,
  };
}

/**
 * Backward-compatible reader for CAS entries created before Total/Obtained Learning Achievement fields existed.
 */
export function getEntryCasLearning(entry: StudentMarkEntry): {
  learningTotal: number;
  learningObtained: number;
  pct: number;
} {
  if (typeof entry.learningTotal === 'number' && entry.learningTotal > 0) {
    const total = entry.learningTotal;
    const obtained = Math.min(total, Math.max(0, entry.learningObtained ?? 0));
    const pct =
      typeof entry.casPercentage === 'number'
        ? entry.casPercentage
        : Math.round((obtained / total) * 10000) / 100;
    return { learningTotal: total, learningObtained: obtained, pct };
  }
  const score = Math.min(100, Math.max(0, entry.casScore ?? entry.total ?? 0));
  return { learningTotal: 100, learningObtained: score, pct: score };
}

export function formatNum(n: number): string {
  if (!Number.isFinite(n)) return '0';
  return Number.isInteger(n) ? String(n) : n.toFixed(1).replace(/\.0$/, '');
}

export interface LedgerSubjectSummary {
  subject: string;
  sheetId: string;
  mode: 'cas' | 'theory_practical';
  isLocked: boolean;
  defaultLearningTotal: number;
}

export interface LedgerStudentRow {
  student: Student;
  bySubject: Record<string, StudentMarkEntry>;
  subjectsRecorded: number;
  // CAS totals
  learningTotalSum: number;
  learningObtainedSum: number;
  // Theory+Practical totals
  marksTotalSum: number;
  marksFullSum: number;
  overallPct: number;
  overallGpa: number;
  overallGrade: string;
  overallCasLevel: string;
  hasNg: boolean;
  rank: number | null;
}

export interface ClassLedgerData {
  grade: string;
  term: ExamTerm;
  mode: 'cas' | 'theory_practical';
  subjects: LedgerSubjectSummary[];
  rows: LedgerStudentRow[];
  stats: {
    studentCount: number;
    subjectCount: number;
    evaluatedStudents: number;
    classAvgGpa: number;
    highestGpa: number;
    topperName: string;
    ngCount: number;
    passedCount: number;
  };
}

export function buildClassLedger(
  allStudents: Student[],
  allSheets: MarkSheetRecord[],
  grade: string,
  term: ExamTerm
): ClassLedgerData {
  const mode: 'cas' | 'theory_practical' = isCasGrade(grade) ? 'cas' : 'theory_practical';
  const classStudents = allStudents
    .filter((s) => s.grade === grade)
    .sort((a, b) => a.rollNo - b.rollNo);

  const termSheets = allSheets
    .filter((sh) => sh.grade === grade && sh.term === term)
    .sort((a, b) => a.subject.localeCompare(b.subject));

  const subjects: LedgerSubjectSummary[] = termSheets.map((sh) => {
    const firstValid = Object.values(sh.entries || {}).find(
      (e) => typeof e.learningTotal === 'number' && e.learningTotal > 0
    );
    return {
      subject: sh.subject,
      sheetId: sh.id,
      mode: sh.mode || mode,
      isLocked: sh.isLocked,
      defaultLearningTotal: firstValid?.learningTotal ?? 100,
    };
  });

  const rows: LedgerStudentRow[] = classStudents.map((stu) => {
    const bySubject: Record<string, StudentMarkEntry> = {};
    let learningTotalSum = 0;
    let learningObtainedSum = 0;
    let marksTotalSum = 0;
    let marksFullSum = 0;
    let gpaSum = 0;
    let subjectsRecorded = 0;
    let hasNg = false;

    for (const sh of termSheets) {
      const rawEntry = sh.entries?.[stu.id];
      if (!rawEntry) continue;

      if ((sh.mode || mode) === 'cas') {
        const { learningTotal, learningObtained, pct } = getEntryCasLearning(rawEntry);
        const calc = calcCasFromLearning(learningObtained, learningTotal);
        bySubject[sh.subject] = {
          ...rawEntry,
          learningTotal,
          learningObtained,
          casPercentage: pct,
          casScore: pct,
          total: pct,
          gradeLetter: rawEntry.gradeLetter || calc.grade,
          gpa: typeof rawEntry.gpa === 'number' ? rawEntry.gpa : calc.gpa,
          casLevel: rawEntry.casLevel || calc.casLevel,
        };
        learningTotalSum += learningTotal;
        learningObtainedSum += learningObtained;
        marksTotalSum += pct;
        marksFullSum += 100;
        gpaSum += bySubject[sh.subject].gpa;
        if (bySubject[sh.subject].gradeLetter === 'NG') hasNg = true;
      } else {
        const total = rawEntry.total ?? (rawEntry.theory || 0) + (rawEntry.practical || 0);
        bySubject[sh.subject] = rawEntry;
        marksTotalSum += total;
        marksFullSum += 100;
        gpaSum += rawEntry.gpa ?? 0;
        if (rawEntry.gradeLetter === 'NG') hasNg = true;
      }
      subjectsRecorded += 1;
    }

    const overallPct =
      mode === 'cas'
        ? learningTotalSum > 0
          ? Math.round((learningObtainedSum / learningTotalSum) * 10000) / 100
          : 0
        : marksFullSum > 0
          ? Math.round((marksTotalSum / marksFullSum) * 10000) / 100
          : 0;

    const overallGpa =
      subjectsRecorded > 0 ? Math.round((gpaSum / subjectsRecorded) * 100) / 100 : 0;

    const overallGrade = gpaToGradeLetter(overallGpa, subjectsRecorded > 0);
    const overallCasLevel = gpaToCasLevel(overallGpa, subjectsRecorded > 0);

    return {
      student: stu,
      bySubject,
      subjectsRecorded,
      learningTotalSum,
      learningObtainedSum,
      marksTotalSum: Math.round(marksTotalSum * 100) / 100,
      marksFullSum,
      overallPct,
      overallGpa,
      overallGrade,
      overallCasLevel,
      hasNg,
      rank: null,
    };
  });

  // Assign competition rank (1, 2, 2, 4) among students with at least one recorded subject
  const ranked = rows
    .filter((r) => r.subjectsRecorded > 0)
    .sort((a, b) => {
      if (b.overallGpa !== a.overallGpa) return b.overallGpa - a.overallGpa;
      if (b.overallPct !== a.overallPct) return b.overallPct - a.overallPct;
      return a.student.rollNo - b.student.rollNo;
    });

  let prevKey = '';
  let currentRank = 0;
  ranked.forEach((r, idx) => {
    const key = `${r.overallGpa.toFixed(2)}_${r.overallPct.toFixed(2)}`;
    if (key !== prevKey) {
      currentRank = idx + 1;
      prevKey = key;
    }
    r.rank = currentRank;
  });

  const evaluatedStudents = ranked.length;
  const classAvgGpa =
    evaluatedStudents > 0
      ? Math.round((ranked.reduce((sum, r) => sum + r.overallGpa, 0) / evaluatedStudents) * 100) / 100
      : 0;
  const topper = ranked[0];
  const ngCount = ranked.filter((r) => r.hasNg || r.overallGrade === 'NG').length;

  return {
    grade,
    term,
    mode,
    subjects,
    rows,
    stats: {
      studentCount: classStudents.length,
      subjectCount: subjects.length,
      evaluatedStudents,
      classAvgGpa,
      highestGpa: topper?.overallGpa ?? 0,
      topperName: topper ? topper.student.fullName : '—',
      ngCount,
      passedCount: evaluatedStudents - ngCount,
    },
  };
}
