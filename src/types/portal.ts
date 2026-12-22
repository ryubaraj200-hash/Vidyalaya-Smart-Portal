export type UserRole =
  | 'developer'
  | 'head_teacher'
  | 'teacher'
  | 'smc'
  | 'pta'
  | 'parent';

export type ApprovalStatus = 'pending' | 'approved' | 'rejected';

export interface UserProfile {
  uid: string;
  email: string;
  displayName: string;
  role: UserRole;
  schoolId?: string;
  schoolName?: string;
  requestedRole?: UserRole | '';
  approvalStatus?: ApprovalStatus;
  phone?: string;
  requestNote?: string;
  approvedBy?: string;
  approvedAt?: unknown;
  assignedClass?: string;
  staffId?: string;
  inviteToken?: string;
  isVerified?: boolean;
  createdAt?: unknown;
  updatedAt?: unknown;
}

export interface SchoolRecord {
  id: string;
  name: string;
  iemisCode?: string;
  address?: string;
  ownerUid: string;
  ownerEmail?: string;
  active: boolean;
  createdAt?: unknown;
  updatedAt?: unknown;
}

export interface SchoolInvite {
  id: string;
  schoolId?: string;
  role: 'head_teacher' | 'teacher';
  label: string;
  active: boolean;
  maxUses: number;
  usedCount: number;
  createdBy: string;
  createdAt?: unknown;
  updatedAt?: unknown;
}

export interface InfrastructureData {
  rccBuildings: number;
  semiPermanentBuildings: number;
  totalClassrooms: number;
  hasOffice: boolean;
  hasLibrary: boolean;
  hasScienceLab: boolean;
  hasComputerLab: boolean;
  drinkingWater: boolean;
  boysToilets: number;
  girlsToilets: number;
  menstrualHygiene: boolean;
  disabilityFriendly: boolean;
  workingComputers: number;
  hasInternet: boolean;
  smartBoardProjector: number;
  hasPlayground: boolean;
  hasCompoundWall: boolean;
}

export type SchoolLevel =
  | 'Basic (ECD-5)'
  | 'Basic (ECD-8)'
  | 'Secondary (1-10)'
  | 'Secondary (1-12)';

export interface SchoolProfile {
  id?: string;
  schoolNameNp: string;
  schoolNameEn: string;
  province: string;
  district: string;
  palika: string;
  ward: string;
  iemisCode: string;
  schoolLevel: SchoolLevel;
  establishedYear: string;
  headTeacherName: string;
  phone: string;
  email: string;
  motto: string;
  logoDataUrl: string;
  currentYearBs: string;
  academicYearBs: string;
  fiscalYearBs: string;
  infrastructure: InfrastructureData;
  allowParentsLetterhead?: boolean;
  allowSmcPtaLetterhead?: boolean;
  allowParentsSip?: boolean;
  allowSmcPtaSip?: boolean;
  allowParentsStudents?: boolean;
  allowSmcPtaStudents?: boolean;
  allowParentsCalendar?: boolean;
  allowSmcPtaCalendar?: boolean;
  allowParentsCustomRecords?: boolean;
  allowSmcPtaCustomRecords?: boolean;
  allowParentsLibrary?: boolean;
  allowSmcPtaLibrary?: boolean;
  updatedBy?: string;
  createdAt?: unknown;
  updatedAt?: unknown;
}

export type LetterTemplateType =
  | 'Notice'
  | 'Recommendation'
  | 'Meeting Minute'
  | 'General';

export interface LetterRecord {
  id: string;
  patraSankhya: string;
  chalaniNo: string;
  dateBs: string;
  recipient: string;
  subject: string;
  body: string;
  templateType: LetterTemplateType;
  fiscalYearBs: string;
  isFinalized: boolean;
  createdBy: string;
  createdByName?: string;
  visibility: 'school';
  createdAt?: unknown;
  updatedAt?: unknown;
}

export interface SipSection {
  id: string;
  sectionKey: string;
  titleNp: string;
  titleEn: string;
  content: string;
  orderIndex: number;
  isFinalized: boolean;
  academicYearBs?: string;
  createdBy: string;
  visibility: 'school';
  createdAt?: unknown;
  updatedAt?: unknown;
}

export type SipActionStatus = 'Planned' | 'In Progress' | 'Completed';

