import {
  collection,
  deleteDoc,
  doc,
  getDoc,
  getDocs,
  limit,
  orderBy,
  query,
  serverTimestamp,
  setDoc,
  updateDoc,
  where,
  writeBatch,
  type QueryConstraint,
} from 'firebase/firestore';
import type { User } from 'firebase/auth';
import { db, handleFirestoreError, OperationType } from '../firebase';
import {
  BOOTSTRAPPED_ADMIN_EMAIL,
  SCHOOL_ID,
  SCHOOL_NAME,
  SCHOOL_SLOGAN,
  type AcademicYear,
  type Announcement,
  type AttendanceRecord,
  type AuditLog,
  type DirectMessage,
  type ExamResult,
  type Examination,
  type ExpenseRecord,
  type FeeStructure,
  type HomeworkItem,
  type HomeworkSubmission,
  type NotificationItem,
  type ParentRecord,
  type PaymentRecord,
  type RoleInvite,
  type SchoolClass,
  type SchoolSettings,
  type Section,
  type Student,
  type Subject,
  type Teacher,
  type TimetableSlot,
  type UserProfile,
  type UserRole,
} from '../types';
import { triggerBrowserPushNotification } from '../utils/exportAndGrade';

function stripUndefined<T extends Record<string, unknown>>(obj: T): Record<string, unknown> {
  const out: Record<string, unknown> = {};
  for (const [k, v] of Object.entries(obj)) {
    if (v !== undefined) {
      out[k] = v;
    }
  }
  return out;
}

export function makeId(prefix = 'doc'): string {
  const rand = Math.random().toString(36).slice(2, 8);
  return `${prefix}_${Date.now()}_${rand}`;
}

export async function logAuditAction(
  actor: UserProfile,
  action: string,
  targetCollection: string,
  targetId: string,
  details: string
) {
  const logId = makeId('log');
  const path = `audit_logs/${logId}`;
  try {
    await setDoc(doc(db, 'audit_logs', logId), {
      schoolId: SCHOOL_ID,
      actorUid: actor.uid,
      actorEmail: actor.email.slice(0, 160),
      actorRole: actor.role.slice(0, 32),
      action: action.slice(0, 80),
      targetCollection: targetCollection.slice(0, 64),
      targetId: targetId.slice(0, 128),
      details: details.slice(0, 400),
      createdAt: serverTimestamp(),
    });
  } catch (err) {
    handleFirestoreError(err, OperationType.CREATE, path);
  }
}

export async function syncOrCreateUserProfile(firebaseUser: User): Promise<UserProfile> {
  const userRef = doc(db, 'users', firebaseUser.uid);
  const userPath = `users/${firebaseUser.uid}`;
  let existingSnap;
  try {
    existingSnap = await getDoc(userRef);
  } catch (err) {
    handleFirestoreError(err, OperationType.GET, userPath);
  }

  if (existingSnap && existingSnap.exists()) {
    return { id: existingSnap.id, ...(existingSnap.data() as UserProfile) };
  }

  const email = firebaseUser.email || '';
  const isBootstrapAdmin = email.toLowerCase() === BOOTSTRAPPED_ADMIN_EMAIL.toLowerCase();

  let inviteData: RoleInvite | null = null;
  if (!isBootstrapAdmin && email) {
    try {
      const inviteSnap = await getDoc(doc(db, 'role_invites', email));
      if (inviteSnap.exists()) {
        inviteData = inviteSnap.data() as RoleInvite;
      }
    } catch {
      // No invite exists or unreadable; proceed as standard parent account
    }
  }

  const role: UserRole = isBootstrapAdmin ? 'super_admin' : inviteData?.role || 'parent';

  const newUserPayload = stripUndefined({
    uid: firebaseUser.uid,
    email,
    displayName: (firebaseUser.displayName || inviteData?.displayName || email.split('@')[0] || 'User').slice(0, 120),
    role,
    status: 'active',
    preferredLanguage: 'en',
    assignedClassIds: inviteData?.assignedClassIds || [],
    linkedStudentIds: inviteData?.linkedStudentIds || [],
    linkedClassIds: inviteData?.linkedClassIds || [],
    fcmEnabled: false,
    createdAt: serverTimestamp(),
    updatedAt: serverTimestamp(),
  });

  try {
    await setDoc(userRef, newUserPayload);
    const createdSnap = await getDoc(userRef);
    return { id: createdSnap.id, ...(createdSnap.data() as UserProfile) };
  } catch (err) {
    handleFirestoreError(err, OperationType.CREATE, userPath);
  }
}

