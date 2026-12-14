import React, { useMemo, useState } from 'react';
import { Bell, CalendarCheck, Check, Download } from 'lucide-react';
import {
  type AttendanceRecord,
  type AttendanceStatus,
  type Language,
  type SchoolClass,
  type Student,
  type UserProfile,
} from '../types';
import { t } from '../i18n';
import { recordAttendanceWithAlert } from '../services/firestoreService';
import { exportToCsv } from '../utils/exportAndGrade';

interface AttendanceModuleProps {
  lang: Language;
  currentUser: UserProfile;
  students: Student[];
  classes: SchoolClass[];
  attendance: AttendanceRecord[];
  onRefresh: () => Promise<void>;
}

export const AttendanceModule: React.FC<AttendanceModuleProps> = ({
  lang,
  currentUser,
  students,
  classes,
  attendance,
  onRefresh,
}) => {
  const canMark = ['super_admin', 'school_admin', 'principal', 'teacher'].includes(currentUser.role);
  const authorizedClasses = useMemo(() => {
    if (currentUser.role === 'teacher') {
      const assigned = currentUser.assignedClassIds || [];
      return classes.filter((c) => assigned.includes(c.id || ''));
    }
    return classes;
  }, [classes, currentUser]);

  const [selectedClassId, setSelectedClassId] = useState(authorizedClasses[0]?.id || classes[0]?.id || '');
  const [selectedDate, setSelectedDate] = useState(new Date().toISOString().slice(0, 10));
  const [selectedMonth, setSelectedMonth] = useState(new Date().toISOString().slice(0, 7));
  const [viewMode, setViewMode] = useState<'daily' | 'monthly'>('daily');
  const [remarksMap, setRemarksMap] = useState<Record<string, string>>({});
  const [savingStudentId, setSavingStudentId] = useState<string | null>(null);
  const [toastMsg, setToastMsg] = useState<string | null>(null);

  const classStudents = useMemo(
    () => students.filter((s) => s.status === 'active' && (!selectedClassId || s.classId === selectedClassId)),
    [students, selectedClassId]
  );

  const attendanceMap = useMemo(() => {
    const map: Record<string, AttendanceRecord> = {};
    for (const rec of attendance) {
      if (rec.date === selectedDate) {
        map[rec.studentId] = rec;
      }
    }
    return map;
  }, [attendance, selectedDate]);

  const monthlyRecords = useMemo(
    () =>
      attendance.filter(
        (a) => a.month === selectedMonth && (!selectedClassId || a.classId === selectedClassId)
      ),
    [attendance, selectedMonth, selectedClassId]
  );

  const handleMark = async (student: Student, status: AttendanceStatus) => {
    if (!student.id) return;
    setSavingStudentId(student.id);
    setToastMsg(null);
    try {
      const remark = remarksMap[student.id] || attendanceMap[student.id]?.remarks || '';
      await recordAttendanceWithAlert(student, selectedDate, status, remark, currentUser);
      await onRefresh();
      if (status === 'absent') {
        setToastMsg(
          student.parentUid
            ? `Marked ${student.fullName} absent — parent absence alert sent automatically.`
            : `Marked ${student.fullName} absent (link a parent Google email in Students to trigger live portal alerts).`
        );
      }
    } finally {
      setSavingStudentId(null);
    }
  };

  const handleExportMonthly = () => {
    exportToCsv(
      `ikhlaas_attendance_${selectedMonth}.csv`,
      ['Date', 'Student Name', 'Class ID', 'Status', 'Remarks', 'Marked By'],
      monthlyRecords.map((a) => [a.date, a.studentName, a.classId, a.status, a.remarks || '', a.markedByName || ''])
    );
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-col justify-between gap-4 sm:flex-row sm:items-center">
        <div>
          <h2 className="font-display text-xl font-bold text-[#092D56]">{t(lang, 'attendance')}</h2>
          <p className="text-sm text-slate-500">
            {lang === 'so'
              ? 'Marka ardayga la qoro inuu maqan yahay, waalidka waxaa si toos ah loogu diraa ogeysiis.'
              : 'Daily roll call & monthly statistics. Marking a student Absent automatically notifies their registered parent.'}
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <div className="flex items-center gap-1 rounded-lg border border-slate-200 bg-slate-50 p-1">
            <button
              type="button"
              onClick={() => setViewMode('daily')}
              className={`rounded-md px-3 py-1.5 text-xs font-semibold ${
                viewMode === 'daily' ? 'bg-[#092D56] text-white' : 'text-slate-600'
              }`}
            >
              Daily Roll Call
            </button>
            <button
              type="button"
              onClick={() => setViewMode('monthly')}
              className={`rounded-md px-3 py-1.5 text-xs font-semibold ${
                viewMode === 'monthly' ? 'bg-[#092D56] text-white' : 'text-slate-600'
              }`}
            >
              Monthly Report
            </button>
          </div>

          <button
            type="button"
            onClick={handleExportMonthly}
            className="inline-flex min-h-[40px] items-center gap-2 rounded-lg border border-slate-200 bg-white px-3.5 py-2 text-xs font-semibold text-[#092D56] hover:bg-slate-50"
          >
            <Download className="h-4 w-4 text-[#F7941D]" />
            <span>{t(lang, 'exportCsv')}</span>
          </button>
        </div>
      </div>

      {toastMsg && (
        <div className="flex items-center gap-2 rounded-xl border border-[#F7941D]/50 bg-amber-50 px-4 py-3 text-sm text-[#092D56]">
          <Bell className="h-4 w-4 shrink-0 text-[#F7941D]" />
          <span>{toastMsg}</span>
        </div>
      )}

      {/* Filter Bar */}
      <div className="grid grid-cols-1 gap-3 rounded-xl border border-slate-200 bg-white p-4 sm:grid-cols-3">
        <div>
          <label className="block text-xs font-semibold text-slate-500">Class</label>
          <select
            value={selectedClassId}
            onChange={(e) => setSelectedClassId(e.target.value)}
            className="mt-1 w-full rounded-lg border border-slate-200 px-3 py-2 text-sm"
          >
            {authorizedClasses.length === 0 ? (
              <option value="">No authorized classes assigned</option>
            ) : (
              authorizedClasses.map((c) => (
                <option key={c.id} value={c.id}>
                  {c.name} ({c.level})
                </option>
              ))
            )}
          </select>
        </div>

        {viewMode === 'daily' ? (
          <div>
            <label className="block text-xs font-semibold text-slate-500">Attendance Date</label>
            <input
              type="date"
              value={selectedDate}
              onChange={(e) => setSelectedDate(e.target.value)}
              className="mt-1 w-full rounded-lg border border-slate-200 px-3 py-2 text-sm"
            />
          </div>
        ) : (
          <div>
            <label className="block text-xs font-semibold text-slate-500">Month</label>
            <input
              type="month"
              value={selectedMonth}
              onChange={(e) => setSelectedMonth(e.target.value)}
              className="mt-1 w-full rounded-lg border border-slate-200 px-3 py-2 text-sm"
            />
          </div>
        )}

        <div className="flex items-end">
          <div className="w-full rounded-lg bg-slate-50 px-4 py-2 text-xs text-slate-600">
            <span className="font-semibold text-[#092D56] tabular-nums">{classStudents.length}</span> active students in class
          </div>
        </div>
      </div>

      {viewMode === 'daily' ? (
        <div className="overflow-hidden rounded-xl border border-slate-200 bg-white">
          <div className="overflow-x-auto">
            <table className="w-full text-left text-sm">
              <thead className="border-b border-slate-200 bg-slate-50 text-xs font-semibold text-slate-600">
                <tr>
                  <th className="px-4 py-3">Student</th>
                  <th className="px-4 py-3">Current Status</th>
                  <th className="px-4 py-3">Remarks</th>
                  {canMark && <th className="px-4 py-3 text-right">Mark Attendance</th>}
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {classStudents.length === 0 ? (
                  <tr>
                    <td colSpan={4} className="px-4 py-8 text-center text-slate-500">
                      No active students found in this class.
                    </td>
                  </tr>
                ) : (
                  classStudents.map((st) => {
                    const rec = st.id ? attendanceMap[st.id] : undefined;
                    const currentStatus = rec?.status;
                    return (
                      <tr key={st.id} className="hover:bg-slate-50/60">
                        <td className="px-4 py-3">
                          <p className="font-semibold text-[#092D56]">{st.fullName}</p>
                          <p className="font-mono text-xs text-slate-500">{st.studentCode}</p>
                        </td>
                        <td className="px-4 py-3">
                          {currentStatus ? (
                            <span
                              className={`inline-flex items-center gap-1 text-xs font-bold capitalize ${
                                currentStatus === 'present'
                                  ? 'text-emerald-700'
                                  : currentStatus === 'absent'
                                    ? 'text-red-600'
                                    : currentStatus === 'late'
                                      ? 'text-[#F7941D]'
                                      : 'text-slate-600'
                              }`}
                            >
                              <Check className="h-3.5 w-3.5" />
                              <span>{t(lang, currentStatus)}</span>
                            </span>
                          ) : (
                            <span className="text-xs text-slate-400">Not marked</span>
                          )}
                        </td>
                        <td className="px-4 py-3">
                          <input
                            type="text"
                            value={remarksMap[st.id!] ?? rec?.remarks ?? ''}
                            onChange={(e) => setRemarksMap({ ...remarksMap, [st.id!]: e.target.value })}
                            placeholder="Optional note..."
                            className="w-full max-w-xs rounded-lg border border-slate-200 px-2.5 py-1.5 text-xs"
                          />
                        </td>
                        {canMark && (
                          <td className="px-4 py-3 text-right">
                            <div className="inline-flex flex-wrap justify-end gap-1.5">
                              {(['present', 'absent', 'late', 'excused'] as AttendanceStatus[]).map((statusKey) => (
                                <button
                                  key={statusKey}
                                  type="button"
                                  disabled={savingStudentId === st.id}
                                  onClick={() => handleMark(st, statusKey)}
                                  className={`min-h-[36px] rounded-lg border px-2.5 py-1 text-xs font-semibold capitalize transition ${
                                    currentStatus === statusKey
                                      ? statusKey === 'absent'
                                        ? 'border-red-600 bg-red-600 text-white'
                                        : statusKey === 'late'
                                          ? 'border-[#F7941D] bg-[#F7941D] text-[#092D56]'
                                          : 'border-[#092D56] bg-[#092D56] text-white'
                                      : 'border-slate-200 bg-white text-slate-700 hover:bg-slate-50'
                                  }`}
                                >
                                  {t(lang, statusKey)}
                                </button>
                              ))}
                            </div>
                          </td>
                        )}
                      </tr>
                    );
                  })
                )}
              </tbody>
            </table>
          </div>
        </div>
      ) : (
        <div className="overflow-hidden rounded-xl border border-slate-200 bg-white">
          <div className="overflow-x-auto">
            <table className="w-full text-left text-sm">
              <thead className="border-b border-slate-200 bg-slate-50 text-xs font-semibold text-slate-600">
                <tr>
                  <th className="px-4 py-3">Student</th>
                  <th className="px-4 py-3 text-right">Present</th>
                  <th className="px-4 py-3 text-right">Absent</th>
                  <th className="px-4 py-3 text-right">Late</th>
                  <th className="px-4 py-3 text-right">Excused</th>
                  <th className="px-4 py-3 text-right">Attendance Rate</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {classStudents.map((st) => {
                  const stRecs = monthlyRecords.filter((r) => r.studentId === st.id);
                  const present = stRecs.filter((r) => r.status === 'present').length;
                  const absent = stRecs.filter((r) => r.status === 'absent').length;
                  const late = stRecs.filter((r) => r.status === 'late').length;
                  const excused = stRecs.filter((r) => r.status === 'excused').length;
                  const rate = stRecs.length > 0 ? Math.round(((present + late) / stRecs.length) * 100) : 0;
                  return (
                    <tr key={st.id}>
                      <td className="px-4 py-3 font-medium text-[#092D56]">
                        <div className="flex items-center gap-2">
                          <CalendarCheck className="h-4 w-4 text-[#F7941D]" />
                          <span>{st.fullName}</span>
                        </div>
                      </td>
                      <td className="px-4 py-3 text-right font-mono tabular-nums">{present}</td>
                      <td className="px-4 py-3 text-right font-mono text-red-600 tabular-nums">{absent}</td>
                      <td className="px-4 py-3 text-right font-mono text-[#F7941D] tabular-nums">{late}</td>
                      <td className="px-4 py-3 text-right font-mono tabular-nums">{excused}</td>
                      <td className="px-4 py-3 text-right font-mono font-bold text-[#092D56] tabular-nums">{rate}%</td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        </div>
      )}
    </div>
  );
};
