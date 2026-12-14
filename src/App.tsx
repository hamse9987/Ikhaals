import React, { useCallback, useEffect, useMemo, useState } from 'react';
import { onAuthStateChanged, type User } from 'firebase/auth';
import { where } from 'firebase/firestore';
import {
  BarChart3,
  Bell,
  BookOpen,
  CalendarCheck,
  CreditCard,
  Globe,
  GraduationCap,
  LayoutDashboard,
  LogOut,
  Megaphone,
  Menu,
  MessageSquare,
  Settings,
  Shield,
  Users,
  X,
} from 'lucide-react';
import { auth, logoutUser, signInWithGoogle, testConnection } from './firebase';
import {
  SCHOOL_ID,
  SCHOOL_LOGO_PATH,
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
  type Language,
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
} from './types';
import { ROLE_LABELS, t } from './i18n';
import {
  COLLECTIONS,
  fetchCollectionDocs,
  getSchoolSettings,
  getUserScopedList,
  initializeStarterSchoolData,
  syncOrCreateUserProfile,
  updateUserLanguage,
} from './services/firestoreService';
import { PublicLanding } from './components/PublicLanding';
import { AdminDashboard } from './components/AdminDashboard';
import { StudentsModule } from './components/StudentsModule';
import { AcademicsModule } from './components/AcademicsModule';
import { AttendanceModule } from './components/AttendanceModule';
import { ExamsResultsModule } from './components/ExamsResultsModule';
import { HomeworkModule } from './components/HomeworkModule';
import { FinanceModule } from './components/FinanceModule';
import { ParentPortal } from './components/ParentPortal';
import { StudentPortal } from './components/StudentPortal';
import { CommsAndSettingsModule } from './components/CommsAndSettingsModule';
import { OfflineIndicator, PWAInstallButton } from './components/PWAControls';

