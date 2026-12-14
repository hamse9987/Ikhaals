import React, { useState } from 'react';
import {
  Bell,
  Download,
  Megaphone,
  MessageSquare,
  Send,
  Settings,
  Shield,
  Sparkles,
  UserCheck,
} from 'lucide-react';
import {
  SCHOOL_LOGO_PATH,
  SCHOOL_NAME,
  SCHOOL_SLOGAN,
  type Announcement,
  type AttendanceRecord,
  type AuditLog,
  type DirectMessage,
  type ExamResult,
  type ExpenseRecord,
  type Language,
  type NotificationItem,
  type PaymentRecord,
  type RoleInvite,
  type SchoolClass,
  type SchoolSettings,
  type Student,
  type Teacher,
  type UserProfile,
  type UserRole,
} from '../types';
import { ROLE_LABELS, t } from '../i18n';
import {
  COLLECTIONS,
  createRecord,
  linkParentAccountToStudent,
  logAuditAction,
  saveSchoolSettings,
  updateRecord,
  upsertRoleInvite,
} from '../services/firestoreService';
import { exportToCsv, requestPushPermission } from '../utils/exportAndGrade';

interface CommsAndSettingsProps {
  mode: 'announcements' | 'notifications' | 'messages' | 'reports' | 'users' | 'auditLogs' | 'settings';
  lang: Language;
  currentUser: UserProfile;
  schoolSettings: SchoolSettings | null;
  classes: SchoolClass[];
  students: Student[];
  teachers: Teacher[];
  usersList: UserProfile[];
  roleInvites: RoleInvite[];
  announcements: Announcement[];
  notifications: NotificationItem[];
  messages: DirectMessage[];
  attendance: AttendanceRecord[];
  results: ExamResult[];
  payments: PaymentRecord[];
  expenses: ExpenseRecord[];
  auditLogs: AuditLog[];
  onRefresh: () => Promise<void>;
}

