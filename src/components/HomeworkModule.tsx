import React, { useMemo, useState } from 'react';
import { BookOpen, CheckCircle2, FileText, Plus, Send } from 'lucide-react';
import {
  type HomeworkItem,
  type HomeworkSubmission,
  type Language,
  type SchoolClass,
  type Student,
  type Subject,
  type UserProfile,
} from '../types';
import { t } from '../i18n';
import { COLLECTIONS, createRecord, updateRecord } from '../services/firestoreService';

interface HomeworkModuleProps {
  lang: Language;
  currentUser: UserProfile;
  classes: SchoolClass[];
  subjects: Subject[];
  students: Student[];
  homework: HomeworkItem[];
  submissions: HomeworkSubmission[];
  onRefresh: () => Promise<void>;
}

export const HomeworkModule: React.FC<HomeworkModuleProps> = ({
  lang,
  currentUser,
  classes,
  subjects,
  students,
  homework,
  submissions,
  onRefresh,
}) => {
  const canAssign = ['super_admin', 'school_admin', 'principal', 'teacher'].includes(currentUser.role);
  const authorizedClasses = useMemo(() => {
    if (currentUser.role === 'teacher') {
      const assigned = currentUser.assignedClassIds || [];
      return classes.filter((c) => assigned.includes(c.id || ''));
    }
    return classes;
  }, [classes, currentUser]);

  const [title, setTitle] = useState('');
  const [description, setDescription] = useState('');
  const [classId, setClassId] = useState(authorizedClasses[0]?.id || classes[0]?.id || '');
  const [subjectName, setSubjectName] = useState('');
  const [dueDate, setDueDate] = useState(new Date(Date.now() + 3 * 86400000).toISOString().slice(0, 10));
  const [kind, setKind] = useState<'homework' | 'material'>('homework');
  const [attachmentUrl, setAttachmentUrl] = useState('');
  const [attachmentName, setAttachmentName] = useState('');

  const [selectedHwId, setSelectedHwId] = useState<string | null>(null);
  const [subText, setSubText] = useState('');
  const [feedbackDraft, setFeedbackDraft] = useState<Record<string, { grade: string; feedback: string }>>({});
  const [saving, setSaving] = useState(false);

  const handleCreateHomework = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!title.trim() || !classId) return;
    const cls = classes.find((c) => c.id === classId);
    const matchingSubj = subjects.find((s) => s.classId === classId && s.name === subjectName);
    setSaving(true);
    try {
      const hwId = await createRecord(COLLECTIONS.homework, 'hw', {
        title: title.trim(),
        description: description.trim(),
        classId,
        className: cls?.name || '',
        subjectId: matchingSubj?.id || '',
        subjectName: subjectName.trim() || 'General',
        teacherUid: currentUser.uid,
        teacherName: currentUser.displayName,
        dueDate,
        attachmentUrl: attachmentUrl.trim(),
        attachmentName: attachmentName.trim() || (attachmentUrl ? 'Resource Link' : ''),
        kind,
      });

      // Notify parents of students in that class
      const classStudents = students.filter((s) => s.classId === classId && s.parentUid);
      const notified = new Set<string>();
      for (const st of classStudents) {
        if (st.parentUid && !notified.has(st.parentUid)) {
          notified.add(st.parentUid);
          await createRecord(COLLECTIONS.notifications, 'notif_hw', {
            recipientUid: st.parentUid,
            title: `New ${kind === 'material' ? 'Learning Material' : 'Homework'}: ${title.trim()}`,
            titleSomali: `Shaqo-Guri Cusub: ${title.trim()}`,
            message: `${subjectName || 'Subject'} for ${cls?.name || ''} — Due ${dueDate}.`,
            messageSomali: `${subjectName || 'Maaddada'} ee ${cls?.name || ''} — Waqtiga ugu dambeeya ${dueDate}.`,
            type: 'homework',
            read: false,
            studentId: st.id || '',
            senderUid: currentUser.uid,
          });
        }
      }

      setTitle('');
      setDescription('');
      setAttachmentUrl('');
      setAttachmentName('');
      setSelectedHwId(hwId);
      await onRefresh();
    } finally {
      setSaving(false);
    }
  };

  const handleStudentSubmit = async (hw: HomeworkItem) => {
    if (!hw.id || !subText.trim()) return;
    const myStudent = students[0];
    if (!myStudent?.id) return;
    setSaving(true);
    try {
      await createRecord(COLLECTIONS.submissions, 'subm', {
        homeworkId: hw.id,
        studentId: myStudent.id,
        studentName: myStudent.fullName,
        parentUid: myStudent.parentUid || '',
        studentUid: myStudent.studentUid || '',
        classId: hw.classId,
        submissionText: subText.trim(),
        status: 'submitted',
      });
      setSubText('');
      await onRefresh();
    } finally {
      setSaving(false);
    }
  };

  const handleReviewSubmission = async (sub: HomeworkSubmission) => {
    if (!sub.id) return;
    const draft = feedbackDraft[sub.id] || { grade: sub.grade || 'A', feedback: sub.feedback || 'Well done.' };
    setSaving(true);
    try {
      await updateRecord(COLLECTIONS.submissions, sub.id, {
        grade: draft.grade,
        feedback: draft.feedback,
        status: 'reviewed',
      });
      await onRefresh();
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="space-y-6">
      <div>
        <h2 className="font-display text-xl font-bold text-[#092D56]">{t(lang, 'homework')}</h2>
        <p className="text-sm text-slate-500">
          {lang === 'so'
            ? 'Shaqo-guriga ardayda, casharrada la soo dejiyo, iyo qiimeynta macallimiinta.'
            : 'Assign class homework, publish study materials, and review student submissions.'}
        </p>
      </div>

      <div className="grid grid-cols-1 gap-6 lg:grid-cols-12">
        {canAssign && (
          <form onSubmit={handleCreateHomework} className="rounded-xl border border-slate-200 bg-white p-5 space-y-3 lg:col-span-4">
            <h3 className="flex items-center gap-2 font-display text-sm font-bold text-[#092D56]">
              <Plus className="h-4 w-4 text-[#F7941D]" />
              <span>Assign Homework / Material</span>
            </h3>
            <div className="grid grid-cols-2 gap-2">
              <button
                type="button"
                onClick={() => setKind('homework')}
                className={`rounded-lg border py-1.5 text-xs font-semibold ${kind === 'homework' ? 'border-[#092D56] bg-[#092D56] text-white' : 'border-slate-200 text-slate-600'}`}
              >
                Homework
              </button>
              <button
                type="button"
                onClick={() => setKind('material')}
                className={`rounded-lg border py-1.5 text-xs font-semibold ${kind === 'material' ? 'border-[#092D56] bg-[#092D56] text-white' : 'border-slate-200 text-slate-600'}`}
              >
                Study Material
              </button>
            </div>
            <input
              required
              value={title}
              onChange={(e) => setTitle(e.target.value)}
              placeholder="Assignment Title"
              className="w-full rounded-lg border border-slate-200 px-3 py-2 text-sm"
            />
            <select
              required
              value={classId}
              onChange={(e) => setClassId(e.target.value)}
              className="w-full rounded-lg border border-slate-200 px-3 py-2 text-sm"
            >
              <option value="">Select Class...</option>
              {authorizedClasses.map((c) => (
                <option key={c.id} value={c.id}>{c.name} ({c.level})</option>
              ))}
            </select>
            <input
              required
              value={subjectName}
              onChange={(e) => setSubjectName(e.target.value)}
              placeholder="Subject (e.g. English, Mathematics)"
              className="w-full rounded-lg border border-slate-200 px-3 py-2 text-sm"
            />
            <div>
              <label className="text-xs font-semibold text-slate-500">Due Date</label>
              <input
                type="date"
                required
                value={dueDate}
                onChange={(e) => setDueDate(e.target.value)}
                className="mt-1 w-full rounded-lg border border-slate-200 px-3 py-2 text-sm"
              />
            </div>
            <textarea
              required
              rows={3}
              value={description}
              onChange={(e) => setDescription(e.target.value)}
              placeholder="Instructions and tasks..."
              className="w-full rounded-lg border border-slate-200 px-3 py-2 text-sm"
            />
            <input
              value={attachmentUrl}
              onChange={(e) => setAttachmentUrl(e.target.value)}
              placeholder="Document / Worksheet URL (optional)"
              className="w-full rounded-lg border border-slate-200 px-3 py-2 text-sm"
            />
            <button type="submit" disabled={saving} className="w-full rounded-lg bg-[#F7941D] py-2 text-xs font-bold text-[#092D56]">
              Publish to Class
            </button>
          </form>
        )}

        <div className={`space-y-4 ${canAssign ? 'lg:col-span-8' : 'lg:col-span-12'}`}>
          {homework.length === 0 ? (
            <div className="rounded-xl border border-slate-200 bg-white p-8 text-center text-sm text-slate-500">
              No homework or learning materials published yet.
            </div>
          ) : (
            homework.map((hw) => {
              const hwSubs = submissions.filter((s) => s.homeworkId === hw.id);
              const isExpanded = selectedHwId === hw.id;
              return (
                <div key={hw.id} className="rounded-xl border border-slate-200 bg-white p-5">
                  <div className="flex flex-wrap items-start justify-between gap-3">
                    <div>
                      <div className="flex flex-wrap items-center gap-2 text-xs text-slate-500">
                        <span className="font-semibold text-[#F7941D] uppercase">{hw.kind}</span>
                        <span>·</span>
                        <span>{hw.className || hw.classId}</span>
                        <span>·</span>
                        <span>{hw.subjectName}</span>
                        <span>·</span>
                        <span>Due {hw.dueDate}</span>
                      </div>
                      <h4 className="mt-1 flex items-center gap-2 font-display text-base font-bold text-[#092D56]">
                        {hw.kind === 'material' ? <FileText className="h-4 w-4 text-[#F7941D]" /> : <BookOpen className="h-4 w-4 text-[#092D56]" />}
                        <span>{hw.title}</span>
                      </h4>
                      <p className="mt-2 text-sm text-slate-600 whitespace-pre-line">{hw.description}</p>
                      {hw.attachmentUrl && (
                        <a
                          href={hw.attachmentUrl}
                          target="_blank"
                          rel="noreferrer"
                          className="mt-2 inline-block text-xs font-semibold text-[#092D56] underline hover:text-[#F7941D]"
                        >
                          Open Attached Document ({hw.attachmentName || 'Attachment'})
                        </a>
                      )}
                    </div>

                    <button
                      type="button"
                      onClick={() => setSelectedHwId(isExpanded ? null : hw.id!)}
                      className="rounded-lg border border-slate-200 px-3 py-1.5 text-xs font-semibold text-[#092D56] hover:bg-slate-50"
                    >
                      Submissions ({hwSubs.length})
                    </button>
                  </div>

                  {isExpanded && (
                    <div className="mt-4 border-t border-slate-100 pt-4 space-y-3">
                      {!canAssign && hw.kind === 'homework' && students.length > 0 && (
                        <div className="flex gap-2">
                          <input
                            value={subText}
                            onChange={(e) => setSubText(e.target.value)}
                            placeholder="Write your homework answer or submission note..."
                            className="flex-1 rounded-lg border border-slate-200 px-3 py-2 text-sm"
                          />
                          <button
                            type="button"
                            disabled={saving}
                            onClick={() => handleStudentSubmit(hw)}
                            className="inline-flex items-center gap-1.5 rounded-lg bg-[#092D56] px-4 py-2 text-xs font-semibold text-white"
                          >
                            <Send className="h-3.5 w-3.5" />
                            <span>{t(lang, 'submitHomework')}</span>
                          </button>
                        </div>
                      )}

                      {hwSubs.map((sub) => {
                        const draft = feedbackDraft[sub.id!] || {
                          grade: sub.grade || 'A',
                          feedback: sub.feedback || '',
                        };
                        return (
                          <div key={sub.id} className="rounded-lg border border-slate-100 bg-slate-50 p-3 text-xs">
                            <div className="flex items-center justify-between font-semibold text-[#092D56]">
                              <span>{sub.studentName}</span>
                              <span className={sub.status === 'reviewed' ? 'text-emerald-700' : 'text-[#F7941D]'}>
                                <CheckCircle2 className="mr-1 inline h-3.5 w-3.5" />
                                {sub.status.toUpperCase()} {sub.grade ? `· ${sub.grade}` : ''}
                              </span>
                            </div>
                            <p className="mt-1 text-slate-700">{sub.submissionText}</p>
                            {sub.feedback && <p className="mt-1 text-slate-500">Feedback: {sub.feedback}</p>}

                            {canAssign && (
                              <div className="mt-2 flex flex-wrap gap-2">
                                <input
                                  value={draft.grade}
                                  onChange={(e) =>
                                    setFeedbackDraft({ ...feedbackDraft, [sub.id!]: { ...draft, grade: e.target.value } })
                                  }
                                  placeholder="Grade"
                                  className="w-20 rounded border border-slate-200 bg-white px-2 py-1"
                                />
                                <input
                                  value={draft.feedback}
                                  onChange={(e) =>
                                    setFeedbackDraft({ ...feedbackDraft, [sub.id!]: { ...draft, feedback: e.target.value } })
                                  }
                                  placeholder="Teacher feedback..."
                                  className="flex-1 rounded border border-slate-200 bg-white px-2 py-1"
                                />
                                <button
                                  type="button"
                                  onClick={() => handleReviewSubmission(sub)}
                                  className="rounded bg-[#092D56] px-3 py-1 font-semibold text-white"
                                >
                                  Save Review
                                </button>
                              </div>
                            )}
                          </div>
                        );
                      })}
                    </div>
                  )}
                </div>
              );
            })
          )}
        </div>
      </div>
    </div>
  );
};