export default function App() {
  const [authReady, setAuthReady] = useState(false);
  const [firebaseUser, setFirebaseUser] = useState<User | null>(null);
  const [currentUser, setCurrentUser] = useState<UserProfile | null>(null);
  const [previewRole, setPreviewRole] = useState<UserRole | null>(null);
  const [signingIn, setSigningIn] = useState(false);
  const [authError, setAuthError] = useState<string | null>(null);

  const [lang, setLang] = useState<Language>('en');
  const [activeTab, setActiveTab] = useState<string>('dashboard');
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);
  const [loadingData, setLoadingData] = useState(false);
  const [initializingStarter, setInitializingStarter] = useState(false);

  // Live Firestore collections state
  const [schoolSettings, setSchoolSettings] = useState<SchoolSettings | null>(null);
  const [students, setStudents] = useState<Student[]>([]);
  const [parents, setParents] = useState<ParentRecord[]>([]);
  const [teachers, setTeachers] = useState<Teacher[]>([]);
  const [classes, setClasses] = useState<SchoolClass[]>([]);
  const [sections, setSections] = useState<Section[]>([]);
  const [subjects, setSubjects] = useState<Subject[]>([]);
  const [attendance, setAttendance] = useState<AttendanceRecord[]>([]);
  const [examinations, setExaminations] = useState<Examination[]>([]);
  const [results, setResults] = useState<ExamResult[]>([]);
  const [homework, setHomework] = useState<HomeworkItem[]>([]);
  const [submissions, setSubmissions] = useState<HomeworkSubmission[]>([]);
  const [feeStructures, setFeeStructures] = useState<FeeStructure[]>([]);
  const [payments, setPayments] = useState<PaymentRecord[]>([]);
  const [expenses, setExpenses] = useState<ExpenseRecord[]>([]);
  const [announcements, setAnnouncements] = useState<Announcement[]>([]);
  const [notifications, setNotifications] = useState<NotificationItem[]>([]);
  const [messages, setMessages] = useState<DirectMessage[]>([]);
  const [academicYears, setAcademicYears] = useState<AcademicYear[]>([]);
  const [timetables, setTimetables] = useState<TimetableSlot[]>([]);
  const [usersList, setUsersList] = useState<UserProfile[]>([]);
  const [roleInvites, setRoleInvites] = useState<RoleInvite[]>([]);
  const [auditLogs, setAuditLogs] = useState<AuditLog[]>([]);

  useEffect(() => {
    testConnection();
    const unsub = onAuthStateChanged(auth, async (user) => {
      setFirebaseUser(user);
      if (user) {
        try {
          const profile = await syncOrCreateUserProfile(user);
          setCurrentUser(profile);
          setLang(profile.preferredLanguage || 'en');
          if (profile.role === 'parent') setActiveTab('parentPortal');
          else if (profile.role === 'student') setActiveTab('studentPortal');
          else if (profile.role === 'accountant') setActiveTab('finance');
          else if (profile.role === 'teacher') setActiveTab('attendance');
          else setActiveTab('dashboard');
        } catch (err) {
          setAuthError(err instanceof Error ? err.message : 'Unable to load user profile.');
        }
      } else {
        setCurrentUser(null);
        setPreviewRole(null);
      }
      setAuthReady(true);
    });
    return unsub;
  }, []);

  const loadWorkspaceData = useCallback(async () => {
    if (!currentUser) return;
    setLoadingData(true);
    try {
      const role = currentUser.role;
      const uid = currentUser.uid;
      const isAdmin = ['super_admin', 'school_admin', 'principal'].includes(role);
      const isReception = role === 'receptionist';
      const isAccountant = role === 'accountant';
      const isTeacher = role === 'teacher';
      const isParent = role === 'parent';
      const isStudent = role === 'student';

      const [settingsDoc, clsList, yrList, ttList, annList, notifList, tchList, sentMsgs, recvMsgs] =
        await Promise.all([
          getSchoolSettings(),
          getUserScopedList<SchoolClass>(COLLECTIONS.classes),
          getUserScopedList<AcademicYear>(COLLECTIONS.academic_years),
          getUserScopedList<TimetableSlot>(COLLECTIONS.timetables, [], 200),
          getUserScopedList<Announcement>(COLLECTIONS.announcements),
          getUserScopedList<NotificationItem>(COLLECTIONS.notifications, [where('recipientUid', '==', uid)]),
          getUserScopedList<Teacher>(COLLECTIONS.teachers),
          getUserScopedList<DirectMessage>(COLLECTIONS.messages, [where('senderUid', '==', uid)]),
          getUserScopedList<DirectMessage>(COLLECTIONS.messages, [where('recipientUid', '==', uid)]),
        ]);

      setSchoolSettings(settingsDoc);
      setClasses(clsList);
      setAcademicYears(yrList);
      setTimetables(ttList);
      setAnnouncements(annList);
      setNotifications(notifList);
      setTeachers(tchList);

      const mergedMsgs = [...sentMsgs, ...recvMsgs].filter(
        (msg, idx, arr) => arr.findIndex((m) => m.id === msg.id) === idx
      );
      setMessages(mergedMsgs);

      if (isAdmin || isReception) {
        const [stuList, parList, secList, subList, attList, fsList, payList, usrList] = await Promise.all([
          getUserScopedList<Student>(COLLECTIONS.students, [], 200),
          getUserScopedList<ParentRecord>(COLLECTIONS.parents),
          getUserScopedList<Section>(COLLECTIONS.sections),
          getUserScopedList<Subject>(COLLECTIONS.subjects),
          getUserScopedList<AttendanceRecord>(COLLECTIONS.attendance, [], 200),
          getUserScopedList<FeeStructure>(COLLECTIONS.fee_structures),
          getUserScopedList<PaymentRecord>(COLLECTIONS.payments, [], 200),
          fetchCollectionDocs<UserProfile>(COLLECTIONS.users, [], 150),
        ]);
        setStudents(stuList);
        setParents(parList);
        setSections(secList);
        setSubjects(subList);
        setAttendance(attList);
        setFeeStructures(fsList);
        setPayments(payList);
        setUsersList(usrList);
      }

      if (isAdmin) {
        const [exList, resList, hwList, subMList, expList, invList, logList] = await Promise.all([
          getUserScopedList<Examination>(COLLECTIONS.examinations),
          getUserScopedList<ExamResult>(COLLECTIONS.results, [], 300),
          getUserScopedList<HomeworkItem>(COLLECTIONS.homework),
          getUserScopedList<HomeworkSubmission>(COLLECTIONS.submissions),
          getUserScopedList<ExpenseRecord>(COLLECTIONS.expenses),
          fetchCollectionDocs<RoleInvite>(COLLECTIONS.role_invites, [], 100),
          getUserScopedList<AuditLog>(COLLECTIONS.audit_logs, [], 100),
        ]);
        setExaminations(exList);
        setResults(resList);
        setHomework(hwList);
        setSubmissions(subMList);
        setExpenses(expList);
        setRoleInvites(invList);
        setAuditLogs(logList);
      } else if (isAccountant) {
        const [stuList, parList, fsList, payList, expList] = await Promise.all([
          getUserScopedList<Student>(COLLECTIONS.students, [], 200),
          getUserScopedList<ParentRecord>(COLLECTIONS.parents),
          getUserScopedList<FeeStructure>(COLLECTIONS.fee_structures),
          getUserScopedList<PaymentRecord>(COLLECTIONS.payments, [], 200),
          getUserScopedList<ExpenseRecord>(COLLECTIONS.expenses),
        ]);
        setStudents(stuList);
        setParents(parList);
        setFeeStructures(fsList);
        setPayments(payList);
        setExpenses(expList);
      } else if (isTeacher) {
        const [secList, subList, exList] = await Promise.all([
          getUserScopedList<Section>(COLLECTIONS.sections),
          getUserScopedList<Subject>(COLLECTIONS.subjects),
          getUserScopedList<Examination>(COLLECTIONS.examinations),
        ]);
        setSections(secList);
        setSubjects(subList);
        setExaminations(exList);

        const assigned = (currentUser.assignedClassIds || []).slice(0, 10);
        if (assigned.length > 0) {
          const [stuList, attList, resList, hwList, subMList] = await Promise.all([
            getUserScopedList<Student>(COLLECTIONS.students, [where('classId', 'in', assigned)], 200),
            getUserScopedList<AttendanceRecord>(COLLECTIONS.attendance, [where('classId', 'in', assigned)], 200),
            getUserScopedList<ExamResult>(COLLECTIONS.results, [where('classId', 'in', assigned)], 200),
            getUserScopedList<HomeworkItem>(COLLECTIONS.homework, [where('classId', 'in', assigned)]),
            getUserScopedList<HomeworkSubmission>(COLLECTIONS.submissions, [where('classId', 'in', assigned)]),
          ]);
          setStudents(stuList);
          setAttendance(attList);
          setResults(resList);
          setHomework(hwList);
          setSubmissions(subMList);
        }
      } else if (isParent) {
        const [stuList, attList, resList, payList, fsList] = await Promise.all([
          getUserScopedList<Student>(COLLECTIONS.students, [where('parentUid', '==', uid)]),
          getUserScopedList<AttendanceRecord>(COLLECTIONS.attendance, [where('parentUid', '==', uid)]),
          getUserScopedList<ExamResult>(COLLECTIONS.results, [where('parentUid', '==', uid), where('published', '==', true)]),
          getUserScopedList<PaymentRecord>(COLLECTIONS.payments, [where('parentUid', '==', uid)]),
          getUserScopedList<FeeStructure>(COLLECTIONS.fee_structures),
        ]);
        setStudents(stuList);
        setAttendance(attList);
        setResults(resList);
        setPayments(payList);
        setFeeStructures(fsList);

        const linkedClasses = Array.from(
          new Set([...(currentUser.linkedClassIds || []), ...stuList.map((s) => s.classId)])
        ).slice(0, 10);
        if (linkedClasses.length > 0) {
          const hwList = await getUserScopedList<HomeworkItem>(COLLECTIONS.homework, [where('classId', 'in', linkedClasses)]);
          setHomework(hwList);
        }
      } else if (isStudent) {
        const [stuList, attList, resList] = await Promise.all([
          getUserScopedList<Student>(COLLECTIONS.students, [where('studentUid', '==', uid)]),
          getUserScopedList<AttendanceRecord>(COLLECTIONS.attendance, [where('studentUid', '==', uid)]),
          getUserScopedList<ExamResult>(COLLECTIONS.results, [where('studentUid', '==', uid), where('published', '==', true)]),
        ]);
        setStudents(stuList);
        setAttendance(attList);
        setResults(resList);

        const linkedClasses = Array.from(
          new Set([...(currentUser.linkedClassIds || []), ...stuList.map((s) => s.classId)])
        ).slice(0, 10);
        if (linkedClasses.length > 0) {
          const hwList = await getUserScopedList<HomeworkItem>(COLLECTIONS.homework, [where('classId', 'in', linkedClasses)]);
          setHomework(hwList);
        }
      }
    } finally {
      setLoadingData(false);
    }
  }, [currentUser]);

  useEffect(() => {
    if (authReady && currentUser) {
      loadWorkspaceData();
    }
  }, [authReady, currentUser, loadWorkspaceData]);

  const handleSignIn = async () => {
    setSigningIn(true);
    setAuthError(null);
    try {
      await signInWithGoogle();
    } catch (err) {
      setAuthError(err instanceof Error ? err.message : 'Google Sign-In could not be completed.');
    } finally {
      setSigningIn(false);
    }
  };

  const handleToggleLanguage = async () => {
    const next: Language = lang === 'en' ? 'so' : 'en';
    setLang(next);
    if (currentUser) {
      await updateUserLanguage(currentUser.uid, next);
    }
  };

  const handleInitializeStarter = async () => {
    if (!currentUser) return;
    setInitializingStarter(true);
    try {
      await initializeStarterSchoolData(currentUser);
      await loadWorkspaceData();
    } finally {
      setInitializingStarter(false);
    }
  };

  const effectiveRole: UserRole = previewRole || currentUser?.role || 'parent';

  const navItems = useMemo(() => {
    const items: Array<{ id: string; label: string; icon: React.ComponentType<{ className?: string }> }> = [];

    if (['super_admin', 'school_admin', 'principal', 'receptionist'].includes(effectiveRole)) {
      items.push({ id: 'dashboard', label: t(lang, 'dashboard'), icon: LayoutDashboard });
      items.push({ id: 'students', label: t(lang, 'students'), icon: Users });
      items.push({ id: 'academics', label: t(lang, 'academics'), icon: GraduationCap });
      items.push({ id: 'attendance', label: t(lang, 'attendance'), icon: CalendarCheck });
      if (effectiveRole !== 'receptionist') {
        items.push({ id: 'exams', label: t(lang, 'exams'), icon: BarChart3 });
        items.push({ id: 'homework', label: t(lang, 'homework'), icon: BookOpen });
      }
      items.push({ id: 'finance', label: t(lang, 'finance'), icon: CreditCard });
      items.push({ id: 'announcements', label: t(lang, 'announcements'), icon: Megaphone });
      items.push({ id: 'messages', label: t(lang, 'messages'), icon: MessageSquare });
      items.push({ id: 'reports', label: t(lang, 'reports'), icon: BarChart3 });
      if (effectiveRole !== 'receptionist') {
        items.push({ id: 'users', label: t(lang, 'users'), icon: Shield });
        items.push({ id: 'auditLogs', label: t(lang, 'auditLogs'), icon: Shield });
        items.push({ id: 'settings', label: t(lang, 'settings'), icon: Settings });
      }
    } else if (effectiveRole === 'teacher') {
      items.push({ id: 'attendance', label: t(lang, 'attendance'), icon: CalendarCheck });
      items.push({ id: 'exams', label: t(lang, 'exams'), icon: GraduationCap });
      items.push({ id: 'homework', label: t(lang, 'homework'), icon: BookOpen });
      items.push({ id: 'students', label: t(lang, 'students'), icon: Users });
      items.push({ id: 'academics', label: t(lang, 'academics'), icon: BookOpen });
      items.push({ id: 'announcements', label: t(lang, 'announcements'), icon: Megaphone });
      items.push({ id: 'messages', label: t(lang, 'messages'), icon: MessageSquare });
    } else if (effectiveRole === 'accountant') {
      items.push({ id: 'finance', label: t(lang, 'finance'), icon: CreditCard });
      items.push({ id: 'students', label: t(lang, 'students'), icon: Users });
      items.push({ id: 'reports', label: t(lang, 'reports'), icon: BarChart3 });
      items.push({ id: 'announcements', label: t(lang, 'announcements'), icon: Megaphone });
    } else if (effectiveRole === 'parent') {
      items.push({ id: 'parentPortal', label: t(lang, 'parentPortal'), icon: Users });
      items.push({ id: 'notifications', label: t(lang, 'notifications'), icon: Bell });
      items.push({ id: 'announcements', label: t(lang, 'announcements'), icon: Megaphone });
    } else if (effectiveRole === 'student') {
      items.push({ id: 'studentPortal', label: t(lang, 'studentPortal'), icon: GraduationCap });
      items.push({ id: 'homework', label: t(lang, 'homework'), icon: BookOpen });
      items.push({ id: 'announcements', label: t(lang, 'announcements'), icon: Megaphone });
    }

    if (!items.some((i) => i.id === 'notifications')) {
      items.push({ id: 'notifications', label: t(lang, 'notifications'), icon: Bell });
    }
    return items;
  }, [effectiveRole, lang]);

  const unreadNotifications = notifications.filter((n) => !n.read).length;

  if (!authReady) {
    return (
      <div className="flex min-h-screen flex-col items-center justify-center bg-white">
        <img
          src={SCHOOL_LOGO_PATH}
          alt={SCHOOL_NAME}
          className="h-16 w-16 rounded-full border border-slate-200 object-cover"
        />
        <p className="mt-4 font-display text-sm font-bold text-[#092D56]">{SCHOOL_NAME}</p>
        <p className="mt-1 text-xs text-slate-500">Connecting securely...</p>
      </div>
    );
  }

  if (!firebaseUser || !currentUser) {
    return (
      <>
        <PublicLanding
          lang={lang}
          onToggleLang={handleToggleLanguage}
          onSignIn={handleSignIn}
          signingIn={signingIn}
          authError={authError}
        />
        <OfflineIndicator lang={lang} />
      </>
    );
  }

  const activeNavItem = navItems.find((i) => i.id === activeTab) || navItems[0];
  const currentTabId = activeNavItem?.id || 'dashboard';

  return (
    <div className="flex min-h-screen bg-slate-50 text-[#092D56]">
      {/* Desktop Sidebar */}
      <aside className="no-print hidden w-64 shrink-0 flex-col bg-[#092D56] text-white lg:flex">
        <div className="flex items-center gap-3 border-b border-white/10 px-5 py-5">
          <img
            src={SCHOOL_LOGO_PATH}
            alt={SCHOOL_NAME}
            className="h-11 w-11 rounded-full border-2 border-[#F7941D] bg-white object-cover shrink-0"
          />
          <div className="min-w-0">
            <p className="truncate font-display text-sm font-bold">{t(lang, 'shortName')}</p>
            <p className="truncate text-[11px] text-[#F7941D]">{SCHOOL_SLOGAN}</p>
          </div>
        </div>

        <div className="border-b border-white/10 px-5 py-3 text-xs">
          <p className="truncate font-semibold text-white">{currentUser.displayName}</p>
          <p className="truncate text-[11px] text-slate-300">{ROLE_LABELS[effectiveRole][lang]}</p>
        </div>

        <nav className="flex-1 space-y-1 overflow-y-auto px-3 py-4">
          {navItems.map((item) => {
            const Icon = item.icon;
            const isActive = currentTabId === item.id;
            return (
              <button
                key={item.id}
                type="button"
                onClick={() => setActiveTab(item.id)}
                className={`flex w-full items-center justify-between rounded-lg px-3 py-2.5 text-left text-xs font-semibold transition ${
                  isActive
                    ? 'bg-[#F7941D] text-[#092D56]'
                    : 'text-slate-200 hover:bg-white/10 hover:text-white'
                }`}
              >
                <span className="flex items-center gap-2.5 truncate">
                  <Icon className="h-4 w-4 shrink-0" />
                  <span className="truncate">{item.label}</span>
                </span>
                {item.id === 'notifications' && unreadNotifications > 0 && (
                  <span className="rounded bg-white px-1.5 py-0.5 font-mono text-[10px] font-bold text-[#092D56] tabular-nums">
                    {unreadNotifications}
                  </span>
                )}
              </button>
            );
          })}
        </nav>

        <div className="space-y-2 border-t border-white/10 p-4">
          <PWAInstallButton lang={lang} variant="dark" />
          <button
            type="button"
            onClick={handleToggleLanguage}
            className="flex w-full items-center gap-2 rounded-lg border border-white/15 px-3 py-2 text-xs font-semibold text-slate-200 hover:bg-white/10"
          >
            <Globe className="h-4 w-4 text-[#F7941D]" />
            <span>{lang === 'en' ? 'Switch to Somali' : 'Switch to English'}</span>
          </button>
          <button
            type="button"
            onClick={logoutUser}
            className="flex w-full items-center gap-2 rounded-lg px-3 py-2 text-xs font-semibold text-slate-300 hover:bg-white/10 hover:text-white"
          >
            <LogOut className="h-4 w-4" />
            <span>{t(lang, 'signOut')}</span>
          </button>
        </div>
      </aside>

      {/* Main Content Area */}
      <div className="flex min-w-0 flex-1 flex-col">
        {/* Top Context Bar */}
        <header className="no-print sticky top-0 z-30 flex items-center justify-between gap-4 border-b border-slate-200 bg-white px-4 py-3 sm:px-6">
          <div className="flex items-center gap-3 min-w-0">
            <button
              type="button"
              onClick={() => setMobileMenuOpen(true)}
              className="rounded-lg p-2 text-[#092D56] hover:bg-slate-100 lg:hidden"
              aria-label="Open menu"
            >
              <Menu className="h-5 w-5" />
            </button>
            <h1 className="truncate font-display text-base font-bold text-[#092D56] sm:text-lg">
              {activeNavItem?.label || t(lang, 'dashboard')}
            </h1>
          </div>

          <div className="flex items-center gap-2 shrink-0">
            {currentUser.role === 'super_admin' && (
              <select
                value={previewRole || currentUser.role}
                onChange={(e) => {
                  const chosen = e.target.value as UserRole;
                  setPreviewRole(chosen === currentUser.role ? null : chosen);
                  if (chosen === 'parent') setActiveTab('parentPortal');
                  else if (chosen === 'student') setActiveTab('studentPortal');
                  else if (chosen === 'accountant') setActiveTab('finance');
                  else if (chosen === 'teacher') setActiveTab('attendance');
                  else setActiveTab('dashboard');
                }}
                className="hidden rounded-lg border border-slate-200 bg-slate-50 px-2.5 py-1.5 text-xs font-semibold text-[#092D56] sm:block"
                title="Preview Portal Layout"
              >
                {Object.entries(ROLE_LABELS).map(([k, v]) => (
                  <option key={k} value={k}>
                    View: {v.en}
                  </option>
                ))}
              </select>
            )}

            <button
              type="button"
              onClick={() => setActiveTab('notifications')}
              className="relative inline-flex min-h-[40px] min-w-[40px] items-center justify-center rounded-lg border border-slate-200 bg-white text-[#092D56] hover:bg-slate-50"
              aria-label="Notifications"
            >
              <Bell className="h-4 w-4" />
              {unreadNotifications > 0 && (
                <span className="ml-1 font-mono text-xs font-bold text-[#F7941D] tabular-nums">
                  {unreadNotifications}
                </span>
              )}
            </button>
          </div>
        </header>

        {/* Mobile Drawer */}
        {mobileMenuOpen && (
          <div className="no-print fixed inset-0 z-50 flex lg:hidden">
            <div className="fixed inset-0 bg-black/50" onClick={() => setMobileMenuOpen(false)} />
            <div className="relative z-10 flex w-72 flex-col bg-[#092D56] text-white">
              <div className="flex items-center justify-between border-b border-white/10 p-4">
                <div className="flex items-center gap-2.5">
                  <img src={SCHOOL_LOGO_PATH} alt={SCHOOL_NAME} className="h-9 w-9 rounded-full bg-white object-cover" />
                  <span className="font-display text-sm font-bold">{t(lang, 'shortName')}</span>
                </div>
                <button type="button" onClick={() => setMobileMenuOpen(false)} className="p-1.5 text-white">
                  <X className="h-5 w-5" />
                </button>
              </div>
              <nav className="flex-1 space-y-1 overflow-y-auto p-3">
                {navItems.map((item) => {
                  const Icon = item.icon;
                  return (
                    <button
                      key={item.id}
                      type="button"
                      onClick={() => {
                        setActiveTab(item.id);
                        setMobileMenuOpen(false);
                      }}
                      className={`flex w-full items-center gap-3 rounded-lg px-3 py-3 text-left text-sm font-semibold ${
                        currentTabId === item.id ? 'bg-[#F7941D] text-[#092D56]' : 'text-slate-200'
                      }`}
                    >
                      <Icon className="h-4 w-4 shrink-0" />
                      <span>{item.label}</span>
                    </button>
                  );
                })}
              </nav>
              <div className="space-y-2 border-t border-white/10 p-4">
                <PWAInstallButton lang={lang} variant="dark" />
                <button
                  type="button"
                  onClick={handleToggleLanguage}
                  className="flex w-full items-center gap-2 rounded-lg border border-white/15 px-3 py-2 text-xs font-semibold text-white"
                >
                  <Globe className="h-4 w-4 text-[#F7941D]" />
                  <span>{lang === 'en' ? 'Af-Soomaali' : 'English'}</span>
                </button>
                <button
                  type="button"
                  onClick={logoutUser}
                  className="flex w-full items-center gap-2 rounded-lg px-3 py-2 text-xs font-semibold text-slate-300"
                >
                  <LogOut className="h-4 w-4" />
                  <span>{t(lang, 'signOut')}</span>
                </button>
              </div>
            </div>
          </div>
        )}

        {/* Active Module Content */}
        <main className="mx-auto w-full max-w-7xl flex-1 p-4 sm:p-6 lg:p-8">
          {loadingData && students.length === 0 && classes.length === 0 && (
            <div className="mb-4 rounded-xl border border-slate-200 bg-white p-4 text-xs text-slate-500">
              Syncing {SCHOOL_ID} records...
            </div>
          )}

          {currentTabId === 'dashboard' && (
            <AdminDashboard
              lang={lang}
              currentUser={currentUser}
              schoolSettings={schoolSettings}
              students={students}
              teachers={teachers}
              parents={parents}
              classes={classes}
              attendance={attendance}
              payments={payments}
              results={results}
              announcements={announcements}
              academicYears={academicYears}
              auditLogs={auditLogs}
              onInitializeStarter={handleInitializeStarter}
              initializing={initializingStarter}
              onNavigate={setActiveTab}
            />
          )}

          {currentTabId === 'students' && (
            <StudentsModule
              lang={lang}
              currentUser={currentUser}
              students={students}
              classes={classes}
              sections={sections}
              academicYears={academicYears}
              onRefresh={loadWorkspaceData}
            />
          )}

          {currentTabId === 'academics' && (
            <AcademicsModule
              lang={lang}
              currentUser={currentUser}
              classes={classes}
              sections={sections}
              subjects={subjects}
              teachers={teachers}
              timetables={timetables}
              academicYears={academicYears}
              onRefresh={loadWorkspaceData}
            />
          )}

          {currentTabId === 'attendance' && (
            <AttendanceModule
              lang={lang}
              currentUser={currentUser}
              students={students}
              classes={classes}
              attendance={attendance}
              onRefresh={loadWorkspaceData}
            />
          )}

          {currentTabId === 'exams' && (
            <ExamsResultsModule
              lang={lang}
              currentUser={currentUser}
              schoolSettings={schoolSettings}
              classes={classes}
              subjects={subjects}
              students={students}
              examinations={examinations}
              results={results}
              attendance={attendance}
              onRefresh={loadWorkspaceData}
            />
          )}

          {currentTabId === 'homework' && (
            <HomeworkModule
              lang={lang}
              currentUser={currentUser}
              classes={classes}
              subjects={subjects}
              students={students}
              homework={homework}
              submissions={submissions}
              onRefresh={loadWorkspaceData}
            />
          )}

          {currentTabId === 'finance' && (
            <FinanceModule
              lang={lang}
              currentUser={currentUser}
              students={students}
              feeStructures={feeStructures}
              payments={payments}
              expenses={expenses}
              onRefresh={loadWorkspaceData}
            />
          )}

          {currentTabId === 'parentPortal' && (
            <ParentPortal
              lang={lang}
              currentUser={currentUser}
              childrenList={students}
              attendance={attendance}
              results={results}
              homework={homework}
              timetables={timetables}
              payments={payments}
              announcements={announcements}
              notifications={notifications}
              messages={messages}
              teachers={teachers}
              onRefresh={loadWorkspaceData}
            />
          )}

          {currentTabId === 'studentPortal' && (
            <StudentPortal
              lang={lang}
              currentUser={currentUser}
              studentProfile={students[0] || null}
              attendance={attendance}
              results={results}
              homework={homework}
              timetables={timetables}
              announcements={announcements}
            />
          )}

          {['announcements', 'notifications', 'messages', 'reports', 'users', 'auditLogs', 'settings'].includes(
            currentTabId
          ) && (
            <CommsAndSettingsModule
              mode={
                currentTabId as
                  | 'announcements'
                  | 'notifications'
                  | 'messages'
                  | 'reports'
                  | 'users'
                  | 'auditLogs'
                  | 'settings'
              }
              lang={lang}
              currentUser={currentUser}
              schoolSettings={schoolSettings}
              classes={classes}
              students={students}
              teachers={teachers}
              usersList={usersList}
              roleInvites={roleInvites}
              announcements={announcements}
              notifications={notifications}
              messages={messages}
              attendance={attendance}
              results={results}
              payments={payments}
              expenses={expenses}
              auditLogs={auditLogs}
              onRefresh={loadWorkspaceData}
            />
          )}
        </main>
      </div>

      <OfflineIndicator lang={lang} />
    </div>
  );
}