export const CommsAndSettingsModule: React.FC<CommsAndSettingsProps> = ({
  mode,
  lang,
  currentUser,
  schoolSettings,
  classes,
  students,
  teachers,
  usersList,
  roleInvites,
  announcements,
  notifications,
  messages,
  attendance,
  results,
  payments,
  expenses,
  auditLogs,
  onRefresh,
}) => {
  const isAdmin = ['super_admin', 'school_admin', 'principal'].includes(currentUser.role);

  // Announcements state
  const [annTitle, setAnnTitle] = useState('');
  const [annTitleSo, setAnnTitleSo] = useState('');
  const [annBody, setAnnBody] = useState('');
  const [annBodySo, setAnnBodySo] = useState('');
  const [annPriority, setAnnPriority] = useState<Announcement['priority']>('normal');
  const [annAudience, setAnnAudience] = useState<Announcement['targetAudience']>('all');
  const [translating, setTranslating] = useState(false);

  // Messages state
  const [replyRecipientUid, setReplyRecipientUid] = useState('');
  const [replyRecipientName, setReplyRecipientName] = useState('');
  const [replyText, setReplyText] = useState('');

  // Role invite & user assignment state
  const [invEmail, setInvEmail] = useState('');
  const [invName, setInvName] = useState('');
  const [invRole, setInvRole] = useState<UserRole>('teacher');
  const [invClassIds, setInvClassIds] = useState<string[]>([]);
  const [linkStudentId, setLinkStudentId] = useState('');
  const [linkParentEmail, setLinkParentEmail] = useState('');

  // School settings state
  const [setSchoolName, setSetSchoolName] = useState(schoolSettings?.name || SCHOOL_NAME);
  const [setSlogan, setSetSlogan] = useState(schoolSettings?.slogan || SCHOOL_SLOGAN);
  const [setPhone, setSetPhone] = useState(schoolSettings?.phone || '+252 61 500 0000');
  const [setEmail, setSetEmail] = useState(schoolSettings?.email || 'info@ikhlaasschool.edu.so');
  const [setAddress, setSetAddress] = useState(schoolSettings?.address || 'Mogadishu, Somalia');
  const [setTerm, setSetTerm] = useState(schoolSettings?.currentTerm || 'Term 1');
  const [setPassMark, setSetPassMark] = useState(schoolSettings?.passMarkPercent ?? 50);
  const [setDefaultLang, setSetDefaultLang] = useState<Language>(schoolSettings?.defaultLanguage || 'en');
  const [setAbsenceAlerts, setSetAbsenceAlerts] = useState(schoolSettings?.enableAbsenceAlerts ?? true);

  const [pushStatus, setPushStatus] = useState<string>(
    typeof window !== 'undefined' && 'Notification' in window ? Notification.permission : 'unsupported'
  );
  const [saving, setSaving] = useState(false);
  const [feedbackMsg, setFeedbackMsg] = useState<string | null>(null);

  const handleTranslateAnnouncement = async () => {
    if (!annBody.trim()) return;
    setTranslating(true);
    try {
      const res = await fetch('/api/ai/translate', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ title: annTitle, body: annBody, targetLanguage: 'so' }),
      });
      const data = (await res.json()) as { translatedTitle?: string; translatedBody?: string; error?: string };
      if (res.ok) {
        setAnnTitleSo(data.translatedTitle || '');
        setAnnBodySo(data.translatedBody || '');
      } else {
        setFeedbackMsg(data.error || 'Translation unavailable.');
      }
    } finally {
      setTranslating(false);
    }
  };

  const handleCreateAnnouncement = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!annTitle.trim() || !annBody.trim()) return;
    setSaving(true);
    try {
      await createRecord(COLLECTIONS.announcements, 'ann', {
        title: annTitle.trim(),
        titleSomali: annTitleSo.trim(),
        body: annBody.trim(),
        bodySomali: annBodySo.trim(),
        priority: annPriority,
        targetAudience: annAudience,
        authorUid: currentUser.uid,
        authorName: currentUser.displayName,
      });
      setAnnTitle('');
      setAnnTitleSo('');
      setAnnBody('');
      setAnnBodySo('');
      await onRefresh();
    } finally {
      setSaving(false);
    }
  };

  const handleSendMessage = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!replyRecipientUid || !replyText.trim()) return;
    setSaving(true);
    try {
      await createRecord(COLLECTIONS.messages, 'msg', {
        senderUid: currentUser.uid,
        senderName: currentUser.displayName,
        senderRole: currentUser.role,
        recipientUid: replyRecipientUid,
        recipientName: replyRecipientName || 'Recipient',
        body: replyText.trim(),
        read: false,
      });
      setReplyText('');
      await onRefresh();
    } finally {
      setSaving(false);
    }
  };

  const handleCreateInvite = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!invEmail.trim()) return;
    setSaving(true);
    setFeedbackMsg(null);
    try {
      await upsertRoleInvite(invEmail, {
        role: invRole,
        displayName: invName.trim() || invEmail.split('@')[0],
        assignedClassIds: invClassIds,
        createdByUid: currentUser.uid,
      });
      await logAuditAction(currentUser, 'ASSIGN_ROLE_INVITE', COLLECTIONS.role_invites, invEmail.trim().toLowerCase(), `Assigned role ${invRole} to ${invEmail}`);
      setInvEmail('');
      setInvName('');
      setInvClassIds([]);
      setFeedbackMsg('Role pre-authorization saved. When this user signs in with Google, their role applies automatically.');
      await onRefresh();
    } finally {
      setSaving(false);
    }
  };

  const handleLinkParent = async (e: React.FormEvent) => {
    e.preventDefault();
    const st = students.find((s) => s.id === linkStudentId);
    if (!st || !linkParentEmail.trim()) return;
    setSaving(true);
    setFeedbackMsg(null);
    try {
      await linkParentAccountToStudent(st, linkParentEmail, currentUser);
      setLinkParentEmail('');
      setFeedbackMsg(`Linked ${linkParentEmail} to ${st.fullName}.`);
      await onRefresh();
    } finally {
      setSaving(false);
    }
  };

  const handleSaveSettings = async (e: React.FormEvent) => {
    e.preventDefault();
    setSaving(true);
    setFeedbackMsg(null);
    try {
      await saveSchoolSettings(
        {
          schoolId: 'ikhlaas-main',
          name: setSchoolName.trim(),
          slogan: setSlogan.trim(),
          phone: setPhone.trim(),
          email: setEmail.trim(),
          address: setAddress.trim(),
          currentTerm: setTerm.trim(),
          passMarkPercent: Number(setPassMark) || 50,
          defaultLanguage: setDefaultLang,
          enableAbsenceAlerts: setAbsenceAlerts,
          enablePushAlerts: pushStatus === 'granted',
        },
        !schoolSettings
      );
      await logAuditAction(currentUser, 'UPDATE_SETTINGS', 'schools', 'ikhlaas-main', 'Updated school settings');
      setFeedbackMsg('School settings saved to Firestore.');
      await onRefresh();
    } finally {
      setSaving(false);
    }
  };

  // ANNOUNCEMENTS VIEW
  if (mode === 'announcements') {
    return (
      <div className="grid grid-cols-1 gap-6 lg:grid-cols-12">
        {isAdmin && (
          <form onSubmit={handleCreateAnnouncement} className="rounded-xl border border-slate-200 bg-white p-5 space-y-3 lg:col-span-5">
            <h3 className="flex items-center gap-2 font-display text-base font-bold text-[#092D56]">
              <Megaphone className="h-4 w-4 text-[#F7941D]" />
              <span>Publish Announcement</span>
            </h3>
            {feedbackMsg && <p className="text-xs text-amber-800">{feedbackMsg}</p>}
            <input required value={annTitle} onChange={(e) => setAnnTitle(e.target.value)} placeholder="Title (English)" className="w-full rounded-lg border border-slate-200 px-3 py-2 text-sm" />
            <textarea required rows={3} value={annBody} onChange={(e) => setAnnBody(e.target.value)} placeholder="Announcement message (English)" className="w-full rounded-lg border border-slate-200 px-3 py-2 text-sm" />
            <button
              type="button"
              onClick={handleTranslateAnnouncement}
              disabled={translating}
              className="inline-flex items-center gap-1.5 rounded-lg border border-slate-200 px-3 py-1.5 text-xs font-semibold text-[#092D56] hover:bg-slate-50"
            >
              <Sparkles className="h-3.5 w-3.5 text-[#F7941D]" />
              <span>{translating ? 'Translating...' : 'AI Translate to Somali'}</span>
            </button>
            <input value={annTitleSo} onChange={(e) => setAnnTitleSo(e.target.value)} placeholder="Title (Somali — optional)" className="w-full rounded-lg border border-slate-200 px-3 py-2 text-sm" />
            <textarea rows={2} value={annBodySo} onChange={(e) => setAnnBodySo(e.target.value)} placeholder="Message (Somali — optional)" className="w-full rounded-lg border border-slate-200 px-3 py-2 text-sm" />
            <div className="grid grid-cols-2 gap-2">
              <select value={annPriority} onChange={(e) => setAnnPriority(e.target.value as Announcement['priority'])} className="rounded-lg border border-slate-200 px-3 py-2 text-sm">
                <option value="normal">Normal</option>
                <option value="important">Important</option>
                <option value="emergency">Emergency</option>
              </select>
              <select value={annAudience} onChange={(e) => setAnnAudience(e.target.value as Announcement['targetAudience'])} className="rounded-lg border border-slate-200 px-3 py-2 text-sm">
                <option value="all">All Users</option>
                <option value="parents">Parents</option>
                <option value="teachers">Teachers</option>
                <option value="students">Students</option>
              </select>
            </div>
            <button type="submit" disabled={saving} className="w-full rounded-lg bg-[#092D56] py-2.5 text-xs font-semibold text-white">
              Publish Announcement
            </button>
          </form>
        )}

        <div className={`space-y-3 ${isAdmin ? 'lg:col-span-7' : 'lg:col-span-12'}`}>
          {announcements.map((ann) => (
            <div key={ann.id} className="rounded-xl border border-slate-200 bg-white p-5">
              <div className="flex items-center gap-2 text-xs text-slate-500">
                <span className={ann.priority === 'emergency' ? 'font-bold text-red-600' : 'font-bold text-[#F7941D]'}>
                  {ann.priority.toUpperCase()}
                </span>
                <span>·</span>
                <span>Audience: {ann.targetAudience}</span>
                <span>·</span>
                <span>{ann.authorName}</span>
              </div>
              <h4 className="mt-1 font-display text-base font-bold text-[#092D56]">
                {lang === 'so' && ann.titleSomali ? ann.titleSomali : ann.title}
              </h4>
              <p className="mt-2 text-sm text-slate-600 whitespace-pre-line">
                {lang === 'so' && ann.bodySomali ? ann.bodySomali : ann.body}
              </p>
            </div>
          ))}
        </div>
      </div>
    );
  }

  // NOTIFICATIONS VIEW
  if (mode === 'notifications') {
    return (
      <div className="space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-4 rounded-xl border border-slate-200 bg-white p-5">
          <div>
            <h3 className="font-display text-base font-bold text-[#092D56]">{t(lang, 'notifications')}</h3>
            <p className="text-xs text-slate-500">
              Real-time absence alerts, published results, fee receipts, and direct messages.
            </p>
          </div>
          <button
            type="button"
            onClick={async () => {
              const res = await requestPushPermission();
              setPushStatus(res);
            }}
            className="inline-flex items-center gap-2 rounded-lg bg-[#F7941D] px-4 py-2 text-xs font-bold text-[#092D56]"
          >
            <Bell className="h-4 w-4" />
            <span>Push Alerts: {pushStatus}</span>
          </button>
        </div>

        <div className="divide-y divide-slate-100 rounded-xl border border-slate-200 bg-white">
          {notifications.length === 0 ? (
            <p className="p-8 text-center text-sm text-slate-500">No notifications yet.</p>
          ) : (
            notifications.map((n) => (
              <div key={n.id} className={`flex items-start justify-between gap-4 p-4 ${n.read ? 'bg-white' : 'bg-amber-50/40'}`}>
                <div>
                  <p className="text-xs font-bold uppercase text-[#F7941D]">{n.type}</p>
                  <p className="mt-0.5 font-display text-sm font-bold text-[#092D56]">
                    {lang === 'so' && n.titleSomali ? n.titleSomali : n.title}
                  </p>
                  <p className="mt-1 text-xs text-slate-600">
                    {lang === 'so' && n.messageSomali ? n.messageSomali : n.message}
                  </p>
                </div>
                {!n.read && (
                  <button
                    type="button"
                    onClick={async () => {
                      await updateRecord(COLLECTIONS.notifications, n.id!, { read: true });
                      await onRefresh();
                    }}
                    className="rounded-lg border border-slate-200 px-3 py-1 text-xs font-semibold text-[#092D56] whitespace-nowrap"
                  >
                    Mark Read
                  </button>
                )}
              </div>
            ))
          )}
        </div>
      </div>
    );
  }

  // DIRECT MESSAGES VIEW
  if (mode === 'messages') {
    return (
      <div className="grid grid-cols-1 gap-6 lg:grid-cols-12">
        <form onSubmit={handleSendMessage} className="rounded-xl border border-slate-200 bg-white p-5 space-y-3 lg:col-span-5">
          <h3 className="flex items-center gap-2 font-display text-base font-bold text-[#092D56]">
            <MessageSquare className="h-4 w-4 text-[#F7941D]" />
            <span>Direct Message</span>
          </h3>
          <input
            required
            value={replyRecipientUid}
            onChange={(e) => setReplyRecipientUid(e.target.value)}
            placeholder="Recipient User UID (or click Reply on a thread)"
            className="w-full rounded-lg border border-slate-200 px-3 py-2 font-mono text-xs"
          />
          <input
            value={replyRecipientName}
            onChange={(e) => setReplyRecipientName(e.target.value)}
            placeholder="Recipient Name"
            className="w-full rounded-lg border border-slate-200 px-3 py-2 text-sm"
          />
          <textarea
            required
            rows={4}
            value={replyText}
            onChange={(e) => setReplyText(e.target.value)}
            placeholder="Write message..."
            className="w-full rounded-lg border border-slate-200 px-3 py-2 text-sm"
          />
          <button type="submit" disabled={saving} className="inline-flex w-full items-center justify-center gap-2 rounded-lg bg-[#092D56] py-2 text-xs font-semibold text-white">
            <Send className="h-4 w-4 text-[#F7941D]" />
            <span>Send Message</span>
          </button>
        </form>

        <div className="rounded-xl border border-slate-200 bg-white p-5 lg:col-span-7">
          <h3 className="font-display text-base font-bold text-[#092D56]">Inbox & Sent</h3>
          <div className="mt-3 divide-y divide-slate-100">
            {messages.length === 0 ? (
              <p className="py-6 text-sm text-slate-500">No direct messages yet.</p>
            ) : (
              messages.map((m) => (
                <div key={m.id} className="py-3 text-sm">
                  <div className="flex items-center justify-between text-xs text-slate-500">
                    <span className="font-bold text-[#092D56]">
                      {m.senderName} ({m.senderRole}) → {m.recipientName}
                    </span>
                    {m.senderUid !== currentUser.uid && (
                      <button
                        type="button"
                        onClick={() => {
                          setReplyRecipientUid(m.senderUid);
                          setReplyRecipientName(m.senderName);
                        }}
                        className="font-semibold text-[#F7941D] hover:underline"
                      >
                        Reply
                      </button>
                    )}
                  </div>
                  <p className="mt-1 text-slate-700">{m.body}</p>
                </div>
              ))
            )}
          </div>
        </div>
      </div>
    );
  }

  // REPORTS HUB
  if (mode === 'reports') {
    const reports = [
      {
        title: 'Student Directory Export',
        count: `${students.length} students`,
        onExport: () =>
          exportToCsv(
            'ikhlaas_students_report.csv',
            ['ID', 'Name', 'Level', 'Class', 'Parent', 'Phone', 'Status'],
            students.map((s) => [s.studentCode, s.fullName, s.level, s.className || '', s.parentName, s.parentPhone, s.status])
          ),
      },
      {
        title: 'Teacher Directory Export',
        count: `${teachers.length} teachers`,
        onExport: () =>
          exportToCsv(
            'ikhlaas_teachers_report.csv',
            ['Name', 'Email', 'Phone', 'Qualifications', 'Status'],
            teachers.map((tr) => [tr.fullName, tr.email, tr.phone, tr.qualifications || '', tr.status])
          ),
      },
      {
        title: 'Attendance Records Export',
        count: `${attendance.length} logs`,
        onExport: () =>
          exportToCsv(
            'ikhlaas_attendance_report.csv',
            ['Date', 'Student', 'Class ID', 'Status', 'Remarks'],
            attendance.map((a) => [a.date, a.studentName, a.classId, a.status, a.remarks || ''])
          ),
      },
      {
        title: 'Examination Results Export',
        count: `${results.length} marks`,
        onExport: () =>
          exportToCsv(
            'ikhlaas_exam_results_report.csv',
            ['Exam', 'Student', 'Subject', 'Total', 'Max', 'Percent', 'Grade', 'Passed'],
            results.map((r) => [r.examTitle || '', r.studentName, r.subjectName, r.totalScore, r.maxScore, r.percentage, r.grade, r.passed])
          ),
      },
      {
        title: 'Fee Payments & Balances Export',
        count: `${payments.length} receipts`,
        onExport: () =>
          exportToCsv(
            'ikhlaas_fee_report.csv',
            ['Receipt', 'Student', 'Type', 'Paid', 'Balance', 'Method', 'Verification'],
            payments.map((p) => [p.receiptNumber, p.studentName, p.feeType, p.amountPaid, p.balance, p.paymentMethod, p.verificationStatus])
          ),
      },
      {
        title: 'Expenses Ledger Export',
        count: `${expenses.length} entries`,
        onExport: () =>
          exportToCsv(
            'ikhlaas_expenses_report.csv',
            ['Date', 'Title', 'Category', 'Amount', 'Vendor'],
            expenses.map((ex) => [ex.date, ex.title, ex.category, ex.amount, ex.vendor || ''])
          ),
      },
    ];

    return (
      <div className="space-y-6">
        <div className="flex items-center gap-3 rounded-xl border border-slate-200 bg-white p-5">
          <img src={SCHOOL_LOGO_PATH} alt={SCHOOL_NAME} className="h-11 w-11 rounded-full border border-slate-200 object-cover" />
          <div>
            <h2 className="font-display text-lg font-bold text-[#092D56]">{t(lang, 'reports')}</h2>
            <p className="text-xs text-slate-500">Download Excel-compatible CSV spreadsheets or print formatted school reports.</p>
          </div>
        </div>
        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-3">
          {reports.map((rep) => (
            <div key={rep.title} className="flex flex-col justify-between rounded-xl border border-slate-200 bg-white p-5">
              <div>
                <h3 className="font-display text-base font-bold text-[#092D56]">{rep.title}</h3>
                <p className="mt-1 font-mono text-xs text-slate-500 tabular-nums">{rep.count}</p>
              </div>
              <button
                type="button"
                onClick={rep.onExport}
                className="mt-4 inline-flex items-center justify-center gap-2 rounded-lg bg-[#092D56] px-4 py-2 text-xs font-semibold text-white hover:bg-[#0F3E73]"
              >
                <Download className="h-4 w-4 text-[#F7941D]" />
                <span>{t(lang, 'exportCsv')}</span>
              </button>
            </div>
          ))}
        </div>
      </div>
    );
  }

  // USERS & ROLE PERMISSIONS + PARENT-CHILD LINKING
  if (mode === 'users') {
    return (
      <div className="space-y-6">
        {feedbackMsg && (
          <div className="rounded-xl border border-emerald-200 bg-emerald-50 px-4 py-3 text-sm text-emerald-900">
            {feedbackMsg}
          </div>
        )}

        <div className="grid grid-cols-1 gap-6 lg:grid-cols-12">
          <form onSubmit={handleCreateInvite} className="rounded-xl border border-slate-200 bg-white p-5 space-y-3 lg:col-span-6">
            <h3 className="flex items-center gap-2 font-display text-base font-bold text-[#092D56]">
              <UserCheck className="h-4 w-4 text-[#F7941D]" />
              <span>Assign Role by Google Email</span>
            </h3>
            <input required type="email" value={invEmail} onChange={(e) => setInvEmail(e.target.value)} placeholder="User Google Email" className="w-full rounded-lg border border-slate-200 px-3 py-2 text-sm" />
            <input value={invName} onChange={(e) => setInvName(e.target.value)} placeholder="Full Name" className="w-full rounded-lg border border-slate-200 px-3 py-2 text-sm" />
            <select value={invRole} onChange={(e) => setInvRole(e.target.value as UserRole)} className="w-full rounded-lg border border-slate-200 px-3 py-2 text-sm">
              {Object.entries(ROLE_LABELS).map(([roleKey, labels]) => (
                <option key={roleKey} value={roleKey}>{labels.en}</option>
              ))}
            </select>
            {invRole === 'teacher' && (
              <div>
                <p className="text-xs font-semibold text-slate-600">Authorized Classes for Teacher</p>
                <div className="mt-1.5 flex flex-wrap gap-1.5">
                  {classes.map((c) => (
                    <button
                      key={c.id}
                      type="button"
                      onClick={() =>
                        setInvClassIds((prev) =>
                          prev.includes(c.id!) ? prev.filter((x) => x !== c.id) : [...prev, c.id!]
                        )
                      }
                      className={`rounded border px-2 py-1 text-xs ${
                        invClassIds.includes(c.id!) ? 'border-[#092D56] bg-[#092D56] text-white' : 'border-slate-200'
                      }`}
                    >
                      {c.name}
                    </button>
                  ))}
                </div>
              </div>
            )}
            <button type="submit" disabled={saving} className="w-full rounded-lg bg-[#092D56] py-2 text-xs font-semibold text-white">
              Save Pre-Authorized Role
            </button>
          </form>

          <form onSubmit={handleLinkParent} className="rounded-xl border border-slate-200 bg-white p-5 space-y-3 lg:col-span-6">
            <h3 className="font-display text-base font-bold text-[#092D56]">Link Parent Account to Student</h3>
            <p className="text-xs text-slate-500">
              Securely verifies parent-child ownership so the parent only accesses their own children.
            </p>
            <select required value={linkStudentId} onChange={(e) => setLinkStudentId(e.target.value)} className="w-full rounded-lg border border-slate-200 px-3 py-2 text-sm">
              <option value="">Select Student...</option>
              {students.map((s) => (
                <option key={s.id} value={s.id}>{s.fullName} ({s.studentCode})</option>
              ))}
            </select>
            <input required type="email" value={linkParentEmail} onChange={(e) => setLinkParentEmail(e.target.value)} placeholder="Parent Google Email" className="w-full rounded-lg border border-slate-200 px-3 py-2 text-sm" />
            <button type="submit" disabled={saving} className="w-full rounded-lg bg-[#F7941D] py-2 text-xs font-bold text-[#092D56]">
              Verify & Link Parent to Child
            </button>
          </form>
        </div>

        <div className="overflow-hidden rounded-xl border border-slate-200 bg-white">
          <div className="border-b border-slate-200 px-5 py-3 font-display text-sm font-bold text-[#092D56]">
            Active Accounts ({usersList.length}) · Pre-Authorized Invites ({roleInvites.length})
          </div>
          <div className="overflow-x-auto">
            <table className="w-full text-left text-sm">
              <thead className="border-b border-slate-200 bg-slate-50 text-xs font-semibold text-slate-600">
                <tr>
                  <th className="px-4 py-3">User</th>
                  <th className="px-4 py-3">Email</th>
                  <th className="px-4 py-3">Role</th>
                  <th className="px-4 py-3">Status</th>
                  <th className="px-4 py-3 text-right">Change Role</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {usersList.map((u) => (
                  <tr key={u.id}>
                    <td className="px-4 py-3 font-semibold text-[#092D56]">{u.displayName}</td>
                    <td className="px-4 py-3 font-mono text-xs text-slate-600">{u.email}</td>
                    <td className="px-4 py-3 text-xs font-bold text-[#092D56]">{ROLE_LABELS[u.role]?.en || u.role}</td>
                    <td className="px-4 py-3 text-xs capitalize text-emerald-700">{u.status}</td>
                    <td className="px-4 py-3 text-right">
                      <select
                        value={u.role}
                        onChange={async (e) => {
                          const newRole = e.target.value as UserRole;
                          await updateRecord(COLLECTIONS.users, u.uid, { role: newRole });
                          await logAuditAction(currentUser, 'CHANGE_USER_ROLE', COLLECTIONS.users, u.uid, `Changed ${u.email} role to ${newRole}`);
                          await onRefresh();
                        }}
                        className="rounded border border-slate-200 px-2 py-1 text-xs"
                      >
                        {Object.entries(ROLE_LABELS).map(([k, lbl]) => (
                          <option key={k} value={k}>{lbl.en}</option>
                        ))}
                      </select>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      </div>
    );
  }

  // AUDIT LOGS
  if (mode === 'auditLogs') {
    return (
      <div className="overflow-hidden rounded-xl border border-slate-200 bg-white">
        <div className="flex items-center gap-2 border-b border-slate-200 px-5 py-4">
          <Shield className="h-4 w-4 text-[#F7941D]" />
          <h3 className="font-display text-base font-bold text-[#092D56]">{t(lang, 'auditLogs')}</h3>
        </div>
        <div className="overflow-x-auto">
          <table className="w-full text-left text-xs">
            <thead className="border-b border-slate-200 bg-slate-50 font-semibold text-slate-600">
              <tr>
                <th className="px-4 py-3">Action</th>
                <th className="px-4 py-3">Actor</th>
                <th className="px-4 py-3">Collection</th>
                <th className="px-4 py-3">Details</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {auditLogs.map((l) => (
                <tr key={l.id}>
                  <td className="px-4 py-3 font-mono font-bold text-[#092D56]">{l.action}</td>
                  <td className="px-4 py-3 text-slate-600">{l.actorEmail} ({l.actorRole})</td>
                  <td className="px-4 py-3 font-mono text-slate-500">{l.targetCollection}</td>
                  <td className="px-4 py-3 text-slate-700">{l.details}</td>
                </tr>
              ))}
              {auditLogs.length === 0 && (
                <tr>
                  <td colSpan={4} className="px-4 py-6 text-center text-slate-500">No audit entries logged yet.</td>
                </tr>
              )}
            </tbody>
          </table>
        </div>
      </div>
    );
  }

  // SCHOOL SETTINGS
  return (
    <form onSubmit={handleSaveSettings} className="mx-auto max-w-2xl rounded-xl border border-slate-200 bg-white p-6 space-y-4">
      <div className="flex items-center gap-3 border-b border-slate-100 pb-4">
        <img src={SCHOOL_LOGO_PATH} alt={SCHOOL_NAME} className="h-12 w-12 rounded-full border border-slate-200 object-cover" />
        <div>
          <h3 className="flex items-center gap-2 font-display text-lg font-bold text-[#092D56]">
            <Settings className="h-4 w-4 text-[#F7941D]" />
            <span>{t(lang, 'settings')}</span>
          </h3>
          <p className="text-xs text-slate-500">Official School Identity, Grading Configuration & Notifications</p>
        </div>
      </div>

      {feedbackMsg && (
        <div className="rounded-lg border border-emerald-200 bg-emerald-50 px-4 py-2.5 text-sm text-emerald-800">
          {feedbackMsg}
        </div>
      )}

      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
        <div className="sm:col-span-2">
          <label className="text-xs font-semibold text-slate-600">School Name</label>
          <input required value={setSchoolName} onChange={(e) => setSetSchoolName(e.target.value)} className="mt-1 w-full rounded-lg border border-slate-200 px-3 py-2 text-sm" />
        </div>
        <div className="sm:col-span-2">
          <label className="text-xs font-semibold text-slate-600">Official Slogan</label>
          <input required value={setSlogan} onChange={(e) => setSetSlogan(e.target.value)} className="mt-1 w-full rounded-lg border border-slate-200 px-3 py-2 text-sm" />
        </div>
        <div>
          <label className="text-xs font-semibold text-slate-600">School Phone</label>
          <input value={setPhone} onChange={(e) => setSetPhone(e.target.value)} className="mt-1 w-full rounded-lg border border-slate-200 px-3 py-2 text-sm" />
        </div>
        <div>
          <label className="text-xs font-semibold text-slate-600">School Email</label>
          <input value={setEmail} onChange={(e) => setSetEmail(e.target.value)} className="mt-1 w-full rounded-lg border border-slate-200 px-3 py-2 text-sm" />
        </div>
        <div>
          <label className="text-xs font-semibold text-slate-600">Address</label>
          <input value={setAddress} onChange={(e) => setSetAddress(e.target.value)} className="mt-1 w-full rounded-lg border border-slate-200 px-3 py-2 text-sm" />
        </div>
        <div>
          <label className="text-xs font-semibold text-slate-600">Current Term</label>
          <input value={setTerm} onChange={(e) => setSetTerm(e.target.value)} className="mt-1 w-full rounded-lg border border-slate-200 px-3 py-2 text-sm" />
        </div>
        <div>
          <label className="text-xs font-semibold text-slate-600">Default Pass Mark (%)</label>
          <input type="number" min={1} max={100} value={setPassMark} onChange={(e) => setSetPassMark(Number(e.target.value))} className="mt-1 w-full rounded-lg border border-slate-200 px-3 py-2 text-sm" />
        </div>
        <div>
          <label className="text-xs font-semibold text-slate-600">Default Language</label>
          <select value={setDefaultLang} onChange={(e) => setSetDefaultLang(e.target.value as Language)} className="mt-1 w-full rounded-lg border border-slate-200 px-3 py-2 text-sm">
            <option value="en">English</option>
            <option value="so">Somali (Af-Soomaali)</option>
          </select>
        </div>
      </div>

      <label className="flex items-center gap-2 text-sm text-slate-700">
        <input type="checkbox" checked={setAbsenceAlerts} onChange={(e) => setSetAbsenceAlerts(e.target.checked)} />
        <span>Automatically notify parents when a student is marked absent</span>
      </label>

      <div className="flex justify-end border-t border-slate-100 pt-4">
        <button type="submit" disabled={saving} className="rounded-lg bg-[#092D56] px-6 py-2.5 text-xs font-semibold text-white hover:bg-[#0F3E73]">
          {saving ? 'Saving...' : 'Save School Settings'}
        </button>
      </div>
    </form>
  );
};