export interface SipAction {
  id: string;
  pillar: string;
  activity: string;
  indicator: string;
  timeline: string;
  responsible: string;
  budgetNpr: number;
  fundingSource: string;
  status: SipActionStatus;
  createdBy: string;
  visibility: 'school';
  createdAt?: unknown;
  updatedAt?: unknown;
}

export type ChannelType = 'teacher_teacher' | 'teacher_smc' | 'teacher_parent';

export interface ChatMessage {
  id: string;
  channelType: ChannelType;
  roomId: string;
  roomLabel?: string;
  senderUid: string;
  senderName: string;
  senderRole: string;
  text: string;
  isEdited: boolean;
  createdAt?: unknown;
  updatedAt?: unknown;
}

export interface CallRecord {
  id: string;
  channelType: ChannelType;
  roomId: string;
  roomLabel?: string;
  callType: 'audio' | 'video';
  callerUid: string;
  callerName: string;
  durationSec: number;
  status: 'active' | 'ended';
  createdAt?: unknown;
  updatedAt?: unknown;
}

export type PlateType =
  | 'photo'
  | 'video'
  | 'toppers'
  | 'donor'
  | 'achievement'
  | 'notice_plate'
  | 'custom';

export interface GalleryPlate {
  id: string;
  albumName: string;
  plateType: PlateType;
  title: string;
  caption: string;
  mediaUrl: string;
  dateBs: string;
  highlights?: string;
  createdBy: string;
  visibility: 'school';
  createdAt?: unknown;
  updatedAt?: unknown;
}

export type ExamTerm = 'First Term' | 'Second Term' | 'Final Term';

export interface QuestionPaper {
  id: string;
  grade: string;
  subject: string;
  academicYearBs: string;
  term: ExamTerm;
  title: string;
  fullMarks?: number;
  passMarks?: number;
  contentText: string;
  attachmentName?: string;
  attachmentDataUrl?: string;
  teacherName?: string;
  createdBy: string;
  visibility: 'school';
  createdAt?: unknown;
  updatedAt?: unknown;
}

export type StaffCategory = 'teacher' | 'smc' | 'pta';

export interface StaffRecord {
  id: string;
  category: StaffCategory;
  fullName: string;
  fullNameNp?: string;
  gender: 'Male' | 'Female' | 'Other';
  caste: string;
  mobile: string;
  email?: string;
  designation?: string;
  level?: string;
  postType?: string;
  sheetrollNo?: string;
  licenseNo?: string;
  qualification?: string;
  tpdTraining?: string;
  assignedClassTeacher?: string;
  teachingClasses?: string[];
  teachingSubjects?: string[];
  photoDataUrl?: string;
  createdBy: string;
  visibility: 'school';
  createdAt?: unknown;
  updatedAt?: unknown;
}

export interface CustomSubject {
  id: string;
  name: string;
  createdBy: string;
  visibility: 'school';
  createdAt?: unknown;
}

export interface StudentDemographic {
  id: string;
  grade: string;
  orderIndex: number;
  academicYearBs?: string;
  girls: number;
  boys: number;
  janajati: number;
  dalit: number;
  brahmin: number;
  chhetri: number;
  others: number;
  createdBy: string;
  visibility: 'school';
  createdAt?: unknown;
  updatedAt?: unknown;
}

export type StudentCaste =
  | 'Adibasi/Janajati'
  | 'Dalit'
  | 'Brahmin'
  | 'Chhetri'
  | 'Others';

export interface Student {
  id: string;
  studentCode: string;
  fullName: string;
  fullNameNp?: string;
  grade: string;
  rollNo: number;
  gender: 'Girl' | 'Boy' | 'Other';
  caste: StudentCaste;
  guardianName?: string;
  guardianMobile?: string;
  registrationNo?: string;
  symbolNo?: string;
  iemisStudentNo?: string;
  photoDataUrl?: string;
  academicYearBs?: string;
  createdBy: string;
  visibility: 'school';
  createdAt?: unknown;
  updatedAt?: unknown;
}

export type AttendanceMark = '' | 'P' | 'A' | 'L' | 'H';

export interface AttendanceMonth {
  id: string;
  studentId: string;
  studentName?: string;
  grade: string;
  yearBs: string;
  monthBs: string;
  days: Record<string, AttendanceMark>;
  lastScanTime?: string;
  isLocked: boolean;
  createdBy: string;
  visibility: 'school';
  createdAt?: unknown;
  updatedAt?: unknown;
}

