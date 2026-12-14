import React, { useMemo, useState } from 'react';
import {
  AlertTriangle,
  BookOpen,
  CalendarCheck,
  Clock,
  CreditCard,
  GraduationCap,
  Megaphone,
  MessageSquare,
  Printer,
  Send,
  Users,
  X,
} from 'lucide-react';
import {
  SCHOOL_LOGO_PATH,
  SCHOOL_NAME,
  SCHOOL_SLOGAN,
  type Announcement,
  type AttendanceRecord,
  type DirectMessage,
  type ExamResult,
  type HomeworkItem,
  type Language,
  type NotificationItem,
  type PaymentRecord,
  type Student,
  type Teacher,
  type TimetableSlot,
  type UserProfile,
} from '../types';
import { t } from '../i18n';
import { COLLECTIONS, createRecord } from '../services/firestoreService';
import { calculateGrade, generateReceiptCode } from '../utils/exportAndGrade';

interface ParentPortalProps {
  lang: Language;
  currentUser: UserProfile;
  childrenList: Student[];
  attendance: AttendanceRecord[];
  results: ExamResult[];
  homework: HomeworkItem[];
  timetables: TimetableSlot[];
  payments: PaymentRecord[];
  announcements: Announcement[];
  notifications: NotificationItem[];
  messages: DirectMessage[];
  teachers: Teacher[];
  onRefresh: () => Promise<void>;
}

