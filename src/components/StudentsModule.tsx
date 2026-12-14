import React, { useMemo, useState } from 'react';
import { Download, Edit2, Eye, Link2, Plus, Printer, Search, UserPlus, X } from 'lucide-react';
import {
  SCHOOL_LOGO_PATH,
  SCHOOL_NAME,
  SCHOOL_SLOGAN,
  VALIDATION_LIMITS,
  type AcademicYear,
  type Language,
  type SchoolClass,
  type SchoolLevel,
  type Section,
  type Student,
  type StudentStatus,
  type UserProfile,
} from '../types';
import { t } from '../i18n';
import {
  COLLECTIONS,
  createRecord,
  linkParentAccountToStudent,
  logAuditAction,
  updateRecord,
} from '../services/firestoreService';
import { exportToCsv, generateStudentCode } from '../utils/exportAndGrade';

interface StudentsModuleProps {
  lang: Language;
  currentUser: UserProfile;
  students: Student[];
  classes: SchoolClass[];
  sections: Section[];
  academicYears: AcademicYear[];
  onRefresh: () => Promise<void>;
}

const EMPTY_FORM = {
  studentCode: '',
  fullName: '',
  gender: 'male' as 'male' | 'female',
  dob: '2017-01-01',
  classId: '',
  sectionId: '',
  parentName: '',
  parentPhone: '',
  parentEmail: '',
  address: '',
  admissionDate: new Date().toISOString().slice(0, 10),
  previousSchool: '',
  status: 'active' as StudentStatus,
  photoUrl: '',
  scholarshipPercent: 0,
  discountAmount: 0,
  transferNote: '',
};