export interface LeaveRequest {
  id: string;
  studentId: string;
  studentName: string;
  grade: string;
  yearBs: string;
  monthBs: string;
  dayNumber: number;
  reason: string;
  status: 'pending' | 'approved' | 'rejected';
  requestedByUid: string;
  requestedByName?: string;
  routedToTeacher?: string;
  visibility: 'school';
  createdAt?: unknown;
  updatedAt?: unknown;
}

export interface TrashItem {
  id: string;
  originalCollection:
    | 'letters'
    | 'sipPlans'
    | 'sipActions'
    | 'messages'
    | 'galleryPlates'
    | 'questions'
    | 'staff'
    | 'customSubjects'
    | 'studentDemographics'
    | 'students'
    | 'attendance'
    | 'leaveRequests'
    | 'signedLeaves'
    | 'markSheets'
    | 'calendarEvents'
    | 'barshikotsavDays'
    | 'activities'
    | 'customTables'
    | 'meetingMinutes'
    | 'minuteComments';
  originalDocId: string;
  moduleName: string;
  recordLabel: string;
  snapshotData: Record<string, unknown>;
  deletedByUid: string;
  deletedByEmail: string;
  deletedAt?: unknown;
}

export type ModuleId =
  | 'dashboard'
  | 'profile'
  | 'letterhead'
  | 'sip'
  | 'communication'
  | 'gallery'
  | 'questions'
  | 'staff'
  | 'students'
  | 'attendance'
  | 'signed_leave'
  | 'marks_entry'
  | 'parent_result'
  | 'calendar'
  | 'alerts'
  | 'activities'
  | 'custom_records'
  | 'minutes'
  | 'support_dev'
  | 'fees'
  | 'library_inventory'
  | 'certificates'
  | 'parent_notifications'
  | 'admissions_transport'
  | 'class_notes'
  | 'approvals'
  | 'developer';

// Module 10 - Private Online Leave Management with E-Signatures
export type LeaveCategory = 'Casual (भैपरी)' | 'Sick (बिरामी)' | 'Festival (पर्व)' | 'Study (अध्ययन)' | 'Other (अन्य)';

export interface SignedLeaveApplication {
  id: string;
  applicantType: 'teacher' | 'student';
  leaveCategory: string;
  applicantName: string;
  applicantRoleLabel: string;
  studentId?: string;
  grade?: string;
  rollNo?: number;
  dateBs: string;
  monthBs: string;
  dayStart: number;
  dayEnd: number;
  daysCount: number;
  reason: string;
  applicantSignature: string;
  applicantSignedAt: string;
  approverSignature?: string;
  approverName?: string;
  approverSignedAt?: string;
  routedToName: string;
  status: 'pending' | 'approved' | 'rejected';
  submittedByUid: string;
  visibility: 'school';
  createdAt?: unknown;
  updatedAt?: unknown;
}

// Module 11 & 12 - Marks Entry, Grade Sheet & Parent Result Portal
export interface StudentMarkEntry {
  studentId: string;
  studentCode: string;
  studentName: string;
  rollNo: number;
  casScore?: number; // 0-100 equivalent % for Class 1-5
  casLevel?: string;
  learningTotal?: number; // Total Learning Achievement count (कुल सिकाइ उपलब्धि)
  learningObtained?: number; // Obtained Learning Achievement count (प्राप्त सिकाइ उपलब्धि)
  casPercentage?: number; // (learningObtained / learningTotal) * 100
  theory?: number; // 0-50 for Class 6-8+
  practical?: number; // 0-50 for Class 6-8+
  total: number;
  gradeLetter: string;
  gpa: number;
}

export interface MarkSheetRecord {
  id: string;
  grade: string;
  subject: string;
  academicYearBs: string;
  term: ExamTerm;
  mode: 'cas' | 'theory_practical';
  entries: Record<string, StudentMarkEntry>;
  assignedTeacherUid: string;
  assignedTeacherEmail: string;
  assignedTeacherName: string;
  isLocked: boolean;
  visibility: 'school';
  createdBy: string;
  createdAt?: unknown;
  updatedAt?: unknown;
}

