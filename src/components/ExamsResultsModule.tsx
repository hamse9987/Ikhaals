import React, { useMemo, useState } from 'react';
import { Award, Download, Eye, Plus, Printer, Sparkles, X } from 'lucide-react';
import {
  SCHOOL_LOGO_PATH,
  SCHOOL_NAME,
  SCHOOL_SLOGAN,
  type AttendanceRecord,
  type ExamResult,
  type Examination,
  type Language,
  type SchoolClass,
  type SchoolSettings,
  type Student,
  type Subject,
  type UserProfile,
} from '../types';
import { t } from '../i18n';
import {
  COLLECTIONS,
  createRecord,
  logAuditAction,
  makeId,
  updateRecord,
} from '../services/firestoreService';
import { calculateGrade, exportToCsv } from '../utils/exportAndGrade';

interface ExamsResultsModuleProps {
  lang: Language;
  currentUser: UserProfile;
  schoolSettings: SchoolSettings | null;
  classes: SchoolClass[];
  subjects: Subject[];
  students: Student[];
  examinations: Examination[];
  results: ExamResult[];
  attendance: AttendanceRecord[];
  onRefresh: () => Promise<void>;
}

export const ExamsResultsModule: React.FC<ExamsResultsModuleProps> = ({
  lang,
  currentUser,
  schoolSettings,
  classes,
  subjects,
  students,
  examinations,
  results,
  attendance,
  onRefresh,
}) => {
  const canEdit = ['super_admin', 'school_admin', 'principal', 'teacher'].includes(currentUser.role);
  const authorizedClasses = useMemo(() => {
    if (currentUser.role === 'teacher') {
      const assigned = currentUser.assignedClassIds || [];
      return classes.filter((c) => assigned.includes(c.id || ''));
    }
    return classes;
  }, [classes, currentUser]);

  const [selectedExamId, setSelectedExamId] = useState(examinations[0]?.id || '');
  const [selectedSubjectId, setSelectedSubjectId] = useState('');
  const [examTitle, setExamTitle] = useState('');
  const [examType, setExamType] = useState<Examination['type']>('final');
  const [examTerm, setExamTerm] = useState(schoolSettings?.currentTerm || 'Term 1');
  const [examClassId, setExamClassId] = useState(authorizedClasses[0]?.id || '');
  const [examDate, setExamDate] = useState(new Date().toISOString().slice(0, 10));
  const [examMax, setExamMax] = useState(100);
  const [examPass, setExamPass] = useState(schoolSettings?.passMarkPercent || 50);

  const [marksDraft, setMarksDraft] = useState<
    Record<string, { continuous: number; midterm: number; final: number; remarks: string }>
  >({});
  const [saving, setSaving] = useState(false);
  const [reportCardStudent, setReportCardStudent] = useState<Student | null>(null);
  const [aiRemarkLoading, setAiRemarkLoading] = useState(false);
  const [aiRemarkResult, setAiRemarkResult] = useState<{ en: string; so: string } | null>(null);

  const activeExam = examinations.find((e) => e.id === selectedExamId) || examinations[0];
  const examClassStudents = useMemo(
    () => students.filter((s) => s.status === 'active' && activeExam && s.classId === activeExam.classId),
    [students, activeExam]
  );

  const classSubjects = useMemo(
    () => subjects.filter((sub) => activeExam && sub.classId === activeExam.classId),
    [subjects, activeExam]
  );

  // Class Ranking computation for active exam
  const classRankings = useMemo(() => {
    if (!activeExam) return {};
    const totalsByStudent: Record<string, number> = {};
    for (const r of results) {
      if (r.examId === activeExam.id) {
        totalsByStudent[r.studentId] = (totalsByStudent[r.studentId] || 0) + r.totalScore;
      }
    }
    const sorted = Object.entries(totalsByStudent).sort((a, b) => b[1] - a[1]);
    const rankMap: Record<string, number> = {};
    sorted.forEach(([stuId], idx) => {
      rankMap[stuId] = idx + 1;
    });
    return rankMap;
  }, [results, activeExam]);

  const handleCreateExam = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!examTitle.trim() || !examClassId) return;
    const cls = classes.find((c) => c.id === examClassId);
    setSaving(true);
    try {
      const id = await createRecord(COLLECTIONS.examinations, 'exam', {
        title: examTitle.trim(),
        type: examType,
        term: examTerm.trim(),
        classId: examClassId,
        className: cls?.name || '',
        maxScore: Number(examMax) || 100,
        passMark: Number(examPass) || 50,
        examDate,
        published: false,
        createdByUid: currentUser.uid,
      });
      await logAuditAction(currentUser, 'CREATE_EXAM', COLLECTIONS.examinations, id, `Created ${examTitle}`);
      setExamTitle('');
      setSelectedExamId(id);
      await onRefresh();
    } finally {
      setSaving(false);
    }
  };

  const handleTogglePublishExam = async (exam: Examination) => {
    if (!exam.id) return;
    setSaving(true);
    try {
      const nextPub = !exam.published;
      await updateRecord(COLLECTIONS.examinations, exam.id, { published: nextPub });
      const examResults = results.filter((r) => r.examId === exam.id);
      for (const resItem of examResults) {
        if (resItem.id) {
          await updateRecord(COLLECTIONS.results, resItem.id, { published: nextPub });
        }
      }
      // Notify parents when results are published
      if (nextPub) {
        const notifiedParents = new Set<string>();
        for (const resItem of examResults) {
          if (resItem.parentUid && !notifiedParents.has(resItem.parentUid)) {
            notifiedParents.add(resItem.parentUid);
            await createRecord(COLLECTIONS.notifications, 'notif_exam', {
              recipientUid: resItem.parentUid,
              title: `Exam Results Published: ${exam.title}`,
              titleSomali: `Natiijada Imtixaanka oo la Shaaciyay: ${exam.title}`,
              message: `Results for ${exam.title} (${exam.className || ''}) are now available in the Parent Portal.`,
              messageSomali: `Natiijada imtixaanka ${exam.title} hadda waxaad ka arki kartaa Xarunta Waalidka.`,
              type: 'exam',
              read: false,
              studentId: resItem.studentId,
              senderUid: currentUser.uid,
            });
          }
        }
      }
      await onRefresh();
    } finally {
      setSaving(false);
    }
  };

  const handleSaveStudentMark = async (student: Student) => {
    if (!activeExam?.id || !student.id) return;
    const chosenSubject = classSubjects.find((s) => s.id === selectedSubjectId) || classSubjects[0];
    const subjectId = chosenSubject?.id || 'general';
    const subjectName = chosenSubject?.name || 'General Assessment';

    const existingResult = results.find(
      (r) => r.examId === activeExam.id && r.studentId === student.id && r.subjectId === subjectId
    );
    const draft = marksDraft[student.id] || {
      continuous: existingResult?.continuousScore || 0,
      midterm: existingResult?.midtermScore || 0,
      final: existingResult?.finalScore || 0,
      remarks: existingResult?.teacherRemarks || '',
    };

    const total = Number(draft.continuous || 0) + Number(draft.midterm || 0) + Number(draft.final || 0);
    const maxScore = activeExam.maxScore || 100;
    const percentage = Math.min(100, Math.round((total / maxScore) * 1000) / 10);
    const passThresholdPercent = Math.round((activeExam.passMark / maxScore) * 100);
    const { grade, passed } = calculateGrade(percentage, passThresholdPercent);

    setSaving(true);
    try {
      const payload = {
        examId: activeExam.id,
        examTitle: activeExam.title,
        term: activeExam.term,
        studentId: student.id,
        studentName: student.fullName,
        parentUid: student.parentUid || '',
        studentUid: student.studentUid || '',
        classId: activeExam.classId,
        subjectId,
        subjectName,
        continuousScore: Number(draft.continuous) || 0,
        midtermScore: Number(draft.midterm) || 0,
        finalScore: Number(draft.final) || 0,
        totalScore: total,
        maxScore,
        percentage,
        grade,
        passed,
        teacherRemarks: draft.remarks.slice(0, 500),
        published: activeExam.published,
        enteredByUid: currentUser.uid,
      };

      if (existingResult?.id) {
        await updateRecord(COLLECTIONS.results, existingResult.id, payload);
      } else {
        const resId = makeId('res');
        await createRecord(COLLECTIONS.results, 'res', payload, resId);
      }
      await onRefresh();
    } finally {
      setSaving(false);
    }
  };

  const handleGenerateAiRemark = async (student: Student, studentResults: ExamResult[]) => {
    setAiRemarkLoading(true);
    setAiRemarkResult(null);
    try {
      const avg =
        studentResults.length > 0
          ? studentResults.reduce((s, r) => s + r.percentage, 0) / studentResults.length
          : 0;
      const stAtt = attendance.filter((a) => a.studentId === student.id);
      const present = stAtt.filter((a) => a.status === 'present' || a.status === 'late').length;
      const attRate = stAtt.length > 0 ? (present / stAtt.length) * 100 : undefined;

      const res = await fetch('/api/ai/report-remark', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          studentName: student.fullName,
          className: student.className || student.level,
          averagePercent: avg,
          attendanceRate: attRate,
          subjects: studentResults.map((r) => ({
            name: r.subjectName,
            score: r.totalScore,
            maxScore: r.maxScore,
            grade: r.grade,
          })),
        }),
      });
      const data = (await res.json()) as { englishRemark?: string; somaliRemark?: string; error?: string };
      if (!res.ok) {
        setAiRemarkResult({ en: data.error || 'Unable to generate remark.', so: '' });
      } else {
        setAiRemarkResult({ en: data.englishRemark || '', so: data.somaliRemark || '' });
      }
    } catch {
      setAiRemarkResult({ en: 'Could not reach AI remark service.', so: '' });
    } finally {
      setAiRemarkLoading(false);
    }
  };

  const handleExportExamResults = () => {
    if (!activeExam) return;
    const examRows = results.filter((r) => r.examId === activeExam.id);
    exportToCsv(
      `ikhlaas_results_${activeExam.title.replace(/\s+/g, '_')}.csv`,
      ['Student', 'Subject', 'Continuous', 'Midterm', 'Final', 'Total', 'Max', 'Percentage', 'Grade', 'Status', 'Rank'],
      examRows.map((r) => [
        r.studentName,
        r.subjectName,
        r.continuousScore || 0,
        r.midtermScore || 0,
        r.finalScore || 0,
        r.totalScore,
        r.maxScore,
        `${r.percentage}%`,
        r.grade,
        r.passed ? 'PASS' : 'FAIL',
        classRankings[r.studentId] || '-',
      ])
    );
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-col justify-between gap-4 sm:flex-row sm:items-center">
        <div>
          <h2 className="font-display text-xl font-bold text-[#092D56]">{t(lang, 'exams')}</h2>
          <p className="text-sm text-slate-500">
            {lang === 'so'
              ? 'Diiwaangelinta dhibcaha, xisaabinta darajada, kaarka natiijada, iyo daabacaadda PDF.'
              : 'Continuous assessment, midterm & final marks, auto-grading, class rankings, and printable report cards.'}
          </p>
        </div>
        <button
          type="button"
          onClick={handleExportExamResults}
          className="inline-flex min-h-[40px] items-center gap-2 rounded-lg border border-slate-200 bg-white px-3.5 py-2 text-xs font-semibold text-[#092D56] hover:bg-slate-50"
        >
          <Download className="h-4 w-4 text-[#F7941D]" />
          <span>{t(lang, 'exportCsv')}</span>
        </button>
      </div>

      <div className="grid grid-cols-1 gap-6 lg:grid-cols-12">
        {/* Create Exam Panel */}
        {canEdit && (
          <form onSubmit={handleCreateExam} className="rounded-xl border border-slate-200 bg-white p-5 space-y-3 lg:col-span-4">
            <h3 className="flex items-center gap-2 font-display text-sm font-bold text-[#092D56]">
              <Plus className="h-4 w-4 text-[#F7941D]" />
              <span>{t(lang, 'addExam')}</span>
            </h3>
            <input
              required
              value={examTitle}
              onChange={(e) => setExamTitle(e.target.value)}
              placeholder="Exam Title (e.g. Term 1 Final Exam)"
              className="w-full rounded-lg border border-slate-200 px-3 py-2 text-sm"
            />
            <div className="grid grid-cols-2 gap-2">
              <select
                value={examType}
                onChange={(e) => setExamType(e.target.value as Examination['type'])}
                className="rounded-lg border border-slate-200 px-3 py-2 text-sm"
              >
                <option value="continuous">Continuous</option>
                <option value="midterm">Midterm</option>
                <option value="final">Final Exam</option>
              </select>
              <input
                required
                value={examTerm}
                onChange={(e) => setExamTerm(e.target.value)}
                placeholder="Term"
                className="rounded-lg border border-slate-200 px-3 py-2 text-sm"
              />
            </div>
            <select
              required
              value={examClassId}
              onChange={(e) => setExamClassId(e.target.value)}
              className="w-full rounded-lg border border-slate-200 px-3 py-2 text-sm"
            >
              <option value="">Select Class...</option>
              {authorizedClasses.map((c) => (
                <option key={c.id} value={c.id}>{c.name} ({c.level})</option>
              ))}
            </select>
            <div className="grid grid-cols-3 gap-2">
              <div>
                <label className="text-[11px] text-slate-500">Max Score</label>
                <input type="number" min={10} value={examMax} onChange={(e) => setExamMax(Number(e.target.value))} className="w-full rounded-lg border border-slate-200 px-2 py-1.5 text-sm" />
              </div>
              <div>
                <label className="text-[11px] text-slate-500">Pass Mark</label>
                <input type="number" min={1} value={examPass} onChange={(e) => setExamPass(Number(e.target.value))} className="w-full rounded-lg border border-slate-200 px-2 py-1.5 text-sm" />
              </div>
              <div>
                <label className="text-[11px] text-slate-500">Date</label>
                <input type="date" value={examDate} onChange={(e) => setExamDate(e.target.value)} className="w-full rounded-lg border border-slate-200 px-2 py-1.5 text-xs" />
              </div>
            </div>
            <button type="submit" disabled={saving} className="w-full rounded-lg bg-[#092D56] py-2 text-xs font-semibold text-white hover:bg-[#0F3E73]">
              Create Examination
            </button>
          </form>
        )}

        {/* Active Exam Selector & Marks Entry */}
        <div className={`space-y-4 ${canEdit ? 'lg:col-span-8' : 'lg:col-span-12'}`}>
          <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-slate-200 bg-white p-4">
            <div className="flex flex-wrap items-center gap-3">
              <select
                value={activeExam?.id || ''}
                onChange={(e) => setSelectedExamId(e.target.value)}
                className="rounded-lg border border-slate-200 px-3 py-2 text-sm font-semibold text-[#092D56]"
              >
                {examinations.length === 0 ? (
                  <option value="">No examinations created yet</option>
                ) : (
                  examinations.map((ex) => (
                    <option key={ex.id} value={ex.id}>
                      {ex.title} · {ex.className || ex.classId} ({ex.published ? 'Published' : 'Draft'})
                    </option>
                  ))
                )}
              </select>

              <select
                value={selectedSubjectId}
                onChange={(e) => setSelectedSubjectId(e.target.value)}
                className="rounded-lg border border-slate-200 px-3 py-2 text-sm"
              >
                {classSubjects.length === 0 ? (
                  <option value="">General Assessment</option>
                ) : (
                  classSubjects.map((sub) => (
                    <option key={sub.id} value={sub.id}>
                      {sub.name}
                    </option>
                  ))
                )}
              </select>
            </div>

            {activeExam && canEdit && (
              <button
                type="button"
                disabled={saving}
                onClick={() => handleTogglePublishExam(activeExam)}
                className={`rounded-lg px-4 py-2 text-xs font-bold ${
                  activeExam.published
                    ? 'border border-emerald-200 bg-emerald-50 text-emerald-700'
                    : 'bg-[#F7941D] text-[#092D56]'
                }`}
              >
                {activeExam.published ? t(lang, 'published') : t(lang, 'publishResults')}
              </button>
            )}
          </div>

          {activeExam && (
            <div className="overflow-hidden rounded-xl border border-slate-200 bg-white">
              <div className="overflow-x-auto">
                <table className="w-full text-left text-sm">
                  <thead className="border-b border-slate-200 bg-slate-50 text-xs font-semibold text-slate-600">
                    <tr>
                      <th className="px-4 py-3">Student</th>
                      <th className="px-3 py-3">CA</th>
                      <th className="px-3 py-3">Midterm</th>
                      <th className="px-3 py-3">Final</th>
                      <th className="px-3 py-3">Total · Grade</th>
                      <th className="px-3 py-3">Rank</th>
                      <th className="px-4 py-3 text-right">Actions</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100">
                    {examClassStudents.map((st) => {
                      const subjId = selectedSubjectId || classSubjects[0]?.id || 'general';
                      const existing = results.find(
                        (r) => r.examId === activeExam.id && r.studentId === st.id && r.subjectId === subjId
                      );
                      const draft = marksDraft[st.id!] || {
                        continuous: existing?.continuousScore ?? 0,
                        midterm: existing?.midtermScore ?? 0,
                        final: existing?.finalScore ?? 0,
                        remarks: existing?.teacherRemarks ?? '',
                      };
                      return (
                        <tr key={st.id}>
                          <td className="px-4 py-3">
                            <p className="font-semibold text-[#092D56]">{st.fullName}</p>
                            <p className="font-mono text-xs text-slate-500">{st.studentCode}</p>
                          </td>
                          <td className="px-3 py-3">
                            <input
                              type="number"
                              min={0}
                              max={100}
                              value={draft.continuous}
                              onChange={(e) =>
                                setMarksDraft({
                                  ...marksDraft,
                                  [st.id!]: { ...draft, continuous: Number(e.target.value) },
                                })
                              }
                              className="w-16 rounded border border-slate-200 px-2 py-1 font-mono text-xs tabular-nums"
                            />
                          </td>
                          <td className="px-3 py-3">
                            <input
                              type="number"
                              min={0}
                              max={100}
                              value={draft.midterm}
                              onChange={(e) =>
                                setMarksDraft({
                                  ...marksDraft,
                                  [st.id!]: { ...draft, midterm: Number(e.target.value) },
                                })
                              }
                              className="w-16 rounded border border-slate-200 px-2 py-1 font-mono text-xs tabular-nums"
                            />
                          </td>
                          <td className="px-3 py-3">
                            <input
                              type="number"
                              min={0}
                              max={100}
                              value={draft.final}
                              onChange={(e) =>
                                setMarksDraft({
                                  ...marksDraft,
                                  [st.id!]: { ...draft, final: Number(e.target.value) },
                                })
                              }
                              className="w-16 rounded border border-slate-200 px-2 py-1 font-mono text-xs tabular-nums"
                            />
                          </td>
                          <td className="px-3 py-3 font-mono text-xs tabular-nums">
                            {existing ? (
                              <span className={existing.passed ? 'font-bold text-[#092D56]' : 'font-bold text-red-600'}>
                                {existing.totalScore}/{existing.maxScore} · {existing.grade} ({existing.passed ? 'PASS' : 'FAIL'})
                              </span>
                            ) : (
                              <span className="text-slate-400">—</span>
                            )}
                          </td>
                          <td className="px-3 py-3 font-mono text-xs font-semibold text-[#F7941D] tabular-nums">
                            {classRankings[st.id!] ? `#${classRankings[st.id!]}` : '—'}
                          </td>
                          <td className="px-4 py-3 text-right">
                            <div className="inline-flex items-center gap-1.5">
                              {canEdit && (
                                <button
                                  type="button"
                                  disabled={saving}
                                  onClick={() => handleSaveStudentMark(st)}
                                  className="rounded-lg bg-[#092D56] px-3 py-1.5 text-xs font-semibold text-white hover:bg-[#0F3E73]"
                                >
                                  Save
                                </button>
                              )}
                              <button
                                type="button"
                                onClick={() => {
                                  setAiRemarkResult(null);
                                  setReportCardStudent(st);
                                }}
                                className="inline-flex items-center gap-1 rounded-lg border border-slate-200 px-2.5 py-1.5 text-xs font-semibold text-[#092D56] hover:bg-slate-50"
                              >
                                <Eye className="h-3.5 w-3.5 text-[#F7941D]" />
                                <span>Report Card</span>
                              </button>
                            </div>
                          </td>
                        </tr>
                      );
                    })}
                    {examClassStudents.length === 0 && (
                      <tr>
                        <td colSpan={7} className="px-4 py-6 text-center text-slate-500">
                          No students enrolled in {activeExam.className || activeExam.classId}.
                        </td>
                      </tr>
                    )}
                  </tbody>
                </table>
              </div>
            </div>
          )}
        </div>
      </div>

      {/* Printable Report Card Modal */}
      {reportCardStudent && activeExam && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4">
          <div className="max-h-[92vh] w-full max-w-2xl overflow-y-auto rounded-2xl border border-slate-200 bg-white p-6 shadow-xl">
            <div className="flex items-start justify-between border-b-2 border-[#092D56] pb-4">
              <div className="flex items-center gap-3">
                <img
                  src={SCHOOL_LOGO_PATH}
                  alt={SCHOOL_NAME}
                  className="h-14 w-14 rounded-full border border-slate-200 object-cover"
                />
                <div>
                  <h3 className="font-display text-base font-extrabold text-[#092D56]">{SCHOOL_NAME}</h3>
                  <p className="text-xs font-semibold text-[#F7941D]">{SCHOOL_SLOGAN}</p>
                  <p className="text-xs text-slate-500">Official Student Academic Report Card · {activeExam.term}</p>
                </div>
              </div>
              <button
                type="button"
                onClick={() => setReportCardStudent(null)}
                className="no-print rounded-lg p-2 text-slate-500 hover:bg-slate-100"
              >
                <X className="h-5 w-5" />
              </button>
            </div>

            {(() => {
              const stuResults = results.filter(
                (r) => r.examId === activeExam.id && r.studentId === reportCardStudent.id
              );
              const totalObtained = stuResults.reduce((s, r) => s + r.totalScore, 0);
              const totalMax = stuResults.reduce((s, r) => s + r.maxScore, 0);
              const avgPct = totalMax > 0 ? Math.round((totalObtained / totalMax) * 1000) / 10 : 0;
              const overall = calculateGrade(avgPct, schoolSettings?.passMarkPercent || 50);

              return (
                <div className="mt-5 space-y-5">
                  <div className="grid grid-cols-2 gap-3 rounded-xl bg-slate-50 p-4 text-xs sm:grid-cols-4">
                    <div>
                      <span className="text-slate-500">Student Name</span>
                      <p className="font-bold text-[#092D56]">{reportCardStudent.fullName}</p>
                    </div>
                    <div>
                      <span className="text-slate-500">Student ID</span>
                      <p className="font-mono font-semibold text-[#092D56]">{reportCardStudent.studentCode}</p>
                    </div>
                    <div>
                      <span className="text-slate-500">Class</span>
                      <p className="font-semibold text-[#092D56]">{reportCardStudent.className || reportCardStudent.level}</p>
                    </div>
                    <div>
                      <span className="text-slate-500">Class Rank</span>
                      <p className="font-mono font-bold text-[#F7941D]">
                        <Award className="mr-1 inline h-3.5 w-3.5" />
                        #{classRankings[reportCardStudent.id!] || '—'}
                      </p>
                    </div>
                  </div>

                  <table className="w-full border border-slate-200 text-left text-xs">
                    <thead className="bg-[#092D56] text-white">
                      <tr>
                        <th className="px-3 py-2.5">Subject</th>
                        <th className="px-3 py-2.5 text-right">CA</th>
                        <th className="px-3 py-2.5 text-right">Mid</th>
                        <th className="px-3 py-2.5 text-right">Final</th>
                        <th className="px-3 py-2.5 text-right">Total</th>
                        <th className="px-3 py-2.5 text-right">Grade</th>
                        <th className="px-3 py-2.5 text-right">Status</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-200">
                      {stuResults.map((r) => (
                        <tr key={r.id}>
                          <td className="px-3 py-2 font-semibold text-[#092D56]">{r.subjectName}</td>
                          <td className="px-3 py-2 text-right font-mono tabular-nums">{r.continuousScore || 0}</td>
                          <td className="px-3 py-2 text-right font-mono tabular-nums">{r.midtermScore || 0}</td>
                          <td className="px-3 py-2 text-right font-mono tabular-nums">{r.finalScore || 0}</td>
                          <td className="px-3 py-2 text-right font-mono font-bold tabular-nums">
                            {r.totalScore}/{r.maxScore}
                          </td>
                          <td className="px-3 py-2 text-right font-mono font-bold">{r.grade}</td>
                          <td className={`px-3 py-2 text-right font-semibold ${r.passed ? 'text-emerald-700' : 'text-red-600'}`}>
                            {r.passed ? 'PASS' : 'FAIL'}
                          </td>
                        </tr>
                      ))}
                      {stuResults.length === 0 && (
                        <tr>
                          <td colSpan={7} className="px-3 py-4 text-center text-slate-500">
                            No subject scores entered for this exam yet.
                          </td>
                        </tr>
                      )}
                    </tbody>
                  </table>

                  <div className="flex flex-wrap items-center justify-between gap-4 rounded-xl border border-slate-200 p-4 text-sm">
                    <div>
                      <span className="text-xs text-slate-500">Total Marks: </span>
                      <strong className="font-mono text-[#092D56] tabular-nums">{totalObtained} / {totalMax}</strong>
                    </div>
                    <div>
                      <span className="text-xs text-slate-500">Average: </span>
                      <strong className="font-mono text-[#092D56] tabular-nums">{avgPct}% ({overall.grade})</strong>
                    </div>
                    <div>
                      <span className="text-xs text-slate-500">Result: </span>
                      <strong className={overall.passed ? 'text-emerald-700' : 'text-red-600'}>
                        {overall.passed ? 'PROMOTED / PASSED' : 'NEEDS IMPROVEMENT'}
                      </strong>
                    </div>
                  </div>

                  {aiRemarkResult && (
                    <div className="rounded-xl border border-[#F7941D]/40 bg-amber-50/50 p-4 text-xs space-y-2">
                      <p className="font-bold text-[#092D56]">Teacher & Principal Remarks</p>
                      <p className="text-slate-700">{aiRemarkResult.en}</p>
                      {aiRemarkResult.so && <p className="text-slate-600 italic">{aiRemarkResult.so}</p>}
                    </div>
                  )}

                  <div className="no-print flex flex-wrap justify-between gap-3 border-t border-slate-100 pt-4">
                    {canEdit && (
                      <button
                        type="button"
                        disabled={aiRemarkLoading}
                        onClick={() => handleGenerateAiRemark(reportCardStudent, stuResults)}
                        className="inline-flex items-center gap-2 rounded-lg border border-[#092D56]/20 bg-white px-4 py-2 text-xs font-semibold text-[#092D56] hover:bg-slate-50"
                      >
                        <Sparkles className="h-4 w-4 text-[#F7941D]" />
                        <span>{aiRemarkLoading ? 'Drafting bilingual remark...' : 'Draft AI Bilingual Remark'}</span>
                      </button>
                    )}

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
              );
            })()}
          </div>
        </div>
      )}
    </div>
  );
};