export const StudentsModule: React.FC<StudentsModuleProps> = ({
  lang,
  currentUser,
  students,
  classes,
  sections,
  academicYears,
  onRefresh,
}) => {
  const canEdit = ['super_admin', 'school_admin', 'principal', 'receptionist'].includes(currentUser.role);
  const [searchTerm, setSearchTerm] = useState('');
  const [filterClassId, setFilterClassId] = useState('all');
  const [filterStatus, setFilterStatus] = useState('all');
  const [filterLevel, setFilterLevel] = useState('all');

  const [showForm, setShowForm] = useState(false);
  const [editingStudent, setEditingStudent] = useState<Student | null>(null);
  const [viewingStudent, setViewingStudent] = useState<Student | null>(null);
  const [form, setForm] = useState(EMPTY_FORM);
  const [saving, setSaving] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  const filteredStudents = useMemo(() => {
    return students.filter((s) => {
      const q = searchTerm.trim().toLowerCase();
      const matchesSearch =
        !q ||
        s.fullName.toLowerCase().includes(q) ||
        s.studentCode.toLowerCase().includes(q) ||
        s.parentName.toLowerCase().includes(q) ||
        s.parentPhone.toLowerCase().includes(q);
      const matchesClass = filterClassId === 'all' || s.classId === filterClassId;
      const matchesStatus = filterStatus === 'all' || s.status === filterStatus;
      const matchesLevel = filterLevel === 'all' || s.level === filterLevel;
      return matchesSearch && matchesClass && matchesStatus && matchesLevel;
    });
  }, [students, searchTerm, filterClassId, filterStatus, filterLevel]);

  const openCreate = () => {
    setEditingStudent(null);
    setForm({
      ...EMPTY_FORM,
      studentCode: generateStudentCode(),
      classId: classes[0]?.id || '',
    });
    setErrorMsg(null);
    setShowForm(true);
  };

  const openEdit = (st: Student) => {
    setEditingStudent(st);
    setForm({
      studentCode: st.studentCode,
      fullName: st.fullName,
      gender: st.gender,
      dob: st.dob,
      classId: st.classId,
      sectionId: st.sectionId || '',
      parentName: st.parentName,
      parentPhone: st.parentPhone,
      parentEmail: st.parentEmail || '',
      address: st.address || '',
      admissionDate: st.admissionDate,
      previousSchool: st.previousSchool || '',
      status: st.status,
      photoUrl: st.photoUrl || '',
      scholarshipPercent: st.scholarshipPercent || 0,
      discountAmount: st.discountAmount || 0,
      transferNote: st.transferNote || '',
    });
    setErrorMsg(null);
    setShowForm(true);
  };

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    setErrorMsg(null);

    if (!VALIDATION_LIMITS.studentCodePattern.test(form.studentCode.trim())) {
      setErrorMsg('Student ID must contain only letters, numbers, hyphens, or underscores.');
      return;
    }
    if (form.fullName.trim().length < 2) {
      setErrorMsg('Student full name is required.');
      return;
    }
    if (!form.classId) {
      setErrorMsg('Please select a class (create classes in Academics first if none exist).');
      return;
    }

    const selectedClass = classes.find((c) => c.id === form.classId);
    const selectedSection = sections.find((sec) => sec.id === form.sectionId);
    const activeYear = academicYears.find((y) => y.isActive) || academicYears[0];
    const level: SchoolLevel = selectedClass?.level || 'Primary';

    setSaving(true);
    try {
      const payload = {
        studentCode: form.studentCode.trim().slice(0, 40),
        fullName: form.fullName.trim().slice(0, 140),
        gender: form.gender,
        dob: form.dob,
        classId: form.classId,
        className: selectedClass?.name || '',
        sectionId: form.sectionId || '',
        sectionName: selectedSection?.name || '',
        level,
        academicYearId: activeYear?.id || '',
        parentName: form.parentName.trim().slice(0, 140),
        parentPhone: form.parentPhone.trim().slice(0, 40),
        parentEmail: form.parentEmail.trim().toLowerCase().slice(0, 160),
        address: form.address.trim().slice(0, 240),
        admissionDate: form.admissionDate,
        previousSchool: form.previousSchool.trim().slice(0, 160),
        status: form.status,
        photoUrl: form.photoUrl.trim().slice(0, 512),
        scholarshipPercent: Number(form.scholarshipPercent) || 0,
        discountAmount: Number(form.discountAmount) || 0,
        transferNote: form.transferNote.trim().slice(0, 300),
      };

      if (editingStudent?.id) {
        await updateRecord(COLLECTIONS.students, editingStudent.id, payload);
        if (payload.parentEmail) {
          await linkParentAccountToStudent({ ...editingStudent, ...payload, id: editingStudent.id }, payload.parentEmail, currentUser);
        }
        await logAuditAction(currentUser, 'UPDATE_STUDENT', COLLECTIONS.students, editingStudent.id, `Updated student ${payload.fullName}`);
      } else {
        const newId = await createRecord(COLLECTIONS.students, 'stu', {
          ...payload,
          parentUid: '',
          guardianUids: [],
          studentUid: '',
        });
        if (payload.parentEmail) {
          await linkParentAccountToStudent({ ...(payload as Student), id: newId }, payload.parentEmail, currentUser);
        }
        await logAuditAction(currentUser, 'REGISTER_STUDENT', COLLECTIONS.students, newId, `Registered student ${payload.fullName} (${payload.studentCode})`);
      }

      await onRefresh();
      setShowForm(false);
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Failed to save student record.');
    } finally {
      setSaving(false);
    }
  };

  const handleExport = () => {
    exportToCsv(
      `ikhlaas_students_${new Date().toISOString().slice(0, 10)}.csv`,
      ['Student ID', 'Full Name', 'Gender', 'DOB', 'Level', 'Class', 'Section', 'Parent Name', 'Parent Phone', 'Parent Email', 'Status', 'Admission Date'],
      filteredStudents.map((s) => [
        s.studentCode,
        s.fullName,
        s.gender,
        s.dob,
        s.level,
        s.className || '',
        s.sectionName || '',
        s.parentName,
        s.parentPhone,
        s.parentEmail || '',
        s.status,
        s.admissionDate,
      ])
    );
  };

  return (
    <div className="space-y-6">
      {/* Action Header */}
      <div className="flex flex-col justify-between gap-4 sm:flex-row sm:items-center">
        <div>
          <h2 className="font-display text-xl font-bold text-[#092D56]">{t(lang, 'students')}</h2>
          <p className="text-sm text-slate-500">
            {lang === 'so'
              ? 'Diiwaangelinta ardayda, xiriirinta waalidka, iyo diiwaanka qalinjabinta.'
              : 'Student admissions, parent-guardian linkage, transfers, and printable student dossiers.'}
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={handleExport}
            className="inline-flex min-h-[42px] items-center gap-2 rounded-lg border border-slate-200 bg-white px-4 py-2 text-xs font-semibold text-[#092D56] hover:bg-slate-50 whitespace-nowrap shrink-0"
          >
            <Download className="h-4 w-4 text-[#F7941D]" />
            <span>{t(lang, 'exportCsv')}</span>
          </button>

          {canEdit && (
            <button
              type="button"
              onClick={openCreate}
              className="inline-flex min-h-[42px] items-center gap-2 rounded-lg bg-[#F7941D] px-4 py-2 text-xs font-bold text-[#092D56] hover:bg-[#E07E0B] whitespace-nowrap shrink-0"
            >
              <UserPlus className="h-4 w-4" />
              <span>{t(lang, 'addStudent')}</span>
            </button>
          )}
        </div>
      </div>

      {/* Filters */}
      <div className="grid grid-cols-1 gap-3 rounded-xl border border-slate-200 bg-white p-4 sm:grid-cols-2 lg:grid-cols-4">
        <div className="relative">
          <Search className="absolute left-3 top-3 h-4 w-4 text-slate-400" />
          <input
            type="text"
            value={searchTerm}
            onChange={(e) => setSearchTerm(e.target.value)}
            placeholder={t(lang, 'search')}
            className="w-full rounded-lg border border-slate-200 py-2 pl-9 pr-3 text-sm focus:border-[#092D56] focus:outline-none"
          />
        </div>

        <select
          value={filterLevel}
          onChange={(e) => setFilterLevel(e.target.value)}
          className="rounded-lg border border-slate-200 px-3 py-2 text-sm focus:border-[#092D56] focus:outline-none"
        >
          <option value="all">All Divisions (KG / Primary / Intermediate)</option>
          <option value="KG">Kindergarten (KG)</option>
          <option value="Primary">Primary</option>
          <option value="Intermediate">Intermediate</option>
        </select>

        <select
          value={filterClassId}
          onChange={(e) => setFilterClassId(e.target.value)}
          className="rounded-lg border border-slate-200 px-3 py-2 text-sm focus:border-[#092D56] focus:outline-none"
        >
          <option value="all">All Classes</option>
          {classes.map((c) => (
            <option key={c.id} value={c.id}>
              {c.name} ({c.level})
            </option>
          ))}
        </select>

        <select
          value={filterStatus}
          onChange={(e) => setFilterStatus(e.target.value)}
          className="rounded-lg border border-slate-200 px-3 py-2 text-sm focus:border-[#092D56] focus:outline-none"
        >
          <option value="all">All Statuses</option>
          <option value="active">Active</option>
          <option value="transferred">Transferred</option>
          <option value="graduated">Graduated</option>
          <option value="inactive">Inactive</option>
        </select>
      </div>

      {/* Students Table */}
      <div className="overflow-hidden rounded-xl border border-slate-200 bg-white">
        <div className="overflow-x-auto">
          <table className="w-full text-left text-sm">
            <thead className="border-b border-slate-200 bg-slate-50 text-xs font-semibold text-slate-600">
              <tr>
                <th className="px-4 py-3">Student ID</th>
                <th className="px-4 py-3">Full Name</th>
                <th className="px-4 py-3">Class / Division</th>
                <th className="px-4 py-3">Parent / Phone</th>
                <th className="px-4 py-3">Status</th>
                <th className="px-4 py-3 text-right">Actions</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {filteredStudents.length === 0 ? (
                <tr>
                  <td colSpan={6} className="px-4 py-8 text-center text-sm text-slate-500">
                    {lang === 'so'
                      ? 'Arday lama helin. Riix "Diiwaangeli Arday" si aad ugu darto.'
                      : 'No student records match your current filters.'}
                  </td>
                </tr>
              ) : (
                filteredStudents.map((st) => (
                  <tr key={st.id} className="hover:bg-slate-50/70">
                    <td className="px-4 py-3 font-mono text-xs font-semibold text-[#092D56] tabular-nums">
                      {st.studentCode}
                    </td>
                    <td className="px-4 py-3">
                      <div className="flex items-center gap-3">
                        {st.photoUrl ? (
                          <img
                            src={st.photoUrl}
                            alt={st.fullName}
                            referrerPolicy="no-referrer"
                            className="h-9 w-9 rounded-full border border-slate-200 object-cover"
                          />
                        ) : (
                          <div className="flex h-9 w-9 items-center justify-center rounded-full bg-[#092D56] text-xs font-bold text-white">
                            {st.fullName.slice(0, 2).toUpperCase()}
                          </div>
                        )}
                        <div>
                          <p className="font-semibold text-[#092D56]">{st.fullName}</p>
                          <p className="text-xs text-slate-500">
                            {st.gender === 'male' ? 'Male' : 'Female'} · DOB {st.dob}
                          </p>
                        </div>
                      </div>
                    </td>
                    <td className="px-4 py-3">
                      <p className="font-medium text-[#092D56]">
                        {st.className || st.classId}
                        {st.sectionName ? ` - ${st.sectionName}` : ''}
                      </p>
                      <p className="text-xs text-slate-500">{st.level}</p>
                    </td>
                    <td className="px-4 py-3">
                      <p className="font-medium text-slate-800">{st.parentName}</p>
                      <p className="font-mono text-xs text-slate-500 tabular-nums">
                        {st.parentPhone}
                        {st.parentEmail ? ` · ${st.parentEmail}` : ''}
                      </p>
                    </td>
                    <td className="px-4 py-3">
                      <span
                        className={`text-xs font-semibold capitalize ${
                          st.status === 'active'
                            ? 'text-emerald-700'
                            : st.status === 'graduated'
                              ? 'text-[#092D56]'
                              : 'text-amber-700'
                        }`}
                      >
                        {st.status}
                      </span>
                      {st.parentUid && (
                        <span className="ml-2 inline-flex items-center gap-1 text-[11px] text-slate-500">
                          <Link2 className="h-3 w-3 text-[#F7941D]" /> Linked
                        </span>
                      )}
                    </td>
                    <td className="px-4 py-3 text-right">
                      <div className="inline-flex items-center gap-1">
                        <button
                          type="button"
                          onClick={() => setViewingStudent(st)}
                          className="rounded-lg p-2 text-slate-600 hover:bg-slate-100 hover:text-[#092D56]"
                          title="View Profile"
                        >
                          <Eye className="h-4 w-4" />
                        </button>
                        {canEdit && (
                          <button
                            type="button"
                            onClick={() => openEdit(st)}
                            className="rounded-lg p-2 text-slate-600 hover:bg-slate-100 hover:text-[#092D56]"
                            title="Edit Student"
                          >
                            <Edit2 className="h-4 w-4" />
                          </button>
                        )}
                      </div>
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
      </div>

      {/* Registration / Edit Modal */}
      {showForm && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4">
          <div className="max-h-[92vh] w-full max-w-2xl overflow-y-auto rounded-2xl border border-slate-200 bg-white p-6 shadow-xl">
            <div className="flex items-center justify-between border-b border-slate-100 pb-4">
              <h3 className="font-display text-lg font-bold text-[#092D56]">
                {editingStudent ? 'Edit Student Record' : t(lang, 'addStudent')}
              </h3>
              <button
                type="button"
                onClick={() => setShowForm(false)}
                className="rounded-lg p-2 text-slate-500 hover:bg-slate-100"
              >
                <X className="h-5 w-5" />
              </button>
            </div>

            {errorMsg && (
              <div className="mt-4 rounded-lg border border-red-200 bg-red-50 px-4 py-2.5 text-sm text-red-800">
                {errorMsg}
              </div>
            )}

            <form onSubmit={handleSave} className="mt-5 grid grid-cols-1 gap-4 sm:grid-cols-2">
              <div>
                <label className="block text-xs font-semibold text-slate-600">Unique Student ID</label>
                <input
                  required
                  value={form.studentCode}
                  onChange={(e) => setForm({ ...form, studentCode: e.target.value })}
                  className="mt-1 w-full rounded-lg border border-slate-200 px-3 py-2 font-mono text-sm"
                />
              </div>

              <div>
                <label className="block text-xs font-semibold text-slate-600">Full Name</label>
                <input
                  required
                  value={form.fullName}
                  onChange={(e) => setForm({ ...form, fullName: e.target.value })}
                  className="mt-1 w-full rounded-lg border border-slate-200 px-3 py-2 text-sm"
                />
              </div>

              <div>
                <label className="block text-xs font-semibold text-slate-600">Gender</label>
                <select
                  value={form.gender}
                  onChange={(e) => setForm({ ...form, gender: e.target.value as 'male' | 'female' })}
                  className="mt-1 w-full rounded-lg border border-slate-200 px-3 py-2 text-sm"
                >
                  <option value="male">Male</option>
                  <option value="female">Female</option>
                </select>
              </div>

              <div>
                <label className="block text-xs font-semibold text-slate-600">Date of Birth</label>
                <input
                  type="date"
                  required
                  value={form.dob}
                  onChange={(e) => setForm({ ...form, dob: e.target.value })}
                  className="mt-1 w-full rounded-lg border border-slate-200 px-3 py-2 text-sm"
                />
              </div>

              <div>
                <label className="block text-xs font-semibold text-slate-600">Class</label>
                <select
                  required
                  value={form.classId}
                  onChange={(e) => setForm({ ...form, classId: e.target.value, sectionId: '' })}
                  className="mt-1 w-full rounded-lg border border-slate-200 px-3 py-2 text-sm"
                >
                  <option value="">Select Class...</option>
                  {classes.map((c) => (
                    <option key={c.id} value={c.id}>
                      {c.name} ({c.level})
                    </option>
                  ))}
                </select>
              </div>

              <div>
                <label className="block text-xs font-semibold text-slate-600">Section</label>
                <select
                  value={form.sectionId}
                  onChange={(e) => setForm({ ...form, sectionId: e.target.value })}
                  className="mt-1 w-full rounded-lg border border-slate-200 px-3 py-2 text-sm"
                >
                  <option value="">Default / None</option>
                  {sections
                    .filter((sec) => sec.classId === form.classId)
                    .map((sec) => (
                      <option key={sec.id} value={sec.id}>
                        Section {sec.name}
                      </option>
                    ))}
                </select>
              </div>

              <div>
                <label className="block text-xs font-semibold text-slate-600">Parent / Guardian Name</label>
                <input
                  required
                  value={form.parentName}
                  onChange={(e) => setForm({ ...form, parentName: e.target.value })}
                  className="mt-1 w-full rounded-lg border border-slate-200 px-3 py-2 text-sm"
                />
              </div>

              <div>
                <label className="block text-xs font-semibold text-slate-600">Parent Phone</label>
                <input
                  required
                  value={form.parentPhone}
                  onChange={(e) => setForm({ ...form, parentPhone: e.target.value })}
                  placeholder="+252 61 ..."
                  className="mt-1 w-full rounded-lg border border-slate-200 px-3 py-2 text-sm"
                />
              </div>

              <div>
                <label className="block text-xs font-semibold text-slate-600">
                  Parent Google Email (Links Parent Portal)
                </label>
                <input
                  type="email"
                  value={form.parentEmail}
                  onChange={(e) => setForm({ ...form, parentEmail: e.target.value })}
                  placeholder="parent@gmail.com"
                  className="mt-1 w-full rounded-lg border border-slate-200 px-3 py-2 text-sm"
                />
              </div>

              <div>
                <label className="block text-xs font-semibold text-slate-600">Admission Date</label>
                <input
                  type="date"
                  required
                  value={form.admissionDate}
                  onChange={(e) => setForm({ ...form, admissionDate: e.target.value })}
                  className="mt-1 w-full rounded-lg border border-slate-200 px-3 py-2 text-sm"
                />
              </div>

              <div>
                <label className="block text-xs font-semibold text-slate-600">Address</label>
                <input
                  value={form.address}
                  onChange={(e) => setForm({ ...form, address: e.target.value })}
                  className="mt-1 w-full rounded-lg border border-slate-200 px-3 py-2 text-sm"
                />
              </div>

              <div>
                <label className="block text-xs font-semibold text-slate-600">Previous School</label>
                <input
                  value={form.previousSchool}
                  onChange={(e) => setForm({ ...form, previousSchool: e.target.value })}
                  className="mt-1 w-full rounded-lg border border-slate-200 px-3 py-2 text-sm"
                />
              </div>

              <div>
                <label className="block text-xs font-semibold text-slate-600">Status</label>
                <select
                  value={form.status}
                  onChange={(e) => setForm({ ...form, status: e.target.value as StudentStatus })}
                  className="mt-1 w-full rounded-lg border border-slate-200 px-3 py-2 text-sm"
                >
                  <option value="active">Active</option>
                  <option value="transferred">Transferred</option>
                  <option value="graduated">Graduated</option>
                  <option value="inactive">Inactive</option>
                </select>
              </div>

              <div>
                <label className="block text-xs font-semibold text-slate-600">Scholarship (%) / Fee Discount ($)</label>
                <div className="mt-1 grid grid-cols-2 gap-2">
                  <input
                    type="number"
                    min={0}
                    max={100}
                    value={form.scholarshipPercent}
                    onChange={(e) => setForm({ ...form, scholarshipPercent: Number(e.target.value) })}
                    placeholder="% Scholarship"
                    className="w-full rounded-lg border border-slate-200 px-3 py-2 text-sm"
                  />
                  <input
                    type="number"
                    min={0}
                    value={form.discountAmount}
                    onChange={(e) => setForm({ ...form, discountAmount: Number(e.target.value) })}
                    placeholder="$ Discount"
                    className="w-full rounded-lg border border-slate-200 px-3 py-2 text-sm"
                  />
                </div>
              </div>

              <div className="sm:col-span-2">
                <label className="block text-xs font-semibold text-slate-600">
                  Student Photo URL (optional)
                </label>
                <input
                  value={form.photoUrl}
                  onChange={(e) => setForm({ ...form, photoUrl: e.target.value })}
                  placeholder="https://..."
                  className="mt-1 w-full rounded-lg border border-slate-200 px-3 py-2 text-sm"
                />
              </div>

              <div className="sm:col-span-2">
                <label className="block text-xs font-semibold text-slate-600">
                  Transfer / Graduation / Administrative Notes
                </label>
                <textarea
                  rows={2}
                  value={form.transferNote}
                  onChange={(e) => setForm({ ...form, transferNote: e.target.value })}
                  className="mt-1 w-full rounded-lg border border-slate-200 px-3 py-2 text-sm"
                />
              </div>

              <div className="flex justify-end gap-3 border-t border-slate-100 pt-4 sm:col-span-2">
                <button
                  type="button"
                  onClick={() => setShowForm(false)}
                  className="rounded-lg border border-slate-200 px-4 py-2 text-sm font-semibold text-slate-600 hover:bg-slate-50"
                >
                  {t(lang, 'cancel')}
                </button>
                <button
                  type="submit"
                  disabled={saving}
                  className="inline-flex items-center gap-2 rounded-lg bg-[#092D56] px-5 py-2 text-sm font-semibold text-white hover:bg-[#0F3E73] disabled:opacity-60"
                >
                  <Plus className="h-4 w-4 text-[#F7941D]" />
                  <span>{saving ? 'Saving...' : t(lang, 'save')}</span>
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Printable Student Profile Modal */}
      {viewingStudent && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4">
          <div className="w-full max-w-xl rounded-2xl border border-slate-200 bg-white p-6 shadow-xl">
            <div className="flex items-start justify-between border-b border-slate-200 pb-4">
              <div className="flex items-center gap-3">
                <img
                  src={SCHOOL_LOGO_PATH}
                  alt={SCHOOL_NAME}
                  className="h-12 w-12 rounded-full border border-slate-200 object-cover"
                />
                <div>
                  <h3 className="font-display text-sm font-bold text-[#092D56]">{SCHOOL_NAME}</h3>
                  <p className="text-xs text-[#F7941D]">{SCHOOL_SLOGAN} · Official Student Profile</p>
                </div>
              </div>
              <button
                type="button"
                onClick={() => setViewingStudent(null)}
                className="no-print rounded-lg p-2 text-slate-500 hover:bg-slate-100"
              >
                <X className="h-5 w-5" />
              </button>
            </div>

            <div className="mt-5 grid grid-cols-2 gap-4 text-sm">
              <div>
                <p className="text-xs text-slate-500">Full Name</p>
                <p className="font-bold text-[#092D56]">{viewingStudent.fullName}</p>
              </div>
              <div>
                <p className="text-xs text-slate-500">Student ID</p>
                <p className="font-mono font-semibold text-[#092D56]">{viewingStudent.studentCode}</p>
              </div>
              <div>
                <p className="text-xs text-slate-500">Division & Class</p>
                <p className="font-medium text-slate-800">
                  {viewingStudent.level} · {viewingStudent.className || viewingStudent.classId}
                </p>
              </div>
              <div>
                <p className="text-xs text-slate-500">Status</p>
                <p className="font-semibold capitalize text-[#092D56]">{viewingStudent.status}</p>
              </div>
              <div>
                <p className="text-xs text-slate-500">Date of Birth / Gender</p>
                <p className="text-slate-800">{viewingStudent.dob} · {viewingStudent.gender}</p>
              </div>
              <div>
                <p className="text-xs text-slate-500">Admission Date</p>
                <p className="text-slate-800">{viewingStudent.admissionDate}</p>
              </div>
              <div>
                <p className="text-xs text-slate-500">Parent / Guardian</p>
                <p className="font-medium text-slate-800">{viewingStudent.parentName}</p>
              </div>
              <div>
                <p className="text-xs text-slate-500">Parent Contact</p>
                <p className="font-mono text-xs text-slate-800">{viewingStudent.parentPhone}</p>
                {viewingStudent.parentEmail && (
                  <p className="text-xs text-slate-500">{viewingStudent.parentEmail}</p>
                )}
              </div>
              <div className="col-span-2">
                <p className="text-xs text-slate-500">Address & Previous School</p>
                <p className="text-slate-800">
                  {viewingStudent.address || 'N/A'} · Previous: {viewingStudent.previousSchool || 'None'}
                </p>
              </div>
              {viewingStudent.transferNote && (
                <div className="col-span-2 rounded-lg bg-slate-50 p-3">
                  <p className="text-xs font-semibold text-slate-500">Transfer / Graduation Record</p>
                  <p className="mt-1 text-xs text-slate-700">{viewingStudent.transferNote}</p>
                </div>
              )}
            </div>

            <div className="no-print mt-6 flex justify-end gap-3 border-t border-slate-100 pt-4">
              <button
                type="button"
                onClick={() => window.print()}
                className="inline-flex items-center gap-2 rounded-lg bg-[#092D56] px-4 py-2 text-xs font-semibold text-white hover:bg-[#0F3E73]"
              >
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
