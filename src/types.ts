export type Language = 'en' | 'so';

export type UserRole =
  | 'super_admin'
  | 'school_admin'
  | 'principal'
  | 'teacher'
  | 'accountant'
  | 'receptionist'
  | 'parent'
  | 'student';

export type SchoolLevel = 'KG' | 'Primary' | 'Intermediate';

export type AttendanceStatus = 'present' | 'absent' | 'late' | 'excused';

export type StudentStatus = 'active' | 'transferred' | 'graduated' | 'inactive';

export type PaymentMethod = 'cash' | 'mobile_money';

export type VerificationStatus = 'verified' | 'pending_verification' | 'rejected';

export const SCHOOL_ID = 'ikhlaas-main';
export const SCHOOL_NAME = 'IKHLAAS PRIMARY, INTERMEDIATE & KG SCHOOL';
export const SCHOOL_SLOGAN = 'Learn more, Grow more.';
export const SCHOOL_LOGO_PATH = '/assets/aistudio/FB_IMG_1797253131549_697ac728.jpg';
export const CLASSROOM_IMAGE_PATH = '/src/assets/images/ikhlaas_classroom_learning_1797253802541.jpg';
export const BOOTSTRAPPED_ADMIN_EMAIL = 'xamseabdi737@gmail.com';

// Blueprint-synchronized validation constants
export const VALIDATION_LIMITS = {
  idPattern: /^[a-zA-Z0-9_-]+$/,
  studentCodePattern: /^[a-zA-Z0-9_-]+$/,
  datePattern: /^\d{4}-\d{2}-\d{2}$/,
  monthPattern: /^\d{4}-\d{2}$/,
  maxNameLength: 140,
  maxTitleLength: 180,
  maxDescriptionLength: 1500,
  maxRemarksLength: 500,
  maxNotesLength: 300,
  maxPhoneLength: 40,
  maxEmailLength: 160,
  maxAddressLength: 240,
} as const;

export interface SchoolSettings {
  id?: string;
  schoolId: string;
  name: string;
  slogan: string;
  phone?: string;
  email?: string;
  address?: string;
  currentAcademicYearId?: string;
  currentAcademicYearName?: string;
  currentTerm?: string;
  passMarkPercent: number;
  defaultLanguage: Language;
  enablePushAlerts?: boolean;
  enableAbsenceAlerts?: boolean;
  createdAt?: unknown;
  updatedAt?: unknown;
}

export interface UserProfile {
  id?: string;
  uid: string;
  email: string;
  displayName: string;
  role: UserRole;
  status: 'active' | 'suspended' | 'pending';
  phone?: string;
  preferredLanguage: Language;
  assignedClassIds?: string[];
  linkedStudentIds?: string[];
  linkedClassIds?: string[];
  teacherId?: string;
  parentId?: string;
  studentId?: string;
  fcmEnabled?: boolean;
  createdAt?: unknown;
  updatedAt?: unknown;
}

export interface RoleInvite {
  id?: string;
  email: string;
  role: UserRole;
  displayName?: string;
  assignedClassIds?: string[];
  linkedStudentIds?: string[];
  linkedClassIds?: string[];
  createdByUid: string;
  createdAt?: unknown;
  updatedAt?: unknown;
}

export interface Student {
  id?: string;
  schoolId: string;
  studentCode: string;
  fullName: string;
  gender: 'male' | 'female';
  dob: string;
  classId: string;
  className?: string;
  sectionId?: string;
  sectionName?: string;
  level: SchoolLevel;
  academicYearId?: string;
  parentId?: string;
  parentUid?: string;
  guardianUids?: string[];
  studentUid?: string;
  parentName: string;
  parentPhone: string;
  parentEmail?: string;
  address?: string;
  admissionDate: string;
  previousSchool?: string;
  status: StudentStatus;
  photoUrl?: string;
  scholarshipPercent?: number;
  discountAmount?: number;
  transferNote?: string;
  createdAt?: unknown;
  updatedAt?: unknown;
}

export interface ParentRecord {
  id?: string;
  schoolId: string;
  uid?: string;
  fullName: string;
  phone: string;
  email?: string;
  address?: string;
  relationship?: string;
  linkedStudentIds?: string[];
  createdAt?: unknown;
  updatedAt?: unknown;
}

export interface Teacher {
  id?: string;
  schoolId: string;
  uid?: string;
  fullName: string;
  email: string;
  phone: string;
  qualifications?: string;
  assignedClassIds?: string[];
  assignedSubjectIds?: string[];
  scheduleSummary?: string;
  attendanceDaysPresent?: number;
  attendanceDaysTotal?: number;
  performanceNotes?: string;
  status: 'active' | 'on_leave' | 'inactive';
  createdAt?: unknown;
  updatedAt?: unknown;
}

export interface SchoolClass {
  id?: string;
  schoolId: string;
  name: string;
  level: SchoolLevel;
  academicYearId?: string;
  homeroomTeacherUid?: string;
  homeroomTeacherName?: string;
  capacity: number;
  createdAt?: unknown;
  updatedAt?: unknown;
}

export interface Section {
  id?: string;
  schoolId: string;
  classId: string;
  name: string;
  roomNumber?: string;
  createdAt?: unknown;
  updatedAt?: unknown;
}

export interface Subject {
  id?: string;
  schoolId: string;
  name: string;
  nameSomali?: string;
  code: string;
  level: SchoolLevel;
  classId: string;
  teacherUid?: string;
  teacherName?: string;
  createdAt?: unknown;
  updatedAt?: unknown;
}

