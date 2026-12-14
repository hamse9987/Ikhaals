import React from 'react';
import { ArrowRight, BookOpen, CalendarCheck, CreditCard, Globe, GraduationCap, ShieldCheck, Users } from 'lucide-react';
import {
  CLASSROOM_IMAGE_PATH,
  SCHOOL_LOGO_PATH,
  SCHOOL_NAME,
  SCHOOL_SLOGAN,
  type Language,
} from '../types';
import { t } from '../i18n';
import { PWAInstallButton } from './PWAControls';

interface PublicLandingProps {
  lang: Language;
  onToggleLang: () => void;
  onSignIn: () => void;
  signingIn: boolean;
  authError: string | null;
}

export const PublicLanding: React.FC<PublicLandingProps> = ({
  lang,
  onToggleLang,
  onSignIn,
  signingIn,
  authError,
}) => {
  return (
    <div className="min-h-screen bg-white text-[#092D56]">
      {/* Strict 3-Zone Top Bar Contract */}
      <header className="border-b border-slate-200 bg-white">
        <div className="mx-auto flex max-w-7xl items-center justify-between gap-8 px-4 py-3.5 sm:px-6 lg:px-8">
          <a href="#top" className="flex items-center gap-3 whitespace-nowrap shrink-0">
            <img
              src={SCHOOL_LOGO_PATH}
              alt={SCHOOL_NAME}
              className="h-10 w-10 rounded-full border border-slate-200 object-cover"
            />
            <span className="font-display text-lg font-bold tracking-tight text-[#092D56] whitespace-nowrap shrink-0">
              {t(lang, 'shortName')}
            </span>
          </a>

          <nav className="hidden items-center gap-6 text-sm font-medium text-slate-600 md:flex">
            <a href="#programs" className="whitespace-nowrap shrink-0 hover:text-[#092D56] hover:underline">
              {lang === 'so' ? 'Qaybaha' : 'Programs'}
            </a>
            <a href="#parents" className="whitespace-nowrap shrink-0 hover:text-[#092D56] hover:underline">
              {lang === 'so' ? 'Waalidiinta' : 'Parents'}
            </a>
            <a href="#portals" className="whitespace-nowrap shrink-0 hover:text-[#092D56] hover:underline">
              {lang === 'so' ? 'Nidaamka' : 'Portals'}
            </a>
            <a href="#contact" className="whitespace-nowrap shrink-0 hover:text-[#092D56] hover:underline">
              {lang === 'so' ? 'Xiriirka' : 'Contact'}
            </a>
          </nav>

          <div className="flex items-center shrink-0">
            <button
              type="button"
              onClick={onSignIn}
              disabled={signingIn}
              className="inline-flex min-h-[44px] items-center gap-2 rounded-lg bg-[#F7941D] px-5 py-2 text-sm font-bold text-[#092D56] transition hover:bg-[#E07E0B] disabled:opacity-60 whitespace-nowrap shrink-0"
            >
              <span>{signingIn ? (lang === 'so' ? 'Sug...' : 'Signing in...') : t(lang, 'portalLogin')}</span>
              <ArrowRight className="h-4 w-4" />
            </button>
          </div>
        </div>
      </header>

      {/* Hero Section */}
      <section id="top" className="border-b border-slate-100 bg-white">
        <div className="mx-auto grid max-w-7xl grid-cols-1 items-stretch gap-10 px-4 py-12 sm:px-6 lg:grid-cols-12 lg:px-8 lg:py-16">
          <div className="flex flex-col justify-between lg:col-span-7">
            <div>
              <div className="flex flex-wrap items-center gap-3 text-xs font-semibold text-slate-500">
                <span>{SCHOOL_NAME}</span>
                <span aria-hidden="true">·</span>
                <span className="text-[#F7941D]">{SCHOOL_SLOGAN}</span>
              </div>

              <h1
                className="mt-4 max-w-2xl font-display text-3xl font-extrabold tracking-tight text-[#092D56] sm:text-5xl"
                style={{ textWrap: 'balance' }}
              >
                {t(lang, 'landingHeroTitle')}
              </h1>

              <p className="mt-5 max-w-xl text-base leading-relaxed text-slate-600">
                {t(lang, 'landingHeroSubtitle')}
              </p>

              {authError && (
                <div className="mt-5 max-w-xl rounded-xl border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-800">
                  {authError}
                </div>
              )}

              <div className="mt-8 flex flex-wrap items-center gap-3">
                <button
                  type="button"
                  onClick={onSignIn}
                  disabled={signingIn}
                  className="inline-flex min-h-[48px] items-center gap-3 rounded-xl bg-[#092D56] px-6 py-3 text-sm font-semibold text-white transition hover:bg-[#0F3E73] disabled:opacity-60 whitespace-nowrap shrink-0"
                >
                  <ShieldCheck className="h-5 w-5 text-[#F7941D]" />
                  <span>{t(lang, 'signInWithGoogle')}</span>
                </button>

                <button
                  type="button"
                  onClick={onToggleLang}
                  className="inline-flex min-h-[48px] items-center gap-2 rounded-xl border border-slate-200 bg-white px-4 py-3 text-sm font-semibold text-[#092D56] transition hover:bg-slate-50 whitespace-nowrap shrink-0"
                >
                  <Globe className="h-4 w-4 text-[#F7941D]" />
                  <span>{lang === 'en' ? 'Af-Soomaali' : 'English'}</span>
                </button>

                <PWAInstallButton lang={lang} />
              </div>
            </div>

            <div className="mt-10 grid grid-cols-3 gap-6 border-t border-slate-100 pt-6">
              <div>
                <p className="font-display text-xl font-bold text-[#092D56] tabular-nums">KG – Grade 8</p>
                <p className="mt-1 text-xs text-slate-500">
                  {lang === 'so' ? 'Xanaanada, Hoose & Dhexe' : 'Kindergarten, Primary & Intermediate'}
                </p>
              </div>
              <div>
                <p className="font-display text-xl font-bold text-[#092D56] tabular-nums">8 Portals</p>
                <p className="mt-1 text-xs text-slate-500">
                  {lang === 'so' ? 'Maamul, Macallin, Waalid & Arday' : 'Admin, Teacher, Finance, Parent & Student'}
                </p>
              </div>
              <div>
                <p className="font-display text-xl font-bold text-[#092D56] tabular-nums">EN / SO</p>
                <p className="mt-1 text-xs text-slate-500">
                  {lang === 'so' ? 'Laba Luqadood oo Buuxa' : 'Full Bilingual Experience'}
                </p>
              </div>
            </div>
          </div>

          <div className="lg:col-span-5">
            <div className="relative h-full min-h-[320px] overflow-hidden rounded-2xl border border-slate-200 bg-[#092D56]">
              <img
                src={CLASSROOM_IMAGE_PATH}
                alt="Ikhlaas School Classroom"
                referrerPolicy="no-referrer"
                className="h-full w-full object-cover"
                onError={(e) => {
                  (e.currentTarget as HTMLImageElement).style.display = 'none';
                }}
              />
              <div className="absolute inset-0 bg-gradient-to-t from-[#092D56]/90 via-[#092D56]/25 to-transparent" />
              <div className="absolute bottom-0 left-0 right-0 p-6 text-white">
                <div className="flex items-center gap-3">
                  <img
                    src={SCHOOL_LOGO_PATH}
                    alt={SCHOOL_NAME}
                    className="h-14 w-14 rounded-full border-2 border-[#F7941D] bg-white object-cover"
                  />
                  <div>
                    <p className="font-display text-base font-bold">{SCHOOL_NAME}</p>
                    <p className="text-sm font-medium text-[#F7941D]">{SCHOOL_SLOGAN}</p>
                  </div>
                </div>
              </div>
            </div>
          </div>
        </div>
      </section>

      {/* Academic Divisions */}
      <section id="programs" className="border-b border-slate-100 bg-slate-50/70 py-14">
        <div className="mx-auto max-w-7xl px-4 sm:px-6 lg:px-8">
          <div className="max-w-2xl">
            <h2 className="font-display text-2xl font-bold text-[#092D56] sm:text-3xl">
              {t(lang, 'programsTitle')}
            </h2>
            <p className="mt-2 text-sm text-slate-600">
              {lang === 'so'
                ? 'Manhaj habaysan oo u diyaariya arday kasta heerka waxbarasho ee xiga.'
                : 'Structured academic pathways built for strong foundational literacy, STEM mastery, and character growth.'}
            </p>
          </div>

          <div className="mt-8 grid grid-cols-1 gap-6 md:grid-cols-3">
            <div className="rounded-xl border border-slate-200 bg-white p-6">
              <p className="text-xs font-semibold text-[#F7941D]">01 · Early Years</p>
              <h3 className="mt-2 font-display text-lg font-bold text-[#092D56]">{t(lang, 'kgTitle')}</h3>
              <p className="mt-2 text-sm leading-relaxed text-slate-600">{t(lang, 'kgDesc')}</p>
            </div>

            <div className="rounded-xl border border-slate-200 bg-white p-6">
              <p className="text-xs font-semibold text-[#F7941D]">02 · Foundation</p>
              <h3 className="mt-2 font-display text-lg font-bold text-[#092D56]">{t(lang, 'primaryTitle')}</h3>
              <p className="mt-2 text-sm leading-relaxed text-slate-600">{t(lang, 'primaryDesc')}</p>
            </div>

            <div className="rounded-xl border border-slate-200 bg-white p-6">
              <p className="text-xs font-semibold text-[#F7941D]">03 · Advancement</p>
              <h3 className="mt-2 font-display text-lg font-bold text-[#092D56]">{t(lang, 'intermediateTitle')}</h3>
              <p className="mt-2 text-sm leading-relaxed text-slate-600">{t(lang, 'intermediateDesc')}</p>
            </div>
          </div>
        </div>
      </section>

      {/* Parent & Role Portals */}
      <section id="parents" className="border-b border-slate-100 bg-white py-14">
        <div className="mx-auto grid max-w-7xl grid-cols-1 gap-10 px-4 sm:px-6 lg:grid-cols-12 lg:px-8">
          <div className="lg:col-span-5">
            <p className="text-xs font-semibold text-[#F7941D]">
              {lang === 'so' ? 'Xarunta Waalidka & Macallinka' : 'Mobile-Ready Parent Portal'}
            </p>
            <h2 className="mt-2 font-display text-2xl font-bold text-[#092D56] sm:text-3xl">
              {t(lang, 'parentConnectTitle')}
            </h2>
            <p className="mt-3 text-sm leading-relaxed text-slate-600">
              {t(lang, 'parentConnectDesc')}
            </p>
            <button
              type="button"
              onClick={onSignIn}
              className="mt-6 inline-flex min-h-[44px] items-center gap-2 rounded-lg bg-[#F7941D] px-5 py-2.5 text-sm font-bold text-[#092D56] transition hover:bg-[#E07E0B]"
            >
              <span>{t(lang, 'portalLogin')}</span>
              <ArrowRight className="h-4 w-4" />
            </button>
          </div>

          <div id="portals" className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:col-span-7">
            <div className="rounded-xl border border-slate-200 p-5">
              <CalendarCheck className="h-5 w-5 text-[#F7941D]" />
              <h3 className="mt-3 font-display text-base font-bold text-[#092D56]">
                {lang === 'so' ? 'Xaadirinta & Ogeysiisyada' : 'Attendance & Instant Alerts'}
              </h3>
              <p className="mt-1 text-sm text-slate-600">
                {lang === 'so'
                  ? 'Waalidiinta waxaa toos loogu diraa ogeysiis marka ardaygu maqnaado.'
                  : 'Automatic parent alerts when a child is marked absent, plus monthly attendance logs.'}
              </p>
            </div>

            <div className="rounded-xl border border-slate-200 p-5">
              <GraduationCap className="h-5 w-5 text-[#F7941D]" />
              <h3 className="mt-3 font-display text-base font-bold text-[#092D56]">
                {lang === 'so' ? 'Imtixaanaadka & Kaarka Natiijada' : 'Exams & Printable Report Cards'}
              </h3>
              <p className="mt-1 text-sm text-slate-600">
                {lang === 'so'
                  ? 'Xisaabinta darajada, darajada fasalka, iyo daabacaadda natiijooyinka.'
                  : 'Automated grading, class rankings, and official printable PDF report cards.'}
              </p>
            </div>

            <div className="rounded-xl border border-slate-200 p-5">
              <CreditCard className="h-5 w-5 text-[#F7941D]" />
              <h3 className="mt-3 font-display text-base font-bold text-[#092D56]">
                {lang === 'so' ? 'Lacag-Bixinta & Rasiidhada' : 'Verified Fees & Mobile Money'}
              </h3>
              <p className="mt-1 text-sm text-slate-600">
                {lang === 'so'
                  ? 'Caddaan iyo Mobile Money la xaqiijiyay oo leh rasiidh rasmi ah.'
                  : 'Cash & verified mobile money tracking with official school-stamped receipts.'}
              </p>
            </div>

            <div className="rounded-xl border border-slate-200 p-5">
              <BookOpen className="h-5 w-5 text-[#F7941D]" />
              <h3 className="mt-3 font-display text-base font-bold text-[#092D56]">
                {lang === 'so' ? 'Shaqo-Guriga & Fariimaha' : 'Homework & Teacher Messaging'}
              </h3>
              <p className="mt-1 text-sm text-slate-600">
                {lang === 'so'
                  ? 'Jadwalka fasalka, casharrada, iyo la hadalka macallimiinta.'
                  : 'Daily assignments, timetables, and private parent-teacher communication.'}
              </p>
            </div>
          </div>
        </div>
      </section>

      {/* Quiet Footer */}
      <footer id="contact" className="bg-[#092D56] py-10 text-white">
        <div className="mx-auto flex max-w-7xl flex-col justify-between gap-6 px-4 sm:flex-row sm:items-center sm:px-6 lg:px-8">
          <div className="flex items-center gap-3">
            <img
              src={SCHOOL_LOGO_PATH}
              alt={SCHOOL_NAME}
              className="h-11 w-11 rounded-full border border-white/20 bg-white object-cover"
            />
            <div>
              <p className="font-display text-sm font-bold">{SCHOOL_NAME}</p>
              <p className="text-xs text-[#F7941D]">{SCHOOL_SLOGAN}</p>
            </div>
          </div>
          <div className="flex flex-wrap items-center gap-6 text-xs text-slate-300">
            <span className="inline-flex items-center gap-1.5">
              <Users className="h-4 w-4 text-[#F7941D]" />
              <span>info@ikhlaasschool.edu.so</span>
            </span>
            <span>© {new Date().getFullYear()} Ikhlaas School Management System</span>
          </div>
        </div>
      </footer>
    </div>
  );
};