// Module 13 - Customizable Annual Academic Calendar & Barshikotsav
export interface CalendarMonthConfig {
  id: string;
  monthIndex: number; // 0=Baisakh .. 11=Chaitra
  monthName: string;
  yearBs: string;
  startWeekday: number; // 0=Sun .. 6=Sat
  totalDays: number; // 29..32
  visibility: 'school';
  updatedBy?: string;
  createdAt?: unknown;
  updatedAt?: unknown;
}

export type CalendarEventType =
  | 'holiday'
  | 'exam'
  | 'meeting'
  | 'programme'
  | 'activity'
  | 'festival'
  | 'custom';

export interface CalendarEventItem {
  id: string;
  monthIndex: number;
  day: number;
  yearBs: string;
  title: string;
  eventType: CalendarEventType;
  meetingSubtype?: 'staff' | 'smc' | 'pta' | '';
  illustrationKey?: string;
  customImageUrl?: string;
  color: 'red' | 'navy' | 'emerald' | 'amber';
  notes?: string;
  sourceActivityId?: string;
  createdBy: string;
  visibility: 'school';
  createdAt?: unknown;
  updatedAt?: unknown;
}

export interface BarshikotsavDay {
  id: string;
  dayOrder: number;
  dayLabel: string;
  dateBs: string;
  timeRange: string;
  venue: string;
  programmes: string;
  createdBy: string;
  visibility: 'school';
  createdAt?: unknown;
  updatedAt?: unknown;
}

// Module 15 - Other School Activities & ECA Log
export interface SchoolActivity {
  id: string;
  title: string;
  category: string;
  dateBs: string;
  monthIndex: number;
  day: number;
  venue: string;
  coordinator: string;
  participants: string;
  outcome: string;
  illustrationKey?: string;
  attachmentName?: string;
  attachmentUrl?: string;
  syncToCalendar: boolean;
  createdBy: string;
  visibility: 'school';
  createdAt?: unknown;
  updatedAt?: unknown;
}

// Module 16 - Dynamic Custom Record Builder
export interface CustomTableRecord {
  id: string;
  tableTitle: string;
  description: string;
  columns: string[];
  rows: Array<Record<string, string>>;
  createdBy: string;
  visibility: 'school';
  createdAt?: unknown;
  updatedAt?: unknown;
}

// Module 17 - Digital Meeting Minute Register & Participant E-Signature
export type MinuteBookType = 'staff' | 'smc' | 'pta';

export interface MinuteParticipant {
  id: string;
  name: string;
  role: string;
  signatureDataUrl?: string;
  signedAt?: string;
}

export interface MeetingMinuteRecord {
  id: string;
  bookType: MinuteBookType;
  meetingNo: string;
  dateBs: string;
  timeStr: string;
  chairperson: string;
  agendas: string;
  decisions: string;
  participants: MinuteParticipant[];
  isFinalized: boolean;
  createdBy: string;
  visibility: 'school';
  createdAt?: unknown;
  updatedAt?: unknown;
}

export interface MinuteComment {
  id: string;
  minuteId: string;
  bookType: MinuteBookType;
  senderUid: string;
  senderName: string;
  senderRole: string;
  text: string;
  visibility: 'school';
  createdAt?: unknown;
}

// Module 18 - Support Developer QR Portal
export interface DeveloperSupportConfig {
  qrDataUrl: string;
  esewaId: string;
  displayName: string;
  message: string;
  updatedBy?: string;
  createdAt?: unknown;
  updatedAt?: unknown;
}

export interface SupportContribution {
  id: string;
  supporterName: string;
  schoolName: string;
  amountNpr: number;
  transactionId: string;
  screenshotDataUrl?: string;
  note?: string;
  submittedByUid: string;
  createdAt?: unknown;
}

// Module 19 - Fee & Accounting (शुल्क र हिसाबकिताब)
export type FeePaymentStatus = 'paid' | 'partial' | 'due';
export type FeePaymentMethod = 'cash' | 'esewa' | 'khalti' | 'bank';

export interface FeeRecord {
  id: string;
  receiptNo: string;
  studentName: string;
  grade: string;
  monthBs: string;
  feeType: string;
  totalAmount: number;
  paidAmount: number;
  dueAmount: number;
  status: FeePaymentStatus;
  paymentMethod: FeePaymentMethod;
  paidDateBs: string;
  notes?: string;
  createdBy: string;
  visibility: 'school';
  createdAt?: unknown;
  updatedAt?: unknown;
}