export const ParentPortal: React.FC<ParentPortalProps> = ({
  lang,
  currentUser,
  childrenList,
  attendance,
  results,
  homework,
  timetables,
  payments,
  announcements,
  notifications,
  messages,
  teachers,
  onRefresh,
}) => {
  const [selectedChildId, setSelectedChildId] = useState(childrenList[0]?.id || '');
  const [section, setSection] = useState<'overview' | 'results' | 'homework' | 'fees' | 'messages'>('overview');
  const [showReportCard, setShowReportCard] = useState(false);

  // Mobile money submission state
  const [mmAmount, setMmAmount] = useState(45);
  const [mmProvider, setMmProvider] = useState('EVC Plus');
  const [mmRef, setMmRef] = useState('');
  const [mmMonth, setMmMonth] = useState(new Date().toISOString().slice(0, 7));
  const [mmStatusMsg, setMmStatusMsg] = useState<string | null>(null);

  // Message teacher state
  const [recipientTeacherId, setRecipientTeacherId] = useState(teachers[0]?.uid || teachers[0]?.id || '');
  const [msgText, setMsgText] = useState('');
  const [sending, setSending] = useState(false);

  const activeChild = childrenList.find((c) => c.id === selectedChildId) || childrenList[0];

  const childAttendance = useMemo(
    () => (activeChild ? attendance.filter((a) => a.studentId === activeChild.id) : []),
    [attendance, activeChild]
  );

  const childAbsenceAlerts = useMemo(
    () =>
      notifications.filter(
        (n) => n.type === 'absence' && (!activeChild || n.studentId === activeChild.id)
      ),
    [notifications, activeChild]
  );

  const childResults = useMemo(
    () => (activeChild ? results.filter((r) => r.studentId === activeChild.id && r.published) : []),
    [results, activeChild]
  );

  const childHomework = useMemo(
    () => (activeChild ? homework.filter((h) => h.classId === activeChild.classId) : []),
    [homework, activeChild]
  );

  const childTimetable = useMemo(
    () => (activeChild ? timetables.filter((slot) => slot.classId === activeChild.classId) : []),
    [timetables, activeChild]
  );

  const childPayments = useMemo(
    () => (activeChild ? payments.filter((p) => p.studentId === activeChild.id) : []),
    [payments, activeChild]
  );

  const feeTotals = useMemo(() => {
    const paid = childPayments
      .filter((p) => p.verificationStatus === 'verified')
      .reduce((s, p) => s + Number(p.amountPaid || 0), 0);
    const balance = childPayments
      .filter((p) => p.verificationStatus !== 'rejected')
      .reduce((s, p) => s + Number(p.balance || 0), 0);
    return { paid, balance };
  }, [childPayments]);

  const attSummary = useMemo(() => {
    const total = childAttendance.length;
    const present = childAttendance.filter((a) => a.status === 'present' || a.status === 'late').length;
    const absent = childAttendance.filter((a) => a.status === 'absent').length;
    const rate = total > 0 ? Math.round((present / total) * 100) : 100;
    return { total, present, absent, rate };
  }, [childAttendance]);

  const handleSubmitMobileMoney = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!activeChild?.id || mmRef.trim().length < 4) return;
    setSending(true);
    setMmStatusMsg(null);
    try {
      const verifyRes = await fetch('/api/payments/verify-mobile-money', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          provider: mmProvider,
          reference: mmRef.trim(),
          amount: Number(mmAmount),
        }),
      });
      const verifyData = (await verifyRes.json()) as { message?: string };

      await createRecord(COLLECTIONS.payments, 'pay', {
        receiptNumber: generateReceiptCode(),
        studentId: activeChild.id,
        studentName: activeChild.fullName,
        parentUid: currentUser.uid,
        classId: activeChild.classId,
        feeType: 'tuition',
        amountDue: Number(mmAmount),
        discount: 0,
        amountPaid: Number(mmAmount),
        balance: 0,
        paymentMethod: 'mobile_money',
        mobileMoneyProvider: mmProvider,
        mobileMoneyRef: mmRef.trim(),
        verificationStatus: 'pending_verification',
        month: mmMonth,
        notes: 'Submitted by parent via Parent Portal',
        recordedByUid: currentUser.uid,
        verifiedByUid: '',
      });
      setMmRef('');
      setMmStatusMsg(
        verifyData.message ||
          'Submitted! Status is Pending Verification until confirmed by the school Accountant.'
      );
      await onRefresh();
    } finally {
      setSending(false);
    }
  };

  const handleSendTeacherMessage = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!msgText.trim() || !recipientTeacherId) return;
    const teacher = teachers.find((tr) => tr.uid === recipientTeacherId || tr.id === recipientTeacherId);
    const targetUid = teacher?.uid || teacher?.id || recipientTeacherId;
    setSending(true);
    try {
      await createRecord(COLLECTIONS.messages, 'msg', {
        senderUid: currentUser.uid,
        senderName: currentUser.displayName,
        senderRole: 'parent',
        recipientUid: targetUid,
        recipientName: teacher?.fullName || 'Teacher',
        studentId: activeChild?.id || '',
        studentName: activeChild?.fullName || '',
        body: msgText.trim(),
        read: false,
      });
      await createRecord(COLLECTIONS.notifications, 'notif_msg', {
        recipientUid: targetUid,
        title: `Parent Message: ${currentUser.displayName}`,
        message: msgText.trim().slice(0, 200),
        type: 'message',
        read: false,
        studentId: activeChild?.id || '',
        senderUid: currentUser.uid,
      });
      setMsgText('');
      await onRefresh();
    } finally {
      setSending(false);
    }
  };

  if (childrenList.length === 0) {
    return (
      <div className="rounded-2xl border border-slate-200 bg-white p-8 text-center">
        <Users className="mx-auto h-10 w-10 text-[#F7941D]" />
        <h2 className="mt-4 font-display text-lg font-bold text-[#092D56]">{t(lang, 'parentPortal')}</h2>
        <p className="mx-auto mt-2 max-w-md text-sm text-slate-600">{t(lang, 'noChildrenLinked')}</p>
        <p className="mt-3 font-mono text-xs text-slate-500">Registered email: {currentUser.email}</p>
      </div>
    );
  }

  return (
    <div className="space-y-6 pb-20 md:pb-6">
      {/* Child Switcher Bar */}
      <div className="flex flex-col justify-between gap-4 rounded-2xl border border-slate-200 bg-white p-4 sm:flex-row sm:items-center">
        <div className="flex items-center gap-3">
          <div className="flex h-11 w-11 items-center justify-center rounded-full bg-[#092D56] font-display text-sm font-bold text-white">
            {activeChild.fullName.slice(0, 2).toUpperCase()}
          </div>
          <div>
            <p className="text-xs font-semibold text-[#F7941D]">{t(lang, 'switchChild')}</p>
            <h2 className="font-display text-lg font-bold text-[#092D56]">{activeChild.fullName}</h2>
            <p className="text-xs text-slate-500">
              {activeChild.className || activeChild.level} · ID <span className="font-mono">{activeChild.studentCode}</span>
            </p>
          </div>
        </div>

        <div className="flex flex-wrap gap-2">
          {childrenList.map((child) => (
            <button
              key={child.id}
              type="button"
              onClick={() => setSelectedChildId(child.id!)}
              className={`min-h-[44px] rounded-xl border px-4 py-2 text-xs font-semibold transition ${
                activeChild.id === child.id
                  ? 'border-[#092D56] bg-[#092D56] text-white'
                  : 'border-slate-200 bg-slate-50 text-[#092D56] hover:bg-slate-100'
              }`}
            >
              {child.fullName}
            </button>
          ))}
        </div>
      </div>

      {/* Absence Alert Banner if any unread or recent absence exists */}
      {childAbsenceAlerts.length > 0 && (
        <div className="rounded-xl border border-red-200 bg-red-50 p-4 text-sm text-red-900">
          <div className="flex items-start gap-3">
            <AlertTriangle className="mt-0.5 h-5 w-5 shrink-0 text-red-600" />
            <div>
              <p className="font-bold">
                {lang === 'so' && childAbsenceAlerts[0].titleSomali
                  ? childAbsenceAlerts[0].titleSomali
                  : childAbsenceAlerts[0].title}
              </p>
              <p className="mt-1 text-xs">
                {lang === 'so' && childAbsenceAlerts[0].messageSomali
                  ? childAbsenceAlerts[0].messageSomali
                  : childAbsenceAlerts[0].message}
              </p>
            </div>
          </div>
        </div>
      )}

      {/* Touch-friendly Section Tabs */}
      <div className="flex flex-wrap gap-1.5 rounded-xl border border-slate-200 bg-slate-50 p-1.5">
        {(
          [
            ['overview', lang === 'so' ? 'Guudmarka & Xaadirinta' : 'Overview & Attendance', CalendarCheck],
            ['results', lang === 'so' ? 'Natiijooyinka' : 'Exam Results', GraduationCap],
            ['homework', lang === 'so' ? 'Shaqo-Guriga & Jadwalka' : 'Homework & Timetable', BookOpen],
            ['fees', lang === 'so' ? 'Lacagaha & Rasiidhada' : 'Fees & Payments', CreditCard],
            ['messages', lang === 'so' ? 'Fariimaha Macallinka' : 'Message Teacher', MessageSquare],
          ] as const
        ).map(([key, label, Icon]) => (
          <button
            key={key}
            type="button"
            onClick={() => setSection(key)}
            className={`inline-flex min-h-[44px] flex-1 items-center justify-center gap-2 rounded-lg px-3 py-2 text-xs font-semibold whitespace-nowrap transition ${
              section === key ? 'bg-[#092D56] text-white' : 'text-slate-600 hover:bg-white hover:text-[#092D56]'
            }`}
          >
            <Icon className="h-4 w-4 text-[#F7941D]" />
            <span>{label}</span>
          </button>
        ))}
      </div>

      {/* OVERVIEW & ATTENDANCE */}
      {section === 'overview' && (
        <div className="space-y-6">
          <div className="grid grid-cols-1 gap-4 sm:grid-cols-3">
            <div className="rounded-xl border border-slate-200 bg-white p-5">
              <p className="text-xs text-slate-500">{lang === 'so' ? 'Heerka Xaadirinta' : 'Attendance Rate'}</p>
              <p className="mt-1 font-display text-2xl font-bold text-[#092D56] tabular-nums">{attSummary.rate}%</p>
              <p className="mt-1 text-xs text-slate-500 tabular-nums">
                {attSummary.present} present · {attSummary.absent} absent
              </p>
            </div>
            <div className="rounded-xl border border-slate-200 bg-white p-5">
              <p className="text-xs text-slate-500">{t(lang, 'academicPerformance')}</p>
              <p className="mt-1 font-display text-2xl font-bold text-[#092D56] tabular-nums">
                {childResults.length > 0
                  ? `${Math.round(childResults.reduce((s, r) => s + r.percentage, 0) / childResults.length)}%`
                  : '—'}
              </p>
              <p className="mt-1 text-xs text-slate-500">{childResults.length} published subjects</p>
            </div>
            <div className="rounded-xl border border-slate-200 bg-white p-5">
              <p className="text-xs text-slate-500">{t(lang, 'feeBalance')}</p>
              <p className="mt-1 font-display text-2xl font-bold text-[#F7941D] tabular-nums">${feeTotals.balance}</p>
              <p className="mt-1 text-xs text-slate-500 tabular-nums">${feeTotals.paid} verified paid</p>
            </div>
          </div>

          <div className="grid grid-cols-1 gap-6 lg:grid-cols-12">
            <div className="rounded-xl border border-slate-200 bg-white p-5 lg:col-span-7">
              <h3 className="font-display text-base font-bold text-[#092D56]">
                {lang === 'so' ? 'Diiwaanka Xaadirinta Maalinlaha' : 'Daily Attendance Log'}
              </h3>
              <div className="mt-3 divide-y divide-slate-100">
                {childAttendance.length === 0 ? (
                  <p className="py-4 text-sm text-slate-500">No attendance marked yet.</p>
                ) : (
                  childAttendance.slice(0, 12).map((a) => (
                    <div key={a.id} className="flex items-center justify-between py-2.5 text-sm">
                      <div>
                        <span className="font-mono text-xs font-semibold text-[#092D56]">{a.date}</span>
                        {a.remarks && <p className="text-xs text-slate-500">{a.remarks}</p>}
                      </div>
                      <span
                        className={`text-xs font-bold capitalize ${
                          a.status === 'present'
                            ? 'text-emerald-700'
                            : a.status === 'absent'
                              ? 'text-red-600'
                              : 'text-[#F7941D]'
                        }`}
                      >
                        {t(lang, a.status)}
                      </span>
                    </div>
                  ))
                )}
              </div>
            </div>

            <div className="rounded-xl border border-slate-200 bg-white p-5 lg:col-span-5">
              <h3 className="flex items-center gap-2 font-display text-base font-bold text-[#092D56]">
                <Megaphone className="h-4 w-4 text-[#F7941D]" />
                <span>{t(lang, 'announcements')}</span>
              </h3>
              <div className="mt-3 divide-y divide-slate-100">
                {announcements.slice(0, 5).map((ann) => (
                  <div key={ann.id} className="py-3">
                    <p className="font-display text-sm font-bold text-[#092D56]">
                      {lang === 'so' && ann.titleSomali ? ann.titleSomali : ann.title}
                    </p>
                    <p className="mt-1 text-xs text-slate-600">
                      {lang === 'so' && ann.bodySomali ? ann.bodySomali : ann.body}
                    </p>
                  </div>
                ))}
              </div>
            </div>
          </div>
        </div>
      )}

      {/* RESULTS & REPORT CARD */}
      {section === 'results' && (
        <div className="space-y-4">
          <div className="flex items-center justify-between">
            <h3 className="font-display text-base font-bold text-[#092D56]">{t(lang, 'reportCard')}</h3>
            <button
              type="button"
              onClick={() => setShowReportCard(true)}
              className="inline-flex min-h-[42px] items-center gap-2 rounded-lg bg-[#092D56] px-4 py-2 text-xs font-semibold text-white"
            >
              <Printer className="h-4 w-4 text-[#F7941D]" />
              <span>{t(lang, 'printReport')}</span>
            </button>
          </div>

          <div className="overflow-hidden rounded-xl border border-slate-200 bg-white">
            <table className="w-full text-left text-sm">
              <thead className="border-b border-slate-200 bg-slate-50 text-xs font-semibold text-slate-600">
                <tr>
                  <th className="px-4 py-3">Exam / Term</th>
                  <th className="px-4 py-3">Subject</th>
                  <th className="px-4 py-3 text-right">Score</th>
                  <th className="px-4 py-3 text-right">Grade</th>
                  <th className="px-4 py-3 text-right">Status</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {childResults.map((r) => (
                  <tr key={r.id}>
                    <td className="px-4 py-3 text-xs text-slate-600">{r.examTitle || r.term}</td>
                    <td className="px-4 py-3 font-semibold text-[#092D56]">{r.subjectName}</td>
                    <td className="px-4 py-3 text-right font-mono tabular-nums">{r.totalScore}/{r.maxScore} ({r.percentage}%)</td>
                    <td className="px-4 py-3 text-right font-mono font-bold text-[#092D56]">{r.grade}</td>
                    <td className={`px-4 py-3 text-right text-xs font-bold ${r.passed ? 'text-emerald-700' : 'text-red-600'}`}>
                      {r.passed ? 'PASS' : 'FAIL'}
                    </td>
                  </tr>
                ))}
                {childResults.length === 0 && (
                  <tr>
                    <td colSpan={5} className="px-4 py-8 text-center text-slate-500">
                      No published examination results yet.
                    </td>
                  </tr>
                )}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {/* HOMEWORK & TIMETABLE */}
      {section === 'homework' && (
        <div className="grid grid-cols-1 gap-6 lg:grid-cols-12">
          <div className="space-y-3 lg:col-span-7">
            <h3 className="font-display text-base font-bold text-[#092D56]">{t(lang, 'homework')}</h3>
            {childHomework.length === 0 ? (
              <div className="rounded-xl border border-slate-200 bg-white p-6 text-sm text-slate-500">
                No homework assigned for {activeChild.className || activeChild.classId} yet.
              </div>
            ) : (
              childHomework.map((hw) => (
                <div key={hw.id} className="rounded-xl border border-slate-200 bg-white p-5">
                  <div className="flex items-center justify-between text-xs text-slate-500">
                    <span className="font-semibold text-[#F7941D]">{hw.subjectName}</span>
                    <span>Due {hw.dueDate}</span>
                  </div>
                  <h4 className="mt-1 font-display text-base font-bold text-[#092D56]">{hw.title}</h4>
                  <p className="mt-1 text-sm text-slate-600">{hw.description}</p>
                </div>
              ))
            )}
          </div>

          <div className="space-y-3 lg:col-span-5">
            <h3 className="flex items-center gap-2 font-display text-base font-bold text-[#092D56]">
              <Clock className="h-4 w-4 text-[#F7941D]" />
              <span>{t(lang, 'timetable')}</span>
            </h3>
            <div className="rounded-xl border border-slate-200 bg-white divide-y divide-slate-100">
              {childTimetable.length === 0 ? (
                <p className="p-5 text-sm text-slate-500">No timetable slots published for this class yet.</p>
              ) : (
                childTimetable.map((slot) => (
                  <div key={slot.id} className="flex items-center justify-between p-4 text-xs">
                    <div>
                      <p className="font-bold text-[#092D56]">{slot.subjectName}</p>
                      <p className="text-slate-500">{slot.dayOfWeek} · {slot.teacherName}</p>
                    </div>
                    <span className="font-mono text-slate-600 tabular-nums">{slot.startTime}-{slot.endTime}</span>
                  </div>
                ))
              )}
            </div>
          </div>
        </div>
      )}

      {/* FEES & MOBILE MONEY SUBMISSION */}
      {section === 'fees' && (
        <div className="grid grid-cols-1 gap-6 lg:grid-cols-12">
          <form onSubmit={handleSubmitMobileMoney} className="rounded-xl border border-slate-200 bg-white p-5 space-y-3 lg:col-span-5">
            <h3 className="font-display text-base font-bold text-[#092D56]">Submit Mobile Money Reference</h3>
            <p className="text-xs text-slate-500">
              Submitted references are held as Pending Verification until confirmed by the school Accountant.
            </p>
            {mmStatusMsg && (
              <div className="rounded-lg border border-amber-200 bg-amber-50 p-3 text-xs text-amber-900">
                {mmStatusMsg}
              </div>
            )}
            <select value={mmProvider} onChange={(e) => setMmProvider(e.target.value)} className="w-full rounded-lg border border-slate-200 px-3 py-2 text-sm">
              <option value="EVC Plus">EVC Plus</option>
              <option value="Zaad">Zaad</option>
              <option value="Sahal">Sahal</option>
              <option value="Edahab">eDahab</option>
            </select>
            <div className="grid grid-cols-2 gap-2">
              <input type="number" min={1} required value={mmAmount} onChange={(e) => setMmAmount(Number(e.target.value))} placeholder="Amount ($)" className="rounded-lg border border-slate-200 px-3 py-2 text-sm" />
              <input type="month" value={mmMonth} onChange={(e) => setMmMonth(e.target.value)} className="rounded-lg border border-slate-200 px-2 py-2 text-sm" />
            </div>
            <input required value={mmRef} onChange={(e) => setMmRef(e.target.value)} placeholder="Mobile Money SMS Reference ID" className="w-full rounded-lg border border-slate-200 px-3 py-2 font-mono text-sm" />
            <button type="submit" disabled={sending} className="w-full min-h-[44px] rounded-lg bg-[#F7941D] py-2 text-xs font-bold text-[#092D56]">
              Submit for Verification
            </button>
          </form>

          <div className="rounded-xl border border-slate-200 bg-white p-5 lg:col-span-7">
            <h3 className="font-display text-base font-bold text-[#092D56]">{t(lang, 'paymentHistory')}</h3>
            <div className="mt-3 divide-y divide-slate-100">
              {childPayments.length === 0 ? (
                <p className="py-6 text-sm text-slate-500">No payments recorded for {activeChild.fullName} yet.</p>
              ) : (
                childPayments.map((p) => (
                  <div key={p.id} className="flex flex-wrap items-center justify-between gap-2 py-3 text-sm">
                    <div>
                      <p className="font-mono text-xs font-bold text-[#092D56]">{p.receiptNumber}</p>
                      <p className="text-xs text-slate-500 capitalize">
                        {p.feeType} · {p.paymentMethod.replace('_', ' ')} {p.month ? `(${p.month})` : ''}
                      </p>
                    </div>
                    <div className="text-right">
                      <p className="font-mono font-bold text-[#092D56] tabular-nums">${p.amountPaid} (Bal: ${p.balance})</p>
                      <p className={`text-xs font-semibold ${p.verificationStatus === 'verified' ? 'text-emerald-700' : 'text-[#F7941D]'}`}>
                        {p.verificationStatus.replace('_', ' ')}
                      </p>
                    </div>
                  </div>
                ))
              )}
            </div>
          </div>
        </div>
      )}

      {/* MESSAGE AUTHORIZED TEACHERS */}
      {section === 'messages' && (
        <div className="grid grid-cols-1 gap-6 lg:grid-cols-12">
          <form onSubmit={handleSendTeacherMessage} className="rounded-xl border border-slate-200 bg-white p-5 space-y-3 lg:col-span-5">
            <h3 className="font-display text-base font-bold text-[#092D56]">Message Teacher</h3>
            <select
              required
              value={recipientTeacherId}
              onChange={(e) => setRecipientTeacherId(e.target.value)}
              className="w-full rounded-lg border border-slate-200 px-3 py-2 text-sm"
            >
              <option value="">Select Teacher...</option>
              {teachers.map((tr) => (
                <option key={tr.id} value={tr.uid || tr.id}>
                  {tr.fullName}
                </option>
              ))}
            </select>
            <textarea
              required
              rows={4}
              value={msgText}
              onChange={(e) => setMsgText(e.target.value)}
              placeholder={`Message regarding ${activeChild.fullName}...`}
              className="w-full rounded-lg border border-slate-200 px-3 py-2 text-sm"
            />
            <button type="submit" disabled={sending} className="inline-flex w-full min-h-[44px] items-center justify-center gap-2 rounded-lg bg-[#092D56] py-2 text-xs font-semibold text-white">
              <Send className="h-4 w-4 text-[#F7941D]" />
              <span>Send Message</span>
            </button>
          </form>

          <div className="rounded-xl border border-slate-200 bg-white p-5 lg:col-span-7">
            <h3 className="font-display text-base font-bold text-[#092D56]">Conversation History</h3>
            <div className="mt-3 divide-y divide-slate-100">
              {messages.length === 0 ? (
                <p className="py-6 text-sm text-slate-500">No messages yet.</p>
              ) : (
                messages.map((m) => (
                  <div key={m.id} className="py-3 text-sm">
                    <div className="flex justify-between text-xs text-slate-500">
                      <span className="font-bold text-[#092D56]">
                        {m.senderName} → {m.recipientName}
                      </span>
                      <span>{m.studentName}</span>
                    </div>
                    <p className="mt-1 text-slate-700">{m.body}</p>
                  </div>
                ))
              )}
            </div>
          </div>
        </div>
      )}

      {/* Printable Report Card Modal */}
      {showReportCard && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4">
          <div className="w-full max-w-xl rounded-2xl border border-slate-200 bg-white p-6 shadow-xl">
            <div className="flex items-start justify-between border-b-2 border-[#092D56] pb-4">
              <div className="flex items-center gap-3">
                <img src={SCHOOL_LOGO_PATH} alt={SCHOOL_NAME} className="h-12 w-12 rounded-full border border-slate-200 object-cover" />
                <div>
                  <h3 className="font-display text-sm font-bold text-[#092D56]">{SCHOOL_NAME}</h3>
                  <p className="text-xs font-semibold text-[#F7941D]">{SCHOOL_SLOGAN}</p>
                </div>
              </div>
              <button type="button" onClick={() => setShowReportCard(false)} className="no-print rounded-lg p-2 text-slate-500">
                <X className="h-5 w-5" />
              </button>
            </div>
            <div className="mt-4">
              <p className="text-sm font-bold text-[#092D56]">
                {activeChild.fullName} ({activeChild.studentCode}) · {activeChild.className || activeChild.level}
              </p>
              <table className="mt-3 w-full border border-slate-200 text-left text-xs">
                <thead className="bg-[#092D56] text-white">
                  <tr>
                    <th className="px-3 py-2">Subject</th>
                    <th className="px-3 py-2 text-right">Score</th>
                    <th className="px-3 py-2 text-right">Grade</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-200">
                  {childResults.map((r) => (
                    <tr key={r.id}>
                      <td className="px-3 py-2 font-semibold">{r.subjectName}</td>
                      <td className="px-3 py-2 text-right font-mono">{r.totalScore}/{r.maxScore}</td>
                      <td className="px-3 py-2 text-right font-mono font-bold">{r.grade}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
              {childResults.length > 0 && (
                <p className="mt-3 text-xs font-bold text-[#092D56]">
                  Overall Grade:{' '}
                  {
                    calculateGrade(
                      childResults.reduce((s, r) => s + r.percentage, 0) / childResults.length
                    ).grade
                  }
                </p>
              )}
            </div>
            <div className="no-print mt-5 flex justify-end">
              <button type="button" onClick={() => window.print()} className="inline-flex items-center gap-2 rounded-lg bg-[#092D56] px-4 py-2 text-xs font-semibold text-white">
                <Printer className="h-4 w-4 text-[#F7941D]" />
                <span>{t(lang, 'printReport')}</span>
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
