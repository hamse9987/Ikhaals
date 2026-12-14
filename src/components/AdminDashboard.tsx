import React from 'react';
import {
  BookOpen,
  CalendarCheck,
  CheckCircle2,
  CreditCard,
  GraduationCap,
  Megaphone,
  Sparkles,
  Users,
} from 'lucide-react';
import {
  type AcademicYear,
  type Announcement,
  type AttendanceRecord,
  type AuditLog,
  type ExamResult,
  type Language,
  type ParentRecord,
  type PaymentRecord,
  type SchoolClass,
  type SchoolSettings,
  type Student,
  type Teacher,
  type UserProfile,
} from '../types';
import { t } from '../i18n';

interface AdminDashboardProps {
  lang: Language;
  currentUser: UserProfile;
  schoolSettings: SchoolSettings | null;
  students: Student[];
  teachers: Teacher[];
  parents: ParentRecord[];
  classes: SchoolClass[];
  attendance: AttendanceRecord[];
  payments: PaymentRecord[];
  results: ExamResult[];
  announcements: Announcement[];
  academicYears: AcademicYear[];
  auditLogs: AuditLog[];
  onInitializeStarter: () => Promise<void>;
  initializing: boolean;
  onNavigate: (tab: string) => void;
}

export const AdminDashboard: React.FC<AdminDashboardProps> = ({
  lang,
  currentUser,
  schoolSettings,
  students,
  teachers,
  parents,
  classes,
  attendance,
  payments,
  results,
  announcements,
  academicYears,
  auditLogs,
  onInitializeStarter,
  initializing,
  onNavigate,
}) => {
  const today = new Date().toISOString().slice(0, 10);
  const currentMonth = today.slice(0, 7);

  const activeStudents = students.filter((s) => s.status === 'active');
  const todayAtt = attendance.filter((a) => a.date === today);
  const presentToday = todayAtt.filter((a) => a.status === 'present' || a.status === 'late').length;
  const attendanceRate = todayAtt.length > 0 ? Math.round((presentToday / todayAtt.length) * 100) : 0;

  const verifiedMonthPayments = payments.filter(
    (p) => p.verificationStatus === 'verified' && (p.month === currentMonth || !p.month)
  );
  const monthlyCollection = verifiedMonthPayments.reduce((sum, p) => sum + Number(p.amountPaid || 0), 0);
  const outstandingFees = payments
    .filter((p) => p.verificationStatus !== 'rejected')
    .reduce((sum, p) => sum + Number(p.balance || 0), 0);

  const passedResults = results.filter((r) => r.passed).length;
  const examPassRate = results.length > 0 ? Math.round((passedResults / results.length) * 100) : 0;

  // Parent unique count fallback from students if parents directory hasn't added all manually
  const uniqueParentCount = Math.max(
    parents.length,
    new Set(students.map((s) => s.parentPhone).filter(Boolean)).size
  );

  // Class enrollment chart data
  const classBreakdown = classes.slice(0, 6).map((c) => {
    const count = students.filter((s) => s.classId === c.id && s.status === 'active').length;
    const pct = c.capacity > 0 ? Math.min(100, Math.round((count / c.capacity) * 100)) : 0;
    return { name: c.name, level: c.level, count, capacity: c.capacity, pct };
  });

  // Attendance breakdown for today
  const attStats = [
    { label: t(lang, 'present'), count: todayAtt.filter((a) => a.status === 'present').length, color: 'bg-[#092D56]' },
    { label: t(lang, 'late'), count: todayAtt.filter((a) => a.status === 'late').length, color: 'bg-[#F7941D]' },
    { label: t(lang, 'excused'), count: todayAtt.filter((a) => a.status === 'excused').length, color: 'bg-slate-400' },
    { label: t(lang, 'absent'), count: todayAtt.filter((a) => a.status === 'absent').length, color: 'bg-red-600' },
  ];

  const activeYear = academicYears.find((y) => y.isActive) || academicYears[0];

  return (
    <div className="space-y-6">
      {/* Starter Setup Prompt if school doc is not created yet */}
      {!schoolSettings && (currentUser.role === 'super_admin' || currentUser.role === 'school_admin') && (
        <div className="flex flex-col justify-between gap-4 rounded-xl border border-[#F7941D]/50 bg-amber-50/70 p-5 sm:flex-row sm:items-center">
          <div>
            <h3 className="font-display text-base font-bold text-[#092D56]">
              {lang === 'so' ? 'Deji Xogta Bilowga ah ee Dugsiga' : 'Setup Ikhlaas School Workspace'}
            </h3>
            <p className="mt-1 text-sm text-slate-700">
              {lang === 'so'
                ? 'Abuur sannad-dugsiyeedka 2026-2027, fasalada KG/Hoose/Dhexe, iyo qaab-dhismeedka lacagta hal riix.'
                : 'Create the 2026-2027 academic year, starter KG / Primary / Intermediate classes, and default fee structures in Firestore.'}
            </p>
          </div>
          <button
            type="button"
            onClick={onInitializeStarter}
            disabled={initializing}
            className="inline-flex min-h-[44px] items-center gap-2 rounded-lg bg-[#F7941D] px-5 py-2.5 text-sm font-bold text-[#092D56] hover:bg-[#E07E0B] disabled:opacity-60 whitespace-nowrap shrink-0"
          >
            <Sparkles className="h-4 w-4" />
            <span>{initializing ? (lang === 'so' ? 'Diyaarin...' : 'Initializing...') : t(lang, 'initializeSchool')}</span>
          </button>
        </div>
      )}

      {/* Academic Year & Term Banner */}
      <div className="flex flex-wrap items-center justify-between gap-4 rounded-xl border border-slate-200 bg-white px-5 py-4">
        <div className="flex flex-wrap items-center gap-3 text-sm">
          <span className="font-display font-bold text-[#092D56]">
            {schoolSettings?.name || 'Ikhlaas Primary, Intermediate & KG School'}
          </span>
          <span className="text-slate-300" aria-hidden="true">·</span>
          <span className="text-slate-600">
            {lang === 'so' ? 'Sannad-Dugsiyeedka:' : 'Academic Year:'}{' '}
            <strong className="text-[#092D56]">{activeYear?.name || schoolSettings?.currentAcademicYearName || '2026-2027'}</strong>
          </span>
          <span className="text-slate-300" aria-hidden="true">·</span>
          <span className="text-slate-600">
            {lang === 'so' ? 'Simistarka:' : 'Current Term:'}{' '}
            <strong className="text-[#F7941D]">{activeYear?.currentTerm || schoolSettings?.currentTerm || 'Term 1'}</strong>
          </span>
        </div>
        <button
          type="button"
          onClick={() => onNavigate('academics')}
          className="text-xs font-semibold text-[#092D56] hover:text-[#F7941D] hover:underline whitespace-nowrap shrink-0"
        >
          {lang === 'so' ? 'Maamul Sannadka & Fasalada' : 'Manage Academic Year & Classes'}
        </button>
      </div>

      {/* 8 Real-Data KPI Cards */}
      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-4">
        <div className="rounded-xl border border-slate-200 bg-white p-5">
          <div className="flex items-center justify-between text-xs font-medium text-slate-500">
            <span>{t(lang, 'totalStudents')}</span>
            <Users className="h-4 w-4 text-[#092D56]" />
          </div>
          <p className="mt-2 font-display text-2xl font-bold text-[#092D56] tabular-nums">{activeStudents.length}</p>
          <p className="mt-1 text-xs text-slate-500 tabular-nums">{students.length} total records</p>
        </div>

        <div className="rounded-xl border border-slate-200 bg-white p-5">
          <div className="flex items-center justify-between text-xs font-medium text-slate-500">
            <span>{t(lang, 'totalTeachers')}</span>
            <GraduationCap className="h-4 w-4 text-[#092D56]" />
          </div>
          <p className="mt-2 font-display text-2xl font-bold text-[#092D56] tabular-nums">{teachers.length}</p>
          <p className="mt-1 text-xs text-slate-500 tabular-nums">
            {teachers.filter((tr) => tr.status === 'active').length} active staff
          </p>
        </div>

        <div className="rounded-xl border border-slate-200 bg-white p-5">
          <div className="flex items-center justify-between text-xs font-medium text-slate-500">
            <span>{t(lang, 'totalParents')}</span>
            <Users className="h-4 w-4 text-[#F7941D]" />
          </div>
          <p className="mt-2 font-display text-2xl font-bold text-[#092D56] tabular-nums">{uniqueParentCount}</p>
          <p className="mt-1 text-xs text-slate-500">{lang === 'so' ? 'Waalidiinta diiwaangashan' : 'Verified guardian contacts'}</p>
        </div>

        <div className="rounded-xl border border-slate-200 bg-white p-5">
          <div className="flex items-center justify-between text-xs font-medium text-slate-500">
            <span>{t(lang, 'totalClasses')}</span>
            <BookOpen className="h-4 w-4 text-[#092D56]" />
          </div>
          <p className="mt-2 font-display text-2xl font-bold text-[#092D56] tabular-nums">{classes.length}</p>
          <p className="mt-1 text-xs text-slate-500">KG / Primary / Intermediate</p>
        </div>

        <div className="rounded-xl border border-slate-200 bg-white p-5">
          <div className="flex items-center justify-between text-xs font-medium text-slate-500">
            <span>{t(lang, 'attendanceToday')}</span>
            <CalendarCheck className="h-4 w-4 text-[#F7941D]" />
          </div>
          <p className="mt-2 font-display text-2xl font-bold text-[#092D56] tabular-nums">{attendanceRate}%</p>
          <p className="mt-1 text-xs text-slate-500 tabular-nums">
            {presentToday}/{todayAtt.length} marked ({today})
          </p>
        </div>

        <div className="rounded-xl border border-slate-200 bg-white p-5">
          <div className="flex items-center justify-between text-xs font-medium text-slate-500">
            <span>{t(lang, 'monthlyCollection')}</span>
            <CreditCard className="h-4 w-4 text-[#092D56]" />
          </div>
          <p className="mt-2 font-display text-2xl font-bold text-[#092D56] tabular-nums">
            ${monthlyCollection.toLocaleString()}
          </p>
          <p className="mt-1 text-xs text-slate-500 tabular-nums">
            {verifiedMonthPayments.length} verified receipts
          </p>
        </div>

        <div className="rounded-xl border border-slate-200 bg-white p-5">
          <div className="flex items-center justify-between text-xs font-medium text-slate-500">
            <span>{t(lang, 'outstandingFees')}</span>
            <CreditCard className="h-4 w-4 text-[#F7941D]" />
          </div>
          <p className="mt-2 font-display text-2xl font-bold text-[#092D56] tabular-nums">
            ${outstandingFees.toLocaleString()}
          </p>
          <p className="mt-1 text-xs text-slate-500 tabular-nums">
            {payments.filter((p) => p.verificationStatus === 'pending_verification').length} pending mobile money
          </p>
        </div>

        <div className="rounded-xl border border-slate-200 bg-white p-5">
          <div className="flex items-center justify-between text-xs font-medium text-slate-500">
            <span>{t(lang, 'examPassRate')}</span>
            <CheckCircle2 className="h-4 w-4 text-[#092D56]" />
          </div>
          <p className="mt-2 font-display text-2xl font-bold text-[#092D56] tabular-nums">{examPassRate}%</p>
          <p className="mt-1 text-xs text-slate-500 tabular-nums">{results.length} graded entries</p>
        </div>
      </div>

      {/* Charts & Breakdown Row */}
      <div className="grid grid-cols-1 gap-6 lg:grid-cols-12">
        {/* Class Enrollment Capacity Chart */}
        <div className="rounded-xl border border-slate-200 bg-white p-6 lg:col-span-7">
          <div className="flex items-center justify-between">
            <h3 className="font-display text-base font-bold text-[#092D56]">
              {lang === 'so' ? 'Tirada Ardayda Fasalada' : 'Class Enrollment Distribution'}
            </h3>
            <button
              type="button"
              onClick={() => onNavigate('students')}
              className="text-xs font-semibold text-[#F7941D] hover:underline"
            >
              {lang === 'so' ? 'Eeg Dhammaan' : 'View Students'}
            </button>
          </div>
          {classBreakdown.length === 0 ? (
            <p className="mt-6 text-sm text-slate-500">
              {lang === 'so' ? 'Weli fasallo lama abuurin.' : 'No classes created yet. Add classes in Academics.'}
            </p>
          ) : (
            <div className="mt-5 space-y-4">
              {classBreakdown.map((item) => (
                <div key={item.name}>
                  <div className="flex items-center justify-between text-xs font-medium">
                    <span className="text-[#092D56]">
                      {item.name} · <span className="text-slate-500">{item.level}</span>
                    </span>
                    <span className="font-mono text-slate-600 tabular-nums">
                      {item.count} / {item.capacity}
                    </span>
                  </div>
                  <div className="mt-1.5 h-2.5 w-full overflow-hidden rounded-full bg-slate-100">
                    <div
                      className="h-full rounded-full bg-[#092D56] transition-all"
                      style={{ width: `${Math.max(4, item.pct)}%` }}
                    />
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>

        {/* Daily Attendance Breakdown */}
        <div className="rounded-xl border border-slate-200 bg-white p-6 lg:col-span-5">
          <div className="flex items-center justify-between">
            <h3 className="font-display text-base font-bold text-[#092D56]">
              {lang === 'so' ? 'Xaadirinta Maanta' : "Today's Attendance Breakdown"}
            </h3>
            <button
              type="button"
              onClick={() => onNavigate('attendance')}
              className="text-xs font-semibold text-[#F7941D] hover:underline"
            >
              {lang === 'so' ? 'Xaadiri' : 'Mark Attendance'}
            </button>
          </div>

          <div className="mt-5 space-y-3">
            {attStats.map((st) => (
              <div key={st.label} className="flex items-center justify-between border-b border-slate-100 pb-2.5 last:border-b-0">
                <div className="flex items-center gap-2.5">
                  <span className={`h-2.5 w-2.5 rounded-sm ${st.color}`} />
                  <span className="text-sm font-medium text-slate-700">{st.label}</span>
                </div>
                <span className="font-mono text-sm font-bold text-[#092D56] tabular-nums">{st.count}</span>
              </div>
            ))}
          </div>
        </div>
      </div>

      {/* Announcements & Recent School Activities */}
      <div className="grid grid-cols-1 gap-6 lg:grid-cols-12">
        <div className="rounded-xl border border-slate-200 bg-white p-6 lg:col-span-6">
          <div className="flex items-center justify-between">
            <h3 className="flex items-center gap-2 font-display text-base font-bold text-[#092D56]">
              <Megaphone className="h-4 w-4 text-[#F7941D]" />
              <span>{t(lang, 'announcements')}</span>
            </h3>
            <button
              type="button"
              onClick={() => onNavigate('announcements')}
              className="text-xs font-semibold text-[#F7941D] hover:underline"
            >
              {lang === 'so' ? 'Dhammaan' : 'Manage'}
            </button>
          </div>
          <div className="mt-4 divide-y divide-slate-100">
            {announcements.length === 0 ? (
              <p className="py-4 text-sm text-slate-500">No announcements published yet.</p>
            ) : (
              announcements.slice(0, 4).map((ann) => (
                <div key={ann.id} className="py-3">
                  <div className="flex items-center gap-2 text-xs text-slate-500">
                    <span className={ann.priority === 'emergency' ? 'font-bold text-red-600' : 'font-semibold text-[#F7941D]'}>
                      {ann.priority.toUpperCase()}
                    </span>
                    <span aria-hidden="true">·</span>
                    <span>{ann.authorName}</span>
                  </div>
                  <p className="mt-1 font-display text-sm font-bold text-[#092D56]">
                    {lang === 'so' && ann.titleSomali ? ann.titleSomali : ann.title}
                  </p>
                  <p className="mt-1 line-clamp-2 text-xs text-slate-600">
                    {lang === 'so' && ann.bodySomali ? ann.bodySomali : ann.body}
                  </p>
                </div>
              ))
            )}
          </div>
        </div>

        <div className="rounded-xl border border-slate-200 bg-white p-6 lg:col-span-6">
          <div className="flex items-center justify-between">
            <h3 className="font-display text-base font-bold text-[#092D56]">
              {lang === 'so' ? 'Dhaqdhaqaaqyada Ugu Dambeeyay' : 'Recent School Activities'}
            </h3>
            <button
              type="button"
              onClick={() => onNavigate('auditLogs')}
              className="text-xs font-semibold text-[#F7941D] hover:underline"
            >
              {t(lang, 'auditLogs')}
            </button>
          </div>
          <div className="mt-4 divide-y divide-slate-100">
            {auditLogs.length === 0 ? (
              <p className="py-4 text-sm text-slate-500">No logged actions yet.</p>
            ) : (
              auditLogs.slice(0, 5).map((log) => (
                <div key={log.id} className="py-3">
                  <div className="flex items-center justify-between text-xs text-slate-500">
                    <span className="font-mono font-semibold text-[#092D56]">{log.action}</span>
                    <span>{log.actorEmail}</span>
                  </div>
                  <p className="mt-1 text-xs text-slate-600">{log.details}</p>
                </div>
              ))
            )}
          </div>
        </div>
      </div>
    </div>
  );
};
