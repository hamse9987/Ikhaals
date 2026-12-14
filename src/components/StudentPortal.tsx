import React, { useMemo } from 'react';
import { BookOpen, CalendarCheck, Clock, GraduationCap, Megaphone } from 'lucide-react';
import {
  type Announcement,
  type AttendanceRecord,
  type ExamResult,
  type HomeworkItem,
  type Language,
  type Student,
  type TimetableSlot,
  type UserProfile,
} from '../types';
import { t } from '../i18n';

interface StudentPortalProps {
  lang: Language;
  currentUser: UserProfile;
  studentProfile: Student | null;
  attendance: AttendanceRecord[];
  results: ExamResult[];
  homework: HomeworkItem[];
  timetables: TimetableSlot[];
  announcements: Announcement[];
}

export const StudentPortal: React.FC<StudentPortalProps> = ({
  lang,
  currentUser,
  studentProfile,
  attendance,
  results,
  homework,
  timetables,
  announcements,
}) => {
  const publishedResults = useMemo(() => results.filter((r) => r.published), [results]);
  const presentCount = attendance.filter((a) => a.status === 'present' || a.status === 'late').length;
  const attRate = attendance.length > 0 ? Math.round((presentCount / attendance.length) * 100) : 100;

  return (
    <div className="space-y-6">
      <div className="rounded-2xl border border-slate-200 bg-white p-6">
        <h2 className="font-display text-xl font-bold text-[#092D56]">
          {studentProfile?.fullName || currentUser.displayName}
        </h2>
        <p className="mt-1 text-sm text-slate-500">
          {studentProfile
            ? `${studentProfile.level} · ${studentProfile.className || studentProfile.classId} · ID ${studentProfile.studentCode}`
            : `Student Account (${currentUser.email}) — ask your administrator to link your student profile.`}
        </p>

        <div className="mt-6 grid grid-cols-1 gap-4 sm:grid-cols-3">
          <div className="rounded-xl border border-slate-200 p-4">
            <CalendarCheck className="h-5 w-5 text-[#F7941D]" />
            <p className="mt-2 font-display text-2xl font-bold text-[#092D56] tabular-nums">{attRate}%</p>
            <p className="text-xs text-slate-500">{t(lang, 'attendance')}</p>
          </div>
          <div className="rounded-xl border border-slate-200 p-4">
            <GraduationCap className="h-5 w-5 text-[#092D56]" />
            <p className="mt-2 font-display text-2xl font-bold text-[#092D56] tabular-nums">{publishedResults.length}</p>
            <p className="text-xs text-slate-500">{t(lang, 'exams')}</p>
          </div>
          <div className="rounded-xl border border-slate-200 p-4">
            <BookOpen className="h-5 w-5 text-[#F7941D]" />
            <p className="mt-2 font-display text-2xl font-bold text-[#092D56] tabular-nums">{homework.length}</p>
            <p className="text-xs text-slate-500">{t(lang, 'homework')}</p>
          </div>
        </div>
      </div>

      <div className="grid grid-cols-1 gap-6 lg:grid-cols-12">
        <div className="rounded-xl border border-slate-200 bg-white p-5 lg:col-span-6">
          <h3 className="font-display text-base font-bold text-[#092D56]">{t(lang, 'exams')}</h3>
          <div className="mt-3 divide-y divide-slate-100">
            {publishedResults.length === 0 ? (
              <p className="py-4 text-sm text-slate-500">No published exam results yet.</p>
            ) : (
              publishedResults.map((r) => (
                <div key={r.id} className="flex items-center justify-between py-2.5 text-sm">
                  <div>
                    <p className="font-semibold text-[#092D56]">{r.subjectName}</p>
                    <p className="text-xs text-slate-500">{r.examTitle}</p>
                  </div>
                  <span className="font-mono font-bold text-[#092D56] tabular-nums">
                    {r.totalScore}/{r.maxScore} · {r.grade}
                  </span>
                </div>
              ))
            )}
          </div>
        </div>

        <div className="rounded-xl border border-slate-200 bg-white p-5 lg:col-span-6">
          <h3 className="flex items-center gap-2 font-display text-base font-bold text-[#092D56]">
            <Clock className="h-4 w-4 text-[#F7941D]" />
            <span>{t(lang, 'timetable')}</span>
          </h3>
          <div className="mt-3 divide-y divide-slate-100">
            {timetables.length === 0 ? (
              <p className="py-4 text-sm text-slate-500">No timetable slots available.</p>
            ) : (
              timetables.map((slot) => (
                <div key={slot.id} className="flex items-center justify-between py-2.5 text-xs">
                  <div>
                    <p className="font-bold text-[#092D56]">{slot.subjectName}</p>
                    <p className="text-slate-500">{slot.dayOfWeek} · {slot.teacherName}</p>
                  </div>
                  <span className="font-mono text-slate-600 tabular-nums">{slot.startTime} - {slot.endTime}</span>
                </div>
              ))
            )}
          </div>
        </div>
      </div>

      <div className="rounded-xl border border-slate-200 bg-white p-5">
        <h3 className="flex items-center gap-2 font-display text-base font-bold text-[#092D56]">
          <Megaphone className="h-4 w-4 text-[#F7941D]" />
          <span>{t(lang, 'announcements')}</span>
        </h3>
        <div className="mt-3 divide-y divide-slate-100">
          {announcements.map((ann) => (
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
  );
};
