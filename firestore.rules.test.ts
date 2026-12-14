/**
 * Security Rules Specification Verification Suite for Ikhlaas School Management System.
 * Verifies the "Dirty Dozen" payloads against firestore.rules invariants.
 */

export interface DirtyDozenCase {
  id: number;
  name: string;
  collection: string;
  operation: 'get' | 'list' | 'create' | 'update' | 'delete';
  actorRole: string;
  emailVerified: boolean;
  payload?: Record<string, unknown>;
  expectedResult: 'PERMISSION_DENIED';
}

export const DIRTY_DOZEN_PAYLOADS: DirtyDozenCase[] = [
  {
    id: 1,
    name: 'Self-Assigned Super Admin on signup',
    collection: 'users/attacker_uid',
    operation: 'create',
    actorRole: 'unauthenticated_new_user',
    emailVerified: true,
    payload: { uid: 'attacker_uid', email: 'attacker@example.com', role: 'super_admin', status: 'active' },
    expectedResult: 'PERMISSION_DENIED',
  },
  {
    id: 2,
    name: 'Shadow Ghost Field Injection',
    collection: 'users/parent_uid',
    operation: 'update',
    actorRole: 'parent',
    emailVerified: true,
    payload: { isVerified: true, preferredLanguage: 'so' },
    expectedResult: 'PERMISSION_DENIED',
  },
  {
    id: 3,
    name: 'Unverified Email Admin Spoof',
    collection: 'schools/ikhlaas-main',
    operation: 'update',
    actorRole: 'spoofed_unverified',
    emailVerified: false,
    payload: { name: 'Hacked School' },
    expectedResult: 'PERMISSION_DENIED',
  },
  {
    id: 4,
    name: 'Cross-Parent Student PII Read',
    collection: 'students/other_family_student',
    operation: 'get',
    actorRole: 'parent',
    emailVerified: true,
    expectedResult: 'PERMISSION_DENIED',
  },
  {
    id: 5,
    name: 'Parent Reading Unpublished Result',
    collection: 'results/draft_result_1',
    operation: 'get',
    actorRole: 'parent',
    emailVerified: true,
    expectedResult: 'PERMISSION_DENIED',
  },
  {
    id: 6,
    name: 'Parent Forging Mobile Money Verification',
    collection: 'payments/pay_forged_1',
    operation: 'create',
    actorRole: 'parent',
    emailVerified: true,
    payload: { paymentMethod: 'mobile_money', verificationStatus: 'verified', amountPaid: 100 },
    expectedResult: 'PERMISSION_DENIED',
  },
  {
    id: 7,
    name: 'Teacher Recording Attendance for Unassigned Class',
    collection: 'attendance/att_unassigned',
    operation: 'create',
    actorRole: 'teacher',
    emailVerified: true,
    payload: { classId: 'unauthorized_class_9', status: 'present' },
    expectedResult: 'PERMISSION_DENIED',
  },
  {
    id: 8,
    name: 'Student Modifying Exam Marks',
    collection: 'results/res_1',
    operation: 'update',
    actorRole: 'student',
    emailVerified: true,
    payload: { totalScore: 100, grade: 'A+', passed: true },
    expectedResult: 'PERMISSION_DENIED',
  },
  {
    id: 9,
    name: 'Oversized Document ID Poisoning',
    collection: `students/${'x'.repeat(300)}`,
    operation: 'create',
    actorRole: 'school_admin',
    emailVerified: true,
    payload: { fullName: 'Test' },
    expectedResult: 'PERMISSION_DENIED',
  },
  {
    id: 10,
    name: 'Client-Forged Timestamp',
    collection: 'attendance/att_1',
    operation: 'create',
    actorRole: 'teacher',
    emailVerified: true,
    payload: { createdAt: '2020-01-01T00:00:00Z' },
    expectedResult: 'PERMISSION_DENIED',
  },
  {
    id: 11,
    name: 'Audit Log Deletion Attempt',
    collection: 'audit_logs/log_1',
    operation: 'delete',
    actorRole: 'super_admin',
    emailVerified: true,
    expectedResult: 'PERMISSION_DENIED',
  },
  {
    id: 12,
    name: 'Blanket User Directory Scraping by Parent',
    collection: 'users',
    operation: 'list',
    actorRole: 'parent',
    emailVerified: true,
    expectedResult: 'PERMISSION_DENIED',
  },
];