export interface AttendanceRecord {
  id?: string;
  schoolId: string;
  studentId: string;
  studentName: string;
  parentUid?: string;
  studentUid?: string;
  classId: string;
  sectionId?: string;
  date: string;
  month: string;
  status: AttendanceStatus;
  remarks?: string;
  markedByUid: string;
  markedByName?: string;
  createdAt?: unknown;
  updatedAt?: unknown;
}

export interface Examination {
  id?: string;
  schoolId: string;
  title: string;
  type: 'continuous' | 'midterm' | 'final';
  academicYearId?: string;
  term: string;
  classId: string;
  className?: string;
  maxScore: number;
  passMark: number;
  examDate?: string;
  published: boolean;
  createdByUid: string;
  createdAt?: unknown;
  updatedAt?: unknown;
}

export interface ExamResult {
  id?: string;
  schoolId: string;
  examId: string;
  examTitle?: string;
  term?: string;
  studentId: string;
  studentName: string;
  parentUid?: string;
  studentUid?: string;
  classId: string;
  subjectId: string;
  subjectName: string;
  continuousScore?: number;
  midtermScore?: number;
  finalScore?: number;
  totalScore: number;
  maxScore: number;
  percentage: number;
  grade: string;
  passed: boolean;
  teacherRemarks?: string;
  published: boolean;
  enteredByUid: string;
  createdAt?: unknown;
  updatedAt?: unknown;
}

export interface HomeworkItem {
  id?: string;
  schoolId: string;
  title: string;
  description: string;
  classId: string;
  className?: string;
  subjectId?: string;
  subjectName: string;
  teacherUid: string;
  teacherName: string;
  dueDate: string;
  attachmentUrl?: string;
  attachmentName?: string;
  kind: 'homework' | 'material';
  createdAt?: unknown;
  updatedAt?: unknown;
}

export interface HomeworkSubmission {
  id?: string;
  schoolId: string;
  homeworkId: string;
  studentId: string;
  studentName: string;
  parentUid?: string;
  studentUid?: string;
  classId: string;
  submissionText: string;
  attachmentUrl?: string;
  grade?: string;
  feedback?: string;
  status: 'submitted' | 'reviewed';
  createdAt?: unknown;
  updatedAt?: unknown;
}

export interface FeeStructure {
  id?: string;
  schoolId: string;
  title: string;
  level: SchoolLevel | 'All';
  registrationFee: number;
  monthlyTuitionFee: number;
  examFee: number;
  otherFees: number;
  academicYearId?: string;
  createdAt?: unknown;
  updatedAt?: unknown;
}

export interface PaymentRecord {
  id?: string;
  schoolId: string;
  receiptNumber: string;
  studentId: string;
  studentName: string;
  parentUid?: string;
  classId?: string;
  feeType: 'registration' | 'tuition' | 'exam' | 'other';
  amountDue: number;
  discount: number;
  amountPaid: number;
  balance: number;
  paymentMethod: PaymentMethod;
  mobileMoneyProvider?: string;
  mobileMoneyRef?: string;
  verificationStatus: VerificationStatus;
  month?: string;
  notes?: string;
  recordedByUid: string;
  verifiedByUid?: string;
  createdAt?: unknown;
  updatedAt?: unknown;
}

export interface ExpenseRecord {
  id?: string;
  schoolId: string;
  title: string;
  category: string;
  amount: number;
  date: string;
  vendor?: string;
  notes?: string;
  recordedByUid: string;
  createdAt?: unknown;
  updatedAt?: unknown;
}

export interface Announcement {
  id?: string;
  schoolId: string;
  title: string;
  titleSomali?: string;
  body: string;
  bodySomali?: string;
  priority: 'normal' | 'important' | 'emergency';
  targetAudience: 'all' | 'parents' | 'teachers' | 'students';
  authorUid: string;
  authorName: string;
  createdAt?: unknown;
  updatedAt?: unknown;
}

export interface NotificationItem {
  id?: string;
  schoolId: string;
  recipientUid: string;
  title: string;
  titleSomali?: string;
  message: string;
  messageSomali?: string;
  type: 'absence' | 'exam' | 'fee' | 'payment' | 'announcement' | 'homework' | 'message';
  read: boolean;
  studentId?: string;
  senderUid: string;
  createdAt?: unknown;
  updatedAt?: unknown;
}

export interface DirectMessage {
  id?: string;
  schoolId: string;
  senderUid: string;
  senderName: string;
  senderRole: string;
  recipientUid: string;
  recipientName: string;
  studentId?: string;
  studentName?: string;
  body: string;
  read: boolean;
  createdAt?: unknown;
  updatedAt?: unknown;
}

export interface AcademicYear {
  id?: string;
  schoolId: string;
  name: string;
  startDate: string;
  endDate: string;
  currentTerm: string;
  isActive: boolean;
  createdAt?: unknown;
  updatedAt?: unknown;
}

export interface TimetableSlot {
  id?: string;
  schoolId: string;
  classId: string;
  className?: string;
  dayOfWeek: 'Saturday' | 'Sunday' | 'Monday' | 'Tuesday' | 'Wednesday' | 'Thursday';
  period: number;
  startTime: string;
  endTime: string;
  subjectName: string;
  teacherName: string;
  room?: string;
  createdAt?: unknown;
  updatedAt?: unknown;
}

export interface AuditLog {
  id?: string;
  schoolId: string;
  actorUid: string;
  actorEmail: string;
  actorRole: string;
  action: string;
  targetCollection: string;
  targetId: string;
  details: string;
  createdAt?: unknown;
}
