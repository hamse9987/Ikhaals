import React, { useState } from 'react';
import { Calendar, Clock, Download, Plus, Trash2, Users } from 'lucide-react';
import {
  type AcademicYear,
  type Language,
  type SchoolClass,
  type SchoolLevel,
  type Section,
  type Subject,
  type Teacher,
  type TimetableSlot,
  type UserProfile,
} from '../types';
import { t } from '../i18n';
import {
  COLLECTIONS,
  createRecord,
  deleteRecord,
  logAuditAction,
  updateRecord,
  upsertRoleInvite,
} from '../services/firestoreService';
import { exportToCsv } from '../utils/exportAndGrade';

interface AcademicsModuleProps {
  lang: Language;
  currentUser: UserProfile;
  initialSubTab?: 'classes' | 'teachers' | 'subjects' | 'timetables' | 'years';
  classes: SchoolClass[];
  sections: Section[];
  subjects: Subject[];
  teachers: Teacher[];
  timetables: TimetableSlot[];
  academicYears: AcademicYear[];
  onRefresh: () => Promise<void>;
}

export const AcademicsModule: React.FC<AcademicsModuleProps> = ({
  lang,
  currentUser,
  initialSubTab = 'classes',
  classes,
  sections,
  subjects,
  teachers,
  timetables,
  academicYears,
  onRefresh,
}) => {
  const isAdmin = ['super_admin', 'school_admin', 'principal'].includes(currentUser.role);
  const [subTab, setSubTab] = useState<'classes' | 'teachers' | 'subjects' | 'timetables' | 'years'>(initialSubTab);

  // Class & Section form state
  const [className, setClassName] = useState('');
  const [classLevel, setClassLevel] = useState<SchoolLevel>('Primary');
  const [classCapacity, setClassCapacity] = useState(35);
  const [secClassId, setSecClassId] = useState('');
  const [secName, setSecName] = useState('A');
  const [secRoom, setSecRoom] = useState('Room 101');

  // Subject form state
  const [subjName, setSubjName] = useState('');
  const [subjSomali, setSubjSomali] = useState('');
  const [subjCode, setSubjCode] = useState('');
  const [subjClassId, setSubjClassId] = useState('');
  const [subjTeacherId, setSubjTeacherId] = useState('');

  // Teacher form state
  const [teacherName, setTeacherName] = useState('');
  const [teacherEmail, setTeacherEmail] = useState('');
  const [teacherPhone, setTeacherPhone] = useState('');
  const [teacherQual, setTeacherQual] = useState('');
  const [teacherSchedule, setTeacherSchedule] = useState('');
  const [teacherPerf, setTeacherPerf] = useState('');
  const [teacherClassIds, setTeacherClassIds] = useState<string[]>([]);

  // Academic year state
  const [yearName, setYearName] = useState('2026-2027');
  const [yearStart, setYearStart] = useState('2026-09-01');
  const [yearEnd, setYearEnd] = useState('2027-06-30');
  const [yearTerm, setYearTerm] = useState('Term 1');

  // Timetable state
  const [ttClassId, setTtClassId] = useState('');
  const [ttDay, setTtDay] = useState<TimetableSlot['dayOfWeek']>('Saturday');
  const [ttPeriod, setTtPeriod] = useState(1);
  const [ttStart, setTtStart] = useState('07:30');
  const [ttEnd, setTtEnd] = useState('08:15');
  const [ttSubject, setTtSubject] = useState('');
  const [ttTeacher, setTtTeacher] = useState('');
  const [ttRoom, setTtRoom] = useState('');

  const [busy, setBusy] = useState(false);

  const handleAddClass = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!className.trim()) return;
    setBusy(true);
    try {
      const id = await createRecord(COLLECTIONS.classes, 'cls', {
        name: className.trim(),
        level: classLevel,
        capacity: Number(classCapacity) || 35,
      });
      await logAuditAction(currentUser, 'CREATE_CLASS', COLLECTIONS.classes, id, `Created class ${className}`);
      setClassName('');
      await onRefresh();
    } finally {
      setBusy(false);
    }
  };

  const handleAddSection = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!secClassId || !secName.trim()) return;
    setBusy(true);
    try {
      await createRecord(COLLECTIONS.sections, 'sec', {
        classId: secClassId,
        name: secName.trim(),
        roomNumber: secRoom.trim(),
      });
      setSecName('B');
      await onRefresh();
    } finally {
      setBusy(false);
    }
  };

  const handleAddSubject = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!subjName.trim() || !subjClassId) return;
    const cls = classes.find((c) => c.id === subjClassId);
    const tchr = teachers.find((tr) => tr.id === subjTeacherId);
    setBusy(true);
    try {
      await createRecord(COLLECTIONS.subjects, 'sub', {
        name: subjName.trim(),
        nameSomali: subjSomali.trim(),
        code: (subjCode.trim() || subjName.slice(0, 4)).toUpperCase(),
        level: cls?.level || 'Primary',
        classId: subjClassId,
        teacherUid: tchr?.uid || tchr?.id || '',
        teacherName: tchr?.fullName || '',
      });
      setSubjName('');
      setSubjSomali('');
      setSubjCode('');
      await onRefresh();
    } finally {
      setBusy(false);
    }
  };

  const handleAddTeacher = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!teacherName.trim() || !teacherEmail.trim()) return;
    const cleanEmail = teacherEmail.trim().toLowerCase();
    setBusy(true);
    try {
      const id = await createRecord(COLLECTIONS.teachers, 'tch', {
        fullName: teacherName.trim(),
        email: cleanEmail,
        phone: teacherPhone.trim(),
        qualifications: teacherQual.trim(),
        assignedClassIds: teacherClassIds,
        scheduleSummary: teacherSchedule.trim(),
        performanceNotes: teacherPerf.trim(),
        attendanceDaysPresent: 0,
        attendanceDaysTotal: 0,
        status: 'active',
      });
      // Pre-authorize teacher login with class-scoped permissions
      await upsertRoleInvite(cleanEmail, {
        role: 'teacher',
        displayName: teacherName.trim(),
        assignedClassIds: teacherClassIds,
        createdByUid: currentUser.uid,
      });
      await logAuditAction(currentUser, 'REGISTER_TEACHER', COLLECTIONS.teachers, id, `Registered teacher ${teacherName} (${cleanEmail})`);
      setTeacherName('');
      setTeacherEmail('');
      setTeacherPhone('');
      setTeacherQual('');
      setTeacherSchedule('');
      setTeacherPerf('');
      setTeacherClassIds([]);
      await onRefresh();
    } finally {
      setBusy(false);
    }
  };

  const handleAddYear = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!yearName.trim()) return;
    setBusy(true);
    try {
      await createRecord(COLLECTIONS.academic_years, 'ay', {
        name: yearName.trim(),
        startDate: yearStart,
        endDate: yearEnd,
        currentTerm: yearTerm.trim(),
        isActive: true,
      });
      await onRefresh();
    } finally {
      setBusy(false);
    }
  };

  const handleAddTimetable = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!ttClassId || !ttSubject.trim()) return;
    const cls = classes.find((c) => c.id === ttClassId);
    setBusy(true);
    try {
      await createRecord(COLLECTIONS.timetables, 'tt', {
        classId: ttClassId,
        className: cls?.name || '',
        dayOfWeek: ttDay,
        period: Number(ttPeriod) || 1,
        startTime: ttStart,
        endTime: ttEnd,
        subjectName: ttSubject.trim(),
        teacherName: ttTeacher.trim() || 'Assigned Teacher',
        room: ttRoom.trim(),
      });
      setTtSubject('');
      await onRefresh();
    } finally {
      setBusy(false);
    }
  };

  const toggleTeacherClass = (clsId: string) => {
    setTeacherClassIds((prev) =>
      prev.includes(clsId) ? prev.filter((c) => c !== clsId) : [...prev, clsId]
    );
  };

  return (
    <div className="space-y-6">
      {/* Sub-Navigation */}
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div className="flex flex-wrap items-center gap-1 rounded-xl border border-slate-200 bg-slate-50 p-1">
          {(
            [
              ['classes', lang === 'so' ? 'Fasalada & Qaybaha' : 'Classes & Sections'],
              ['subjects', lang === 'so' ? 'Maadooyinka' : 'Subjects'],
              ['teachers', t(lang, 'teachers')],
              ['timetables', t(lang, 'timetable')],
              ['years', lang === 'so' ? 'Sannadaha Waxbarasho' : 'Academic Years'],
            ] as const
          ).map(([key, label]) => (
            <button
              key={key}
              type="button"
              onClick={() => setSubTab(key)}
              className={`rounded-lg px-3.5 py-2 text-xs font-semibold transition whitespace-nowrap shrink-0 ${
                subTab === key
                  ? 'bg-[#092D56] text-white'
                  : 'text-slate-600 hover:text-[#092D56]'
              }`}
            >
              {label}
            </button>
          ))}
        </div>

        {subTab === 'teachers' && (
          <button
            type="button"
            onClick={() =>
              exportToCsv(
                'ikhlaas_teachers.csv',
                ['Name', 'Email', 'Phone', 'Qualifications', 'Schedule', 'Status'],
                teachers.map((tr) => [tr.fullName, tr.email, tr.phone, tr.qualifications || '', tr.scheduleSummary || '', tr.status])
              )
            }
            className="inline-flex items-center gap-2 rounded-lg border border-slate-200 bg-white px-3.5 py-2 text-xs font-semibold text-[#092D56] hover:bg-slate-50"
          >
            <Download className="h-4 w-4 text-[#F7941D]" />
            <span>{t(lang, 'exportCsv')}</span>
          </button>
        )}
      </div>

      {/* CLASSES & SECTIONS */}
      {subTab === 'classes' && (
        <div className="grid grid-cols-1 gap-6 lg:grid-cols-12">
          {isAdmin && (
            <div className="space-y-6 lg:col-span-4">
              <form onSubmit={handleAddClass} className="rounded-xl border border-slate-200 bg-white p-5 space-y-3">
                <h3 className="font-display text-sm font-bold text-[#092D56]">{t(lang, 'addClass')}</h3>
                <input
                  required
                  value={className}
                  onChange={(e) => setClassName(e.target.value)}
                  placeholder="e.g. KG 2, Grade 3, Grade 7"
                  className="w-full rounded-lg border border-slate-200 px-3 py-2 text-sm"
                />
                <div className="grid grid-cols-2 gap-2">
                  <select
                    value={classLevel}
                    onChange={(e) => setClassLevel(e.target.value as SchoolLevel)}
                    className="rounded-lg border border-slate-200 px-3 py-2 text-sm"
                  >
                    <option value="KG">KG</option>
                    <option value="Primary">Primary</option>
                    <option value="Intermediate">Intermediate</option>
                  </select>
                  <input
                    type="number"
                    min={1}
                    max={500}
                    value={classCapacity}
                    onChange={(e) => setClassCapacity(Number(e.target.value))}
                    placeholder="Capacity"
                    className="rounded-lg border border-slate-200 px-3 py-2 text-sm"
                  />
                </div>
                <button
                  type="submit"
                  disabled={busy}
                  className="w-full rounded-lg bg-[#092D56] py-2 text-xs font-semibold text-white hover:bg-[#0F3E73]"
                >
                  Save Class
                </button>
              </form>

              <form onSubmit={handleAddSection} className="rounded-xl border border-slate-200 bg-white p-5 space-y-3">
                <h3 className="font-display text-sm font-bold text-[#092D56]">Add Class Section</h3>
                <select
                  required
                  value={secClassId}
                  onChange={(e) => setSecClassId(e.target.value)}
                  className="w-full rounded-lg border border-slate-200 px-3 py-2 text-sm"
                >
                  <option value="">Select Class...</option>
                  {classes.map((c) => (
                    <option key={c.id} value={c.id}>{c.name}</option>
                  ))}
                </select>
                <div className="grid grid-cols-2 gap-2">
                  <input
                    required
                    value={secName}
                    onChange={(e) => setSecName(e.target.value)}
                    placeholder="Section (e.g. A)"
                    className="rounded-lg border border-slate-200 px-3 py-2 text-sm"
                  />
                  <input
                    value={secRoom}
                    onChange={(e) => setSecRoom(e.target.value)}
                    placeholder="Room No."
                    className="rounded-lg border border-slate-200 px-3 py-2 text-sm"
                  />
                </div>
                <button
                  type="submit"
                  disabled={busy}
                  className="w-full rounded-lg bg-[#F7941D] py-2 text-xs font-bold text-[#092D56] hover:bg-[#E07E0B]"
                >
                  Add Section
                </button>
              </form>
            </div>
          )}

          <div className={isAdmin ? 'lg:col-span-8' : 'lg:col-span-12'}>
            <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
              {classes.map((cls) => {
                const clsSections = sections.filter((s) => s.classId === cls.id);
                return (
                  <div key={cls.id} className="rounded-xl border border-slate-200 bg-white p-5">
                    <div className="flex items-start justify-between">
                      <div>
                        <p className="text-xs font-semibold text-[#F7941D]">{cls.level}</p>
                        <h4 className="mt-1 font-display text-lg font-bold text-[#092D56]">{cls.name}</h4>
                        <p className="mt-1 text-xs text-slate-500 tabular-nums">Capacity: {cls.capacity} students</p>
                      </div>
                      {isAdmin && (
                        <button
                          type="button"
                          onClick={async () => {
                            await deleteRecord(COLLECTIONS.classes, cls.id!);
                            await onRefresh();
                          }}
                          className="rounded-lg p-2 text-slate-400 hover:bg-red-50 hover:text-red-600"
                        >
                          <Trash2 className="h-4 w-4" />
                        </button>
                      )}
                    </div>
                    <div className="mt-4 border-t border-slate-100 pt-3 text-xs text-slate-600">
                      <span className="font-semibold">Sections: </span>
                      {clsSections.length === 0
                        ? 'None added'
                        : clsSections.map((s) => `${s.name}${s.roomNumber ? ` (${s.roomNumber})` : ''}`).join(' · ')}
                    </div>
                  </div>
                );
              })}
            </div>
          </div>
        </div>
      )}

      {/* SUBJECTS */}
      {subTab === 'subjects' && (
        <div className="grid grid-cols-1 gap-6 lg:grid-cols-12">
          {isAdmin && (
            <form onSubmit={handleAddSubject} className="rounded-xl border border-slate-200 bg-white p-5 space-y-3 lg:col-span-4">
              <h3 className="font-display text-sm font-bold text-[#092D56]">Add Subject</h3>
              <input
                required
                value={subjName}
                onChange={(e) => setSubjName(e.target.value)}
                placeholder="Subject Name (e.g. Mathematics)"
                className="w-full rounded-lg border border-slate-200 px-3 py-2 text-sm"
              />
              <input
                value={subjSomali}
                onChange={(e) => setSubjSomali(e.target.value)}
                placeholder="Somali Name (e.g. Xisaab)"
                className="w-full rounded-lg border border-slate-200 px-3 py-2 text-sm"
              />
              <input
                value={subjCode}
                onChange={(e) => setSubjCode(e.target.value)}
                placeholder="Subject Code (e.g. MATH-1)"
                className="w-full rounded-lg border border-slate-200 px-3 py-2 font-mono text-sm"
              />
              <select
                required
                value={subjClassId}
                onChange={(e) => setSubjClassId(e.target.value)}
                className="w-full rounded-lg border border-slate-200 px-3 py-2 text-sm"
              >
                <option value="">Select Class...</option>
                {classes.map((c) => (
                  <option key={c.id} value={c.id}>{c.name} ({c.level})</option>
                ))}
              </select>
              <select
                value={subjTeacherId}
                onChange={(e) => setSubjTeacherId(e.target.value)}
                className="w-full rounded-lg border border-slate-200 px-3 py-2 text-sm"
              >
                <option value="">Assign Teacher (optional)...</option>
                {teachers.map((tr) => (
                  <option key={tr.id} value={tr.id}>{tr.fullName}</option>
                ))}
              </select>
              <button type="submit" disabled={busy} className="w-full rounded-lg bg-[#092D56] py-2 text-xs font-semibold text-white">
                Save Subject
              </button>
            </form>
          )}

          <div className={`overflow-hidden rounded-xl border border-slate-200 bg-white ${isAdmin ? 'lg:col-span-8' : 'lg:col-span-12'}`}>
            <table className="w-full text-left text-sm">
              <thead className="border-b border-slate-200 bg-slate-50 text-xs font-semibold text-slate-600">
                <tr>
                  <th className="px-4 py-3">Code</th>
                  <th className="px-4 py-3">Subject</th>
                  <th className="px-4 py-3">Class / Level</th>
                  <th className="px-4 py-3">Teacher</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {subjects.map((sub) => {
                  const cls = classes.find((c) => c.id === sub.classId);
                  return (
                    <tr key={sub.id}>
                      <td className="px-4 py-3 font-mono text-xs font-semibold text-[#092D56]">{sub.code}</td>
                      <td className="px-4 py-3">
                        <p className="font-semibold text-[#092D56]">{sub.name}</p>
                        {sub.nameSomali && <p className="text-xs text-slate-500">{sub.nameSomali}</p>}
                      </td>
                      <td className="px-4 py-3 text-slate-700">{cls?.name || sub.classId} · {sub.level}</td>
                      <td className="px-4 py-3 text-slate-600">{sub.teacherName || 'Unassigned'}</td>
                    </tr>
                  );
                })}
                {subjects.length === 0 && (
                  <tr>
                    <td colSpan={4} className="px-4 py-6 text-center text-slate-500">No subjects added yet.</td>
                  </tr>
                )}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {/* TEACHERS */}
      {subTab === 'teachers' && (
        <div className="grid grid-cols-1 gap-6 lg:grid-cols-12">
          {isAdmin && (
            <form onSubmit={handleAddTeacher} className="rounded-xl border border-slate-200 bg-white p-5 space-y-3 lg:col-span-4">
              <h3 className="flex items-center gap-2 font-display text-sm font-bold text-[#092D56]">
                <Users className="h-4 w-4 text-[#F7941D]" />
                <span>{t(lang, 'addTeacher')}</span>
              </h3>
              <input
                required
                value={teacherName}
                onChange={(e) => setTeacherName(e.target.value)}
                placeholder="Teacher Full Name"
                className="w-full rounded-lg border border-slate-200 px-3 py-2 text-sm"
              />
              <input
                required
                type="email"
                value={teacherEmail}
                onChange={(e) => setTeacherEmail(e.target.value)}
                placeholder="Google Email (auto-grants Teacher login)"
                className="w-full rounded-lg border border-slate-200 px-3 py-2 text-sm"
              />
              <input
                required
                value={teacherPhone}
                onChange={(e) => setTeacherPhone(e.target.value)}
                placeholder="Phone Number"
                className="w-full rounded-lg border border-slate-200 px-3 py-2 text-sm"
              />
              <input
                value={teacherQual}
                onChange={(e) => setTeacherQual(e.target.value)}
                placeholder="Qualifications (e.g. B.Ed Science)"
                className="w-full rounded-lg border border-slate-200 px-3 py-2 text-sm"
              />
              <input
                value={teacherSchedule}
                onChange={(e) => setTeacherSchedule(e.target.value)}
                placeholder="Work Schedule (e.g. Sat-Thu 07:30-13:00)"
                className="w-full rounded-lg border border-slate-200 px-3 py-2 text-sm"
              />
              <div>
                <p className="text-xs font-semibold text-slate-600">Authorized Classes (Teacher Scope)</p>
                <div className="mt-1.5 flex flex-wrap gap-1.5">
                  {classes.map((c) => (
                    <button
                      key={c.id}
                      type="button"
                      onClick={() => toggleTeacherClass(c.id!)}
                      className={`rounded-md border px-2.5 py-1 text-xs font-medium ${
                        teacherClassIds.includes(c.id!)
                          ? 'border-[#092D56] bg-[#092D56] text-white'
                          : 'border-slate-200 bg-white text-slate-700'
                      }`}
                    >
                      {c.name}
                    </button>
                  ))}
                </div>
              </div>
              <textarea
                rows={2}
                value={teacherPerf}
                onChange={(e) => setTeacherPerf(e.target.value)}
                placeholder="Performance notes"
                className="w-full rounded-lg border border-slate-200 px-3 py-2 text-sm"
              />
              <button type="submit" disabled={busy} className="w-full rounded-lg bg-[#F7941D] py-2 text-xs font-bold text-[#092D56]">
                Save & Authorize Teacher
              </button>
            </form>
          )}

          <div className={`space-y-4 ${isAdmin ? 'lg:col-span-8' : 'lg:col-span-12'}`}>
            {teachers.map((tr) => {
              const clsNames = (tr.assignedClassIds || [])
                .map((id) => classes.find((c) => c.id === id)?.name || id)
                .join(', ');
              return (
                <div key={tr.id} className="rounded-xl border border-slate-200 bg-white p-5">
                  <div className="flex flex-wrap items-start justify-between gap-4">
                    <div>
                      <h4 className="font-display text-base font-bold text-[#092D56]">{tr.fullName}</h4>
                      <p className="mt-0.5 text-xs text-slate-500">
                        {tr.email} · <span className="font-mono">{tr.phone}</span>
                      </p>
                      <p className="mt-2 text-xs text-slate-700">
                        <strong>Qualifications:</strong> {tr.qualifications || 'N/A'} ·{' '}
                        <strong>Schedule:</strong> {tr.scheduleSummary || 'Standard Hours'}
                      </p>
                      <p className="mt-1 text-xs text-slate-700">
                        <strong>Assigned Classes:</strong> {clsNames || 'None assigned'}
                      </p>
                      {tr.performanceNotes && (
                        <p className="mt-1 text-xs text-slate-500">Performance: {tr.performanceNotes}</p>
                      )}
                    </div>
                    {isAdmin && (
                      <div className="flex items-center gap-2">
                        <button
                          type="button"
                          onClick={async () => {
                            await updateRecord(COLLECTIONS.teachers, tr.id!, {
                              attendanceDaysPresent: (tr.attendanceDaysPresent || 0) + 1,
                              attendanceDaysTotal: (tr.attendanceDaysTotal || 0) + 1,
                            });
                            await onRefresh();
                          }}
                          className="rounded-lg border border-slate-200 px-3 py-1.5 text-xs font-semibold text-[#092D56] hover:bg-slate-50"
                        >
                          Mark Present ({tr.attendanceDaysPresent || 0}/{tr.attendanceDaysTotal || 0})
                        </button>
                      </div>
                    )}
                  </div>
                </div>
              );
            })}
            {teachers.length === 0 && (
              <div className="rounded-xl border border-slate-200 bg-white p-8 text-center text-sm text-slate-500">
                No teachers registered yet.
              </div>
            )}
          </div>
        </div>
      )}

      {/* TIMETABLES */}
      {subTab === 'timetables' && (
        <div className="grid grid-cols-1 gap-6 lg:grid-cols-12">
          {isAdmin && (
            <form onSubmit={handleAddTimetable} className="rounded-xl border border-slate-200 bg-white p-5 space-y-3 lg:col-span-4">
              <h3 className="flex items-center gap-2 font-display text-sm font-bold text-[#092D56]">
                <Clock className="h-4 w-4 text-[#F7941D]" />
                <span>Add Timetable Slot</span>
              </h3>
              <select
                required
                value={ttClassId}
                onChange={(e) => setTtClassId(e.target.value)}
                className="w-full rounded-lg border border-slate-200 px-3 py-2 text-sm"
              >
                <option value="">Select Class...</option>
                {classes.map((c) => (
                  <option key={c.id} value={c.id}>{c.name}</option>
                ))}
              </select>
              <div className="grid grid-cols-2 gap-2">
                <select
                  value={ttDay}
                  onChange={(e) => setTtDay(e.target.value as TimetableSlot['dayOfWeek'])}
                  className="rounded-lg border border-slate-200 px-3 py-2 text-sm"
                >
                  {['Saturday', 'Sunday', 'Monday', 'Tuesday', 'Wednesday', 'Thursday'].map((d) => (
                    <option key={d} value={d}>{d}</option>
                  ))}
                </select>
                <input
                  type="number"
                  min={1}
                  max={10}
                  value={ttPeriod}
                  onChange={(e) => setTtPeriod(Number(e.target.value))}
                  placeholder="Period"
                  className="rounded-lg border border-slate-200 px-3 py-2 text-sm"
                />
              </div>
              <div className="grid grid-cols-2 gap-2">
                <input type="time" value={ttStart} onChange={(e) => setTtStart(e.target.value)} className="rounded-lg border border-slate-200 px-3 py-2 text-sm" />
                <input type="time" value={ttEnd} onChange={(e) => setTtEnd(e.target.value)} className="rounded-lg border border-slate-200 px-3 py-2 text-sm" />
              </div>
              <input
                required
                value={ttSubject}
                onChange={(e) => setTtSubject(e.target.value)}
                placeholder="Subject Name"
                className="w-full rounded-lg border border-slate-200 px-3 py-2 text-sm"
              />
              <input
                value={ttTeacher}
                onChange={(e) => setTtTeacher(e.target.value)}
                placeholder="Teacher Name"
                className="w-full rounded-lg border border-slate-200 px-3 py-2 text-sm"
              />
              <input
                value={ttRoom}
                onChange={(e) => setTtRoom(e.target.value)}
                placeholder="Room"
                className="w-full rounded-lg border border-slate-200 px-3 py-2 text-sm"
              />
              <button type="submit" disabled={busy} className="w-full rounded-lg bg-[#092D56] py-2 text-xs font-semibold text-white">
                Add Slot
              </button>
            </form>
          )}

          <div className={`overflow-hidden rounded-xl border border-slate-200 bg-white ${isAdmin ? 'lg:col-span-8' : 'lg:col-span-12'}`}>
            <table className="w-full text-left text-sm">
              <thead className="border-b border-slate-200 bg-slate-50 text-xs font-semibold text-slate-600">
                <tr>
                  <th className="px-4 py-3">Class</th>
                  <th className="px-4 py-3">Day · Period</th>
                  <th className="px-4 py-3">Time</th>
                  <th className="px-4 py-3">Subject</th>
                  <th className="px-4 py-3">Teacher</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {timetables.map((slot) => (
                  <tr key={slot.id}>
                    <td className="px-4 py-3 font-semibold text-[#092D56]">{slot.className || slot.classId}</td>
                    <td className="px-4 py-3 text-slate-700">{slot.dayOfWeek} · P{slot.period}</td>
                    <td className="px-4 py-3 font-mono text-xs text-slate-500 tabular-nums">{slot.startTime} - {slot.endTime}</td>
                    <td className="px-4 py-3 font-medium text-[#092D56]">{slot.subjectName}</td>
                    <td className="px-4 py-3 text-slate-600">{slot.teacherName}</td>
                  </tr>
                ))}
                {timetables.length === 0 && (
                  <tr>
                    <td colSpan={5} className="px-4 py-6 text-center text-slate-500">No timetable slots configured yet.</td>
                  </tr>
                )}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {/* ACADEMIC YEARS */}
      {subTab === 'years' && (
        <div className="grid grid-cols-1 gap-6 lg:grid-cols-12">
          {isAdmin && (
            <form onSubmit={handleAddYear} className="rounded-xl border border-slate-200 bg-white p-5 space-y-3 lg:col-span-4">
              <h3 className="flex items-center gap-2 font-display text-sm font-bold text-[#092D56]">
                <Calendar className="h-4 w-4 text-[#F7941D]" />
                <span>Add Academic Year</span>
              </h3>
              <input
                required
                value={yearName}
                onChange={(e) => setYearName(e.target.value)}
                placeholder="e.g. 2026-2027"
                className="w-full rounded-lg border border-slate-200 px-3 py-2 text-sm"
              />
              <div className="grid grid-cols-2 gap-2">
                <input type="date" value={yearStart} onChange={(e) => setYearStart(e.target.value)} className="rounded-lg border border-slate-200 px-3 py-2 text-sm" />
                <input type="date" value={yearEnd} onChange={(e) => setYearEnd(e.target.value)} className="rounded-lg border border-slate-200 px-3 py-2 text-sm" />
              </div>
              <input
                required
                value={yearTerm}
                onChange={(e) => setYearTerm(e.target.value)}
                placeholder="Current Term (e.g. Term 1)"
                className="w-full rounded-lg border border-slate-200 px-3 py-2 text-sm"
              />
              <button type="submit" disabled={busy} className="w-full rounded-lg bg-[#092D56] py-2 text-xs font-semibold text-white">
                <Plus className="mr-1 inline h-4 w-4" /> Save Academic Year
              </button>
            </form>
          )}
          <div className={`space-y-3 ${isAdmin ? 'lg:col-span-8' : 'lg:col-span-12'}`}>
            {academicYears.map((y) => (
              <div key={y.id} className="flex items-center justify-between rounded-xl border border-slate-200 bg-white p-5">
                <div>
                  <p className="font-display text-base font-bold text-[#092D56]">{y.name}</p>
                  <p className="text-xs text-slate-500">
                    {y.startDate} to {y.endDate} · Term: <strong>{y.currentTerm}</strong>
                  </p>
                </div>
                <span className={`text-xs font-bold ${y.isActive ? 'text-emerald-700' : 'text-slate-400'}`}>
                  {y.isActive ? 'ACTIVE' : 'ARCHIVED'}
                </span>
              </div>
            ))}
          </div>
        </div>
      )}
    </div>
  );
};