export interface LedgerEntry {
  id: string;
  entryType: 'income' | 'expense';
  dateBs: string;
  category: string;
  particulars: string;
  voucherNo?: string;
  amount: number;
  createdBy: string;
  visibility: 'school';
  createdAt?: unknown;
  updatedAt?: unknown;
}

// Module 20 - Library & Inventory (पुस्तकालय र जिन्सी भण्डार)
export interface LibraryBook {
  id: string;
  bookCode: string;
  title: string;
  author: string;
  category: string;
  totalCopies: number;
  availableCopies: number;
  shelfLocation?: string;
  createdBy: string;
  visibility: 'school';
  createdAt?: unknown;
  updatedAt?: unknown;
}

export interface LibraryLoan {
  id: string;
  bookId: string;
  bookTitle: string;
  borrowerName: string;
  borrowerRole: string;
  issueDateBs: string;
  dueDateBs: string;
  returnDateBs?: string;
  status: 'issued' | 'returned';
  createdBy: string;
  visibility: 'school';
  createdAt?: unknown;
  updatedAt?: unknown;
}

export interface InventoryItem {
  id: string;
  itemCode: string;
  name: string;
  category: string;
  unit: string;
  quantity: number;
  unitValueNpr: number;
  condition: 'good' | 'fair' | 'damaged';
  location: string;
  purchaseDateBs?: string;
  notes?: string;
  createdBy: string;
  visibility: 'school';
  createdAt?: unknown;
  updatedAt?: unknown;
}

// Module 21 - Digital Certificates & TC (प्रमाणपत्र र TC)
export type CertificateType = 'character' | 'transfer' | 'recommendation' | 'appreciation';

export interface IssuedCertificate {
  id: string;
  serialNo: string;
  certType: CertificateType;
  language: 'np' | 'en';
  studentName: string;
  guardianName: string;
  grade: string;
  dobBs?: string;
  rollOrRegNo?: string;
  conduct: string;
  reasonOrAchievement?: string;
  issueDateBs: string;
  createdBy: string;
  visibility: 'school';
  createdAt?: unknown;
  updatedAt?: unknown;
}

// Module 22 - Parent Alerts / SMS & Email Dispatch (अभिभावक सूचना)
export type ParentNoticeCategory = 'absent' | 'exam' | 'result' | 'meeting' | 'general';

export interface ParentNotice {
  id: string;
  category: ParentNoticeCategory;
  targetAudience: string;
  title: string;
  message: string;
  recipientPhone?: string;
  recipientEmail?: string;
  recipientEmails?: string[];
  attachmentDataUrl?: string;
  attachmentName?: string;
  attachmentType?: string;
  dateBs: string;
  sentByName: string;
  createdBy: string;
  visibility: 'school';
  createdAt?: unknown;
  updatedAt?: unknown;
}

// Module 23 - Online Admissions & Bus Routes (भर्ना फारम र बस रुट)
export type AdmissionStatus = 'pending' | 'approved' | 'rejected';

export interface AdmissionApplication {
  id: string;
  studentName: string;
  dobBs: string;
  gender: 'male' | 'female' | 'other';
  applyingGrade: string;
  previousSchool?: string;
  guardianName: string;
  phone: string;
  email?: string;
  address: string;
  notes?: string;
  status: AdmissionStatus;
  submittedByUid: string;
  visibility: 'school';
  createdAt?: unknown;
  updatedAt?: unknown;
}

export interface BusRoute {
  id: string;
  routeCode: string;
  routeName: string;
  vehicleNo: string;
  driverName: string;
  driverPhone: string;
  stopsAndTimes: string;
  monthlyFareNpr: number;
  capacity: number;
  createdBy: string;
  visibility: 'school';
  createdAt?: unknown;
  updatedAt?: unknown;
}

// Module 24 - Class-Wise & Subject-Wise Notes, PDF & Photos (Teacher Upload, Others View-Only)
export type ClassNoteType = 'note' | 'pdf' | 'photo';

export interface ClassNote {
  id: string;
  grade: string;
  subject: string;
  chapter?: string;
  title: string;
  noteType: ClassNoteType;
  noteText: string;
  attachmentName?: string;
  attachmentType?: string;
  attachmentDataUrl?: string;
  externalUrl?: string;
  dateBs: string;
  teacherName: string;
  createdBy: string;
  visibility: 'school';
  createdAt?: unknown;
  updatedAt?: unknown;
}