export async function updateUserLanguage(uid: string, preferredLanguage: 'en' | 'so') {
  const path = `users/${uid}`;
  try {
    await updateDoc(doc(db, 'users', uid), {
      preferredLanguage,
      updatedAt: serverTimestamp(),
    });
  } catch (err) {
    handleFirestoreError(err, OperationType.UPDATE, path);
  }
}

export async function fetchCollectionDocs<T>(
  collectionName: string,
  constraints: QueryConstraint[] = [],
  maxLimit = 100
): Promise<T[]> {
  try {
    const q = query(collection(db, collectionName), ...constraints, limit(maxLimit));
    const snap = await getDocs(q);
    return snap.docs.map((d) => ({ id: d.id, ...(d.data() as T) }));
  } catch (err) {
    handleFirestoreError(err, OperationType.LIST, collectionName);
  }
}

export async function getSchoolSettings(): Promise<SchoolSettings | null> {
  const path = `schools/${SCHOOL_ID}`;
  try {
    const snap = await getDoc(doc(db, 'schools', SCHOOL_ID));
    if (!snap.exists()) return null;
    return { id: snap.id, ...(snap.data() as SchoolSettings) };
  } catch (err) {
    handleFirestoreError(err, OperationType.GET, path);
  }
}

export async function saveSchoolSettings(data: Omit<SchoolSettings, 'id' | 'createdAt' | 'updatedAt'>, isNew: boolean) {
  const path = `schools/${SCHOOL_ID}`;
  try {
    if (isNew) {
      await setDoc(doc(db, 'schools', SCHOOL_ID), {
        ...stripUndefined(data as Record<string, unknown>),
        schoolId: SCHOOL_ID,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
    } else {
      await updateDoc(doc(db, 'schools', SCHOOL_ID), {
        ...stripUndefined(data as Record<string, unknown>),
        updatedAt: serverTimestamp(),
      });
    }
  } catch (err) {
    handleFirestoreError(err, OperationType.WRITE, path);
  }
}

export async function createRecord<T extends Record<string, unknown>>(
  collectionName: string,
  idPrefix: string,
  payload: T,
  customId?: string
): Promise<string> {
  const docId = customId || makeId(idPrefix);
  const path = `${collectionName}/${docId}`;
  try {
    await setDoc(doc(db, collectionName, docId), {
      ...stripUndefined(payload),
      schoolId: SCHOOL_ID,
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });
    return docId;
  } catch (err) {
    handleFirestoreError(err, OperationType.CREATE, path);
  }
}

export async function updateRecord<T extends Record<string, unknown>>(
  collectionName: string,
  docId: string,
  payload: T
) {
  const path = `${collectionName}/${docId}`;
  try {
    await updateDoc(doc(db, collectionName, docId), {
      ...stripUndefined(payload),
      updatedAt: serverTimestamp(),
    });
  } catch (err) {
    handleFirestoreError(err, OperationType.UPDATE, path);
  }
}

export async function deleteRecord(collectionName: string, docId: string) {
  const path = `${collectionName}/${docId}`;
  try {
    await deleteDoc(doc(db, collectionName, docId));
  } catch (err) {
    handleFirestoreError(err, OperationType.DELETE, path);
  }
}

export async function upsertRoleInvite(
  email: string,
  invite: Omit<RoleInvite, 'id' | 'email' | 'createdAt' | 'updatedAt'>
) {
  const cleanEmail = email.trim().toLowerCase();
  const path = `role_invites/${cleanEmail}`;
  try {
    const existing = await getDoc(doc(db, 'role_invites', cleanEmail));
    if (existing.exists()) {
      await updateDoc(doc(db, 'role_invites', cleanEmail), {
        ...stripUndefined(invite as Record<string, unknown>),
        email: cleanEmail,
        updatedAt: serverTimestamp(),
      });
    } else {
      await setDoc(doc(db, 'role_invites', cleanEmail), {
        ...stripUndefined(invite as Record<string, unknown>),
        email: cleanEmail,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
    }
  } catch (err) {
    handleFirestoreError(err, OperationType.WRITE, path);
  }
}

export async function recordAttendanceWithAlert(
  student: Student,
  date: string,
  status: AttendanceRecord['status'],
  remarks: string,
  actor: UserProfile
) {
  const studentId = student.id || '';
  const docId = `att_${studentId}_${date}`;
  const month = date.slice(0, 7);
  const path = `attendance/${docId}`;

  try {
    const batch = writeBatch(db);
    const attRef = doc(db, 'attendance', docId);
    const existingSnap = await getDoc(attRef);

    const basePayload = stripUndefined({
      schoolId: SCHOOL_ID,
      studentId,
      studentName: student.fullName,
      parentUid: student.parentUid || '',
      studentUid: student.studentUid || '',
      classId: student.classId,
      sectionId: student.sectionId || '',
      date,
      month,
      status,
      remarks: remarks.slice(0, 240),
      markedByUid: actor.uid,
      markedByName: actor.displayName,
    });

    if (existingSnap.exists()) {
      batch.update(attRef, {
        ...basePayload,
        updatedAt: serverTimestamp(),
      });
    } else {
      batch.set(attRef, {
        ...basePayload,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
    }

    if (status === 'absent' && student.parentUid) {
      const notifId = makeId('notif_abs');
      batch.set(doc(db, 'notifications', notifId), {
        schoolId: SCHOOL_ID,
        recipientUid: student.parentUid,
        title: `Absence Alert: ${student.fullName}`,
        titleSomali: `Ogeysiis Maqnaansho: ${student.fullName}`,
        message: `${student.fullName} (${student.className || 'Class'}) was marked absent on ${date}.${remarks ? ` Note: ${remarks}` : ''}`,
        messageSomali: `${student.fullName} (${student.className || 'Fasalka'}) wuu ka maqnaa dugsiga taariikhda ${date}.${remarks ? ` Faahfaahin: ${remarks}` : ''}`,
        type: 'absence',
        read: false,
        studentId,
        senderUid: actor.uid,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });

      triggerBrowserPushNotification(
        `Absence Alert: ${student.fullName}`,
        `${student.fullName} was marked absent on ${date}.`
      );
    }

    await batch.commit();
  } catch (err) {
    handleFirestoreError(err, OperationType.WRITE, path);
  }
}

export async function linkParentAccountToStudent(
  student: Student,
  parentEmail: string,
  actor: UserProfile
) {
  const cleanEmail = parentEmail.trim().toLowerCase();
  const studentId = student.id!;
  try {
    // Find existing user by email if registered
    const usersSnap = await getDocs(
      query(collection(db, 'users'), where('email', '==', cleanEmail), limit(1))
    );

    let parentUid = '';
    if (!usersSnap.empty) {
      const parentUserDoc = usersSnap.docs[0];
      const existingData = parentUserDoc.data() as UserProfile;
      parentUid = parentUserDoc.id;
      const mergedStudents = Array.from(new Set([...(existingData.linkedStudentIds || []), studentId])).slice(0, 20);
      const mergedClasses = Array.from(new Set([...(existingData.linkedClassIds || []), student.classId])).slice(0, 20);
      await updateDoc(doc(db, 'users', parentUid), {
        linkedStudentIds: mergedStudents,
        linkedClassIds: mergedClasses,
        updatedAt: serverTimestamp(),
      });
    }

    await updateRecord('students', studentId, {
      parentEmail: cleanEmail,
      parentUid: parentUid || student.parentUid || '',
      guardianUids: parentUid ? Array.from(new Set([...(student.guardianUids || []), parentUid])).slice(0, 5) : student.guardianUids || [],
    });

    // Also update or create role_invite so if parent hasn't signed in yet, they automatically link on first Google sign-in
    const inviteRef = doc(db, 'role_invites', cleanEmail);
    const inviteSnap = await getDoc(inviteRef);
    const prevStudents = inviteSnap.exists() ? ((inviteSnap.data() as RoleInvite).linkedStudentIds || []) : [];
    const prevClasses = inviteSnap.exists() ? ((inviteSnap.data() as RoleInvite).linkedClassIds || []) : [];
    await upsertRoleInvite(cleanEmail, {
      role: inviteSnap.exists() ? ((inviteSnap.data() as RoleInvite).role || 'parent') : 'parent',
      displayName: student.parentName,
      linkedStudentIds: Array.from(new Set([...prevStudents, studentId])).slice(0, 20),
      linkedClassIds: Array.from(new Set([...prevClasses, student.classId])).slice(0, 20),
      createdByUid: actor.uid,
    });

    await logAuditAction(actor, 'LINK_PARENT_STUDENT', 'students', studentId, `Linked parent ${cleanEmail} to ${student.fullName}`);
  } catch (err) {
    handleFirestoreError(err, OperationType.UPDATE, `students/${studentId}`);
  }
}

export async function initializeStarterSchoolData(actor: UserProfile) {
  try {
    const batch = writeBatch(db);
    const yearId = 'ay_2026_2027';

    batch.set(doc(db, 'schools', SCHOOL_ID), {
      schoolId: SCHOOL_ID,
      name: SCHOOL_NAME,
      slogan: SCHOOL_SLOGAN,
      phone: '+252 61 500 0000',
      email: 'info@ikhlaasschool.edu.so',
      address: 'Mogadishu, Somalia',
      currentAcademicYearId: yearId,
      currentAcademicYearName: '2026-2027',
      currentTerm: 'Term 1',
      passMarkPercent: 50,
      defaultLanguage: 'en',
      enablePushAlerts: true,
      enableAbsenceAlerts: true,
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });

    batch.set(doc(db, 'academic_years', yearId), {
      schoolId: SCHOOL_ID,
      name: '2026-2027',
      startDate: '2026-09-01',
      endDate: '2027-06-30',
      currentTerm: 'Term 1',
      isActive: true,
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });

    const starterClasses: Array<{ id: string; name: string; level: SchoolClass['level']; capacity: number }> = [
      { id: 'cls_kg1', name: 'KG 1', level: 'KG', capacity: 30 },
      { id: 'cls_grade1', name: 'Grade 1', level: 'Primary', capacity: 35 },
      { id: 'cls_grade5', name: 'Grade 5', level: 'Intermediate', capacity: 40 },
    ];

    for (const c of starterClasses) {
      batch.set(doc(db, 'classes', c.id), {
        schoolId: SCHOOL_ID,
        name: c.name,
        level: c.level,
        academicYearId: yearId,
        capacity: c.capacity,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
    }

    const starterFees: Array<{ id: string; title: string; level: FeeStructure['level']; reg: number; tuition: number; exam: number }> = [
      { id: 'fee_kg', title: 'Kindergarten Standard Fee', level: 'KG', reg: 25, tuition: 35, exam: 10 },
      { id: 'fee_primary', title: 'Primary School Standard Fee', level: 'Primary', reg: 30, tuition: 45, exam: 15 },
      { id: 'fee_intermediate', title: 'Intermediate Standard Fee', level: 'Intermediate', reg: 35, tuition: 55, exam: 20 },
    ];

    for (const f of starterFees) {
      batch.set(doc(db, 'fee_structures', f.id), {
        schoolId: SCHOOL_ID,
        title: f.title,
        level: f.level,
        registrationFee: f.reg,
        monthlyTuitionFee: f.tuition,
        examFee: f.exam,
        otherFees: 0,
        academicYearId: yearId,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
    }

    batch.set(doc(db, 'announcements', 'ann_welcome'), {
      schoolId: SCHOOL_ID,
      title: 'Welcome to 2026-2027 Academic Year',
      titleSomali: 'Ku Soo Dhawoow Sannad-Dugsiyeedka 2026-2027',
      body: 'Ikhlaas Primary, Intermediate & KG School welcomes all students, parents, and teachers. Learn more, Grow more.',
      bodySomali: 'Dugsiga Hoose, Dhexe iyo Xanaanada ee Ikhlaas wuxuu soo dhaweynayaa dhammaan ardayda, waalidiinta, iyo macallimiinta.',
      priority: 'important',
      targetAudience: 'all',
      authorUid: actor.uid,
      authorName: actor.displayName,
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });

    await batch.commit();
    await logAuditAction(actor, 'INITIALIZE_SCHOOL', 'schools', SCHOOL_ID, 'Initialized starter academic year, classes, fee structures, and welcome announcement.');
  } catch (err) {
    handleFirestoreError(err, OperationType.WRITE, `schools/${SCHOOL_ID}`);
  }
}

export const COLLECTIONS = {
  users: 'users',
  role_invites: 'role_invites',
  students: 'students',
  parents: 'parents',
  teachers: 'teachers',
  classes: 'classes',
  sections: 'sections',
  subjects: 'subjects',
  attendance: 'attendance',
  examinations: 'examinations',
  results: 'results',
  homework: 'homework',
  submissions: 'submissions',
  fee_structures: 'fee_structures',
  payments: 'payments',
  expenses: 'expenses',
  announcements: 'announcements',
  notifications: 'notifications',
  messages: 'messages',
  academic_years: 'academic_years',
  timetables: 'timetables',
  audit_logs: 'audit_logs',
} as const;

export async function getUserScopedList<T>(
  collectionName: string,
  extraConstraints: QueryConstraint[] = [],
  maxLimit = 100
): Promise<T[]> {
  return fetchCollectionDocs<T>(
    collectionName,
    [where('schoolId', '==', SCHOOL_ID), ...extraConstraints],
    maxLimit
  );
}

export type {
  AcademicYear,
  Announcement,
  AttendanceRecord,
  AuditLog,
  DirectMessage,
  ExamResult,
  Examination,
  ExpenseRecord,
  FeeStructure,
  HomeworkItem,
  HomeworkSubmission,
  NotificationItem,
  ParentRecord,
  PaymentRecord,
  RoleInvite,
  SchoolClass,
  Section,
  Student,
  Subject,
  Teacher,
  TimetableSlot,
};
