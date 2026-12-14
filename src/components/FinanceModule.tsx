import React, { useMemo, useState } from 'react';
import { CheckCircle2, CreditCard, Download, Plus, Printer, ShieldAlert, X, XCircle } from 'lucide-react';
import {
  SCHOOL_LOGO_PATH,
  SCHOOL_NAME,
  SCHOOL_SLOGAN,
  type ExpenseRecord,
  type FeeStructure,
  type Language,
  type PaymentMethod,
  type PaymentRecord,
  type SchoolLevel,
  type Student,
  type UserProfile,
} from '../types';
import { t } from '../i18n';
import { COLLECTIONS, createRecord, logAuditAction, updateRecord } from '../services/firestoreService';
import { exportToCsv, generateReceiptCode } from '../utils/exportAndGrade';

interface FinanceModuleProps {
  lang: Language;
  currentUser: UserProfile;
  students: Student[];
  feeStructures: FeeStructure[];
  payments: PaymentRecord[];
  expenses: ExpenseRecord[];
  onRefresh: () => Promise<void>;
}

export const FinanceModule: React.FC<FinanceModuleProps> = ({
  lang,
  currentUser,
  students,
  feeStructures,
  payments,
  expenses,
  onRefresh,
}) => {
  const isAccountant = ['super_admin', 'school_admin', 'principal', 'accountant'].includes(currentUser.role);
  const canRecord = isAccountant || currentUser.role === 'receptionist';

  const [subTab, setSubTab] = useState<'payments' | 'structures' | 'expenses' | 'statements'>('payments');
  const [receiptPayment, setReceiptPayment] = useState<PaymentRecord | null>(null);

  // Record payment form
  const [stuId, setStuId] = useState(students[0]?.id || '');
  const [feeType, setFeeType] = useState<PaymentRecord['feeType']>('tuition');
  const [amountDue, setAmountDue] = useState(45);
  const [discount, setDiscount] = useState(0);
  const [amountPaid, setAmountPaid] = useState(45);
  const [payMethod, setPayMethod] = useState<PaymentMethod>('cash');
  const [mmProvider, setMmProvider] = useState('EVC Plus');
  const [mmRef, setMmRef] = useState('');
  const [payMonth, setPayMonth] = useState(new Date().toISOString().slice(0, 7));
  const [payNotes, setPayNotes] = useState('');

  // Fee structure form
  const [fsTitle, setFsTitle] = useState('');
  const [fsLevel, setFsLevel] = useState<SchoolLevel | 'All'>('Primary');
  const [fsReg, setFsReg] = useState(30);
  const [fsTuition, setFsTuition] = useState(45);
  const [fsExam, setFsExam] = useState(15);
  const [fsOther, setFsOther] = useState(0);

  // Expense form
  const [expTitle, setExpTitle] = useState('');
  const [expCat, setExpCat] = useState('Salaries');
  const [expAmount, setExpAmount] = useState(0);
  const [expDate, setExpDate] = useState(new Date().toISOString().slice(0, 10));
  const [expVendor, setExpVendor] = useState('');
  const [expNotes, setExpNotes] = useState('');

  const [saving, setSaving] = useState(false);
  const [statusMessage, setStatusMessage] = useState<string | null>(null);

  // Auto-populate suggested fee when student or feeType changes
  const applyFeeDefaults = (selectedStuId: string, selectedType: PaymentRecord['feeType']) => {
    const st = students.find((s) => s.id === selectedStuId);
    if (!st) return;
    const structure = feeStructures.find((f) => f.level === st.level) || feeStructures[0];
    let base = 45;
    if (structure) {
      base =
        selectedType === 'registration'
          ? structure.registrationFee
          : selectedType === 'exam'
            ? structure.examFee
            : selectedType === 'other'
              ? structure.otherFees
              : structure.monthlyTuitionFee;
    }
    const scholarshipCut = Math.round((base * (st.scholarshipPercent || 0)) / 100);
    const disc = Math.min(base, scholarshipCut + (st.discountAmount || 0));
    setAmountDue(base);
    setDiscount(disc);
    setAmountPaid(Math.max(0, base - disc));
  };

  const handleRecordPayment = async (e: React.FormEvent) => {
    e.preventDefault();
    const st = students.find((s) => s.id === stuId);
    if (!st?.id) return;
    setStatusMessage(null);

    if (payMethod === 'mobile_money' && mmRef.trim().length < 4) {
      setStatusMessage('Please enter a valid mobile money transaction reference ID.');
      return;
    }

    setSaving(true);
    try {
      let verificationStatus: PaymentRecord['verificationStatus'] =
        payMethod === 'cash' ? 'verified' : 'pending_verification';

      // Call server verification endpoint for mobile money (never marks verified without real gateway confirmation)
      if (payMethod === 'mobile_money') {
        const verifyRes = await fetch('/api/payments/verify-mobile-money', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            provider: mmProvider,
            reference: mmRef.trim(),
            amount: Number(amountPaid),
          }),
        });
        const verifyData = (await verifyRes.json()) as { verified?: boolean; message?: string };
        if (verifyData.verified === true) {
          verificationStatus = 'verified';
        } else {
          setStatusMessage(
            verifyData.message ||
              'Mobile money recorded as Pending Verification until confirmed by the Accountant.'
          );
        }
      }

      const netDue = Math.max(0, Number(amountDue) - Number(discount));
      const paidNum = Math.max(0, Number(amountPaid));
      const balance = Math.max(0, netDue - paidNum);
      const receiptNumber = generateReceiptCode();

      const payId = await createRecord(COLLECTIONS.payments, 'pay', {
        receiptNumber,
        studentId: st.id,
        studentName: st.fullName,
        parentUid: st.parentUid || '',
        classId: st.classId,
        feeType,
        amountDue: Number(amountDue),
        discount: Number(discount),
        amountPaid: paidNum,
        balance,
        paymentMethod: payMethod,
        mobileMoneyProvider: payMethod === 'mobile_money' ? mmProvider : '',
        mobileMoneyRef: payMethod === 'mobile_money' ? mmRef.trim() : '',
        verificationStatus,
        month: payMonth,
        notes: payNotes.trim(),
        recordedByUid: currentUser.uid,
        verifiedByUid: verificationStatus === 'verified' ? currentUser.uid : '',
      });

      if (st.parentUid && verificationStatus === 'verified') {
        await createRecord(COLLECTIONS.notifications, 'notif_pay', {
          recipientUid: st.parentUid,
          title: `Payment Receipt Issued: ${receiptNumber}`,
          titleSomali: `Rasiidhka Lacagta: ${receiptNumber}`,
          message: `Payment of $${paidNum} for ${st.fullName} (${feeType}) verified. Remaining balance: $${balance}.`,
          messageSomali: `Lacagta $${paidNum} ee ${st.fullName} waa la xaqiijiyay. Haraaga: $${balance}.`,
          type: 'payment',
          read: false,
          studentId: st.id,
          senderUid: currentUser.uid,
        });
      }

      await logAuditAction(
        currentUser,
        'RECORD_PAYMENT',
        COLLECTIONS.payments,
        payId,
        `Recorded ${payMethod} payment $${paidNum} (${verificationStatus}) for ${st.fullName}`
      );
      setMmRef('');
      setPayNotes('');
      await onRefresh();
    } finally {
      setSaving(false);
    }
  };

  const handleVerifyPayment = async (p: PaymentRecord, nextStatus: 'verified' | 'rejected') => {
    if (!p.id) return;
    setSaving(true);
    try {
      await updateRecord(COLLECTIONS.payments, p.id, {
        verificationStatus: nextStatus,
        verifiedByUid: currentUser.uid,
      });
      if (p.parentUid) {
        await createRecord(COLLECTIONS.notifications, 'notif_mm', {
          recipientUid: p.parentUid,
          title:
            nextStatus === 'verified'
              ? `Mobile Money Verified (${p.receiptNumber})`
              : `Mobile Money Rejected (${p.receiptNumber})`,
          titleSomali:
            nextStatus === 'verified'
              ? `Lacagta Taleefanka Waa La Xaqiijiyay (${p.receiptNumber})`
              : `Lacagta Taleefanka Waa La Diiday (${p.receiptNumber})`,
          message:
            nextStatus === 'verified'
              ? `Your payment of $${p.amountPaid} for ${p.studentName} has been verified.`
              : `Your mobile money reference ${p.mobileMoneyRef || ''} could not be verified. Please contact the Accounts office.`,
          type: 'payment',
          read: false,
          studentId: p.studentId,
          senderUid: currentUser.uid,
        });
      }
      await logAuditAction(currentUser, `PAYMENT_${nextStatus.toUpperCase()}`, COLLECTIONS.payments, p.id, `${p.receiptNumber} marked ${nextStatus}`);
      await onRefresh();
    } finally {
      setSaving(false);
    }
  };

  const handleAddFeeStructure = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!fsTitle.trim()) return;
    setSaving(true);
    try {
      await createRecord(COLLECTIONS.fee_structures, 'fs', {
        title: fsTitle.trim(),
        level: fsLevel,
        registrationFee: Number(fsReg) || 0,
        monthlyTuitionFee: Number(fsTuition) || 0,
        examFee: Number(fsExam) || 0,
        otherFees: Number(fsOther) || 0,
      });
      setFsTitle('');
      await onRefresh();
    } finally {
      setSaving(false);
    }
  };

  const handleAddExpense = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!expTitle.trim() || expAmount <= 0) return;
    setSaving(true);
    try {
      const id = await createRecord(COLLECTIONS.expenses, 'exp', {
        title: expTitle.trim(),
        category: expCat,
        amount: Number(expAmount),
        date: expDate,
        vendor: expVendor.trim(),
        notes: expNotes.trim(),
        recordedByUid: currentUser.uid,
      });
      await logAuditAction(currentUser, 'RECORD_EXPENSE', COLLECTIONS.expenses, id, `Recorded expense ${expTitle} ($${expAmount})`);
      setExpTitle('');
      setExpAmount(0);
      setExpVendor('');
      setExpNotes('');
      await onRefresh();
    } finally {
      setSaving(false);
    }
  };

  const financialSummary = useMemo(() => {
    const verifiedIncome = payments
      .filter((p) => p.verificationStatus === 'verified')
      .reduce((sum, p) => sum + Number(p.amountPaid || 0), 0);
    const pendingMobile = payments
      .filter((p) => p.verificationStatus === 'pending_verification')
      .reduce((sum, p) => sum + Number(p.amountPaid || 0), 0);
    const totalOutstanding = payments
      .filter((p) => p.verificationStatus !== 'rejected')
      .reduce((sum, p) => sum + Number(p.balance || 0), 0);
    const totalExpenses = expenses.reduce((sum, ex) => sum + Number(ex.amount || 0), 0);
    const netSurplus = verifiedIncome - totalExpenses;
    return { verifiedIncome, pendingMobile, totalOutstanding, totalExpenses, netSurplus };
  }, [payments, expenses]);

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <h2 className="font-display text-xl font-bold text-[#092D56]">{t(lang, 'finance')}</h2>
          <p className="text-sm text-slate-500">
            {lang === 'so'
              ? 'Maareynta lacagaha dugsiga, xaqiijinta Mobile Money, rasiidhada, iyo kharashaadka.'
              : 'Fee structures, cash & verified mobile money collections, official receipts, and income statements.'}
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <div className="flex flex-wrap items-center gap-1 rounded-xl border border-slate-200 bg-slate-50 p-1">
            {(
              [
                ['payments', 'Payments & Receipts'],
                ['structures', 'Fee Structures'],
                ['expenses', 'Expenses'],
                ['statements', 'Income Statement'],
              ] as const
            ).map(([key, label]) => (
              <button
                key={key}
                type="button"
                onClick={() => setSubTab(key)}
                className={`rounded-lg px-3 py-1.5 text-xs font-semibold whitespace-nowrap ${
                  subTab === key ? 'bg-[#092D56] text-white' : 'text-slate-600'
                }`}
              >
                {label}
              </button>
            ))}
          </div>

          <button
            type="button"
            onClick={() =>
              exportToCsv(
                `ikhlaas_payments_${new Date().toISOString().slice(0, 10)}.csv`,
                ['Receipt', 'Student', 'Fee Type', 'Due', 'Discount', 'Paid', 'Balance', 'Method', 'Mobile Ref', 'Status', 'Month'],
                payments.map((p) => [
                  p.receiptNumber,
                  p.studentName,
                  p.feeType,
                  p.amountDue,
                  p.discount,
                  p.amountPaid,
                  p.balance,
                  p.paymentMethod,
                  p.mobileMoneyRef || '',
                  p.verificationStatus,
                  p.month || '',
                ])
              )
            }
            className="inline-flex min-h-[38px] items-center gap-2 rounded-lg border border-slate-200 bg-white px-3.5 py-2 text-xs font-semibold text-[#092D56] hover:bg-slate-50"
          >
            <Download className="h-4 w-4 text-[#F7941D]" />
            <span>{t(lang, 'exportCsv')}</span>
          </button>
        </div>
      </div>

      {/* Top Financial Summary Strip */}
      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-4">
        <div className="rounded-xl border border-slate-200 bg-white p-4">
          <p className="text-xs text-slate-500">Verified Revenue</p>
          <p className="mt-1 font-display text-2xl font-bold text-[#092D56] tabular-nums">
            ${financialSummary.verifiedIncome.toLocaleString()}
          </p>
        </div>
        <div className="rounded-xl border border-slate-200 bg-white p-4">
          <p className="text-xs text-slate-500">Pending Mobile Money</p>
          <p className="mt-1 font-display text-2xl font-bold text-[#F7941D] tabular-nums">
            ${financialSummary.pendingMobile.toLocaleString()}
          </p>
        </div>
        <div className="rounded-xl border border-slate-200 bg-white p-4">
          <p className="text-xs text-slate-500">Outstanding Balances</p>
          <p className="mt-1 font-display text-2xl font-bold text-[#092D56] tabular-nums">
            ${financialSummary.totalOutstanding.toLocaleString()}
          </p>
        </div>
        <div className="rounded-xl border border-slate-200 bg-white p-4">
          <p className="text-xs text-slate-500">Total Expenses · Net</p>
          <p className="mt-1 font-display text-2xl font-bold text-[#092D56] tabular-nums">
            ${financialSummary.totalExpenses.toLocaleString()} ·{' '}
            <span className={financialSummary.netSurplus >= 0 ? 'text-emerald-700' : 'text-red-600'}>
              ${financialSummary.netSurplus.toLocaleString()}
            </span>
          </p>
        </div>
      </div>

      {statusMessage && (
        <div className="flex items-center gap-2 rounded-xl border border-amber-200 bg-amber-50 px-4 py-3 text-sm text-amber-900">
          <ShieldAlert className="h-4 w-4 shrink-0 text-[#F7941D]" />
          <span>{statusMessage}</span>
        </div>
      )}

      {/* TAB 1: PAYMENTS & RECEIPTS */}
      {subTab === 'payments' && (
        <div className="grid grid-cols-1 gap-6 lg:grid-cols-12">
          {canRecord && (
            <form onSubmit={handleRecordPayment} className="rounded-xl border border-slate-200 bg-white p-5 space-y-3 lg:col-span-4">
              <h3 className="flex items-center gap-2 font-display text-sm font-bold text-[#092D56]">
                <CreditCard className="h-4 w-4 text-[#F7941D]" />
                <span>{t(lang, 'recordPayment')}</span>
              </h3>
              <select
                required
                value={stuId}
                onChange={(e) => {
                  setStuId(e.target.value);
                  applyFeeDefaults(e.target.value, feeType);
                }}
                className="w-full rounded-lg border border-slate-200 px-3 py-2 text-sm"
              >
                <option value="">Select Student...</option>
                {students.map((s) => (
                  <option key={s.id} value={s.id}>
                    {s.fullName} ({s.studentCode})
                  </option>
                ))}
              </select>

              <div className="grid grid-cols-2 gap-2">
                <select
                  value={feeType}
                  onChange={(e) => {
                    const nextType = e.target.value as PaymentRecord['feeType'];
                    setFeeType(nextType);
                    applyFeeDefaults(stuId, nextType);
                  }}
                  className="rounded-lg border border-slate-200 px-3 py-2 text-sm"
                >
                  <option value="tuition">Monthly Tuition</option>
                  <option value="registration">Registration</option>
                  <option value="exam">Examination</option>
                  <option value="other">Other Fee</option>
                </select>
                <input
                  type="month"
                  value={payMonth}
                  onChange={(e) => setPayMonth(e.target.value)}
                  className="rounded-lg border border-slate-200 px-2 py-2 text-sm"
                />
              </div>

              <div className="grid grid-cols-3 gap-2">
                <div>
                  <label className="text-[11px] text-slate-500">Fee Due ($)</label>
                  <input type="number" min={0} value={amountDue} onChange={(e) => setAmountDue(Number(e.target.value))} className="w-full rounded-lg border border-slate-200 px-2 py-1.5 font-mono text-sm" />
                </div>
                <div>
                  <label className="text-[11px] text-slate-500">Discount ($)</label>
                  <input type="number" min={0} value={discount} onChange={(e) => setDiscount(Number(e.target.value))} className="w-full rounded-lg border border-slate-200 px-2 py-1.5 font-mono text-sm" />
                </div>
                <div>
                  <label className="text-[11px] text-slate-500">Paid ($)</label>
                  <input type="number" min={0} value={amountPaid} onChange={(e) => setAmountPaid(Number(e.target.value))} className="w-full rounded-lg border border-slate-200 px-2 py-1.5 font-mono text-sm" />
                </div>
              </div>

              <div className="grid grid-cols-2 gap-2">
                <button
                  type="button"
                  onClick={() => setPayMethod('cash')}
                  className={`rounded-lg border py-2 text-xs font-semibold ${payMethod === 'cash' ? 'border-[#092D56] bg-[#092D56] text-white' : 'border-slate-200 text-slate-700'}`}
                >
                  {t(lang, 'cash')}
                </button>
                <button
                  type="button"
                  onClick={() => setPayMethod('mobile_money')}
                  className={`rounded-lg border py-2 text-xs font-semibold ${payMethod === 'mobile_money' ? 'border-[#F7941D] bg-[#F7941D] text-[#092D56]' : 'border-slate-200 text-slate-700'}`}
                >
                  {t(lang, 'mobileMoney')}
                </button>
              </div>

              {payMethod === 'mobile_money' && (
                <div className="space-y-2 rounded-lg border border-amber-200 bg-amber-50/50 p-3">
                  <select
                    value={mmProvider}
                    onChange={(e) => setMmProvider(e.target.value)}
                    className="w-full rounded-lg border border-slate-200 bg-white px-3 py-1.5 text-sm"
                  >
                    <option value="EVC Plus">EVC Plus</option>
                    <option value="Zaad">Zaad</option>
                    <option value="Sahal">Sahal</option>
                    <option value="Edahab">eDahab</option>
                    <option value="Premier Wallet">Premier Wallet</option>
                  </select>
                  <input
                    required
                    value={mmRef}
                    onChange={(e) => setMmRef(e.target.value)}
                    placeholder="Transaction Ref / SMS Code"
                    className="w-full rounded-lg border border-slate-200 bg-white px-3 py-1.5 font-mono text-sm"
                  />
                  <p className="text-[11px] text-amber-800">
                    Mobile money payments remain Pending Verification until confirmed by provider or verified by the Accountant.
                  </p>
                </div>
              )}

              <input
                value={payNotes}
                onChange={(e) => setPayNotes(e.target.value)}
                placeholder="Notes (optional)"
                className="w-full rounded-lg border border-slate-200 px-3 py-2 text-sm"
              />

              <button type="submit" disabled={saving} className="w-full rounded-lg bg-[#092D56] py-2.5 text-xs font-semibold text-white hover:bg-[#0F3E73]">
                {saving ? 'Recording...' : 'Issue Payment Record'}
              </button>
            </form>
          )}

          <div className={`overflow-hidden rounded-xl border border-slate-200 bg-white ${canRecord ? 'lg:col-span-8' : 'lg:col-span-12'}`}>
            <div className="overflow-x-auto">
              <table className="w-full text-left text-sm">
                <thead className="border-b border-slate-200 bg-slate-50 text-xs font-semibold text-slate-600">
                  <tr>
                    <th className="px-4 py-3">Receipt</th>
                    <th className="px-4 py-3">Student</th>
                    <th className="px-4 py-3">Method</th>
                    <th className="px-4 py-3 text-right">Paid / Bal</th>
                    <th className="px-4 py-3">Verification</th>
                    <th className="px-4 py-3 text-right">Actions</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {payments.map((p) => (
                    <tr key={p.id}>
                      <td className="px-4 py-3 font-mono text-xs font-semibold text-[#092D56]">{p.receiptNumber}</td>
                      <td className="px-4 py-3">
                        <p className="font-semibold text-[#092D56]">{p.studentName}</p>
                        <p className="text-xs text-slate-500 capitalize">{p.feeType} {p.month ? `· ${p.month}` : ''}</p>
                      </td>
                      <td className="px-4 py-3 text-xs">
                        <span className="font-medium capitalize">{p.paymentMethod.replace('_', ' ')}</span>
                        {p.mobileMoneyRef && <p className="font-mono text-slate-500">{p.mobileMoneyProvider}: {p.mobileMoneyRef}</p>}
                      </td>
                      <td className="px-4 py-3 text-right font-mono text-xs tabular-nums">
                        <p className="font-bold text-[#092D56]">${p.amountPaid}</p>
                        <p className="text-slate-500">Bal: ${p.balance}</p>
                      </td>
                      <td className="px-4 py-3 text-xs font-bold">
                        {p.verificationStatus === 'verified' ? (
                          <span className="inline-flex items-center gap-1 text-emerald-700">
                            <CheckCircle2 className="h-3.5 w-3.5" /> {t(lang, 'verified')}
                          </span>
                        ) : p.verificationStatus === 'rejected' ? (
                          <span className="inline-flex items-center gap-1 text-red-600">
                            <XCircle className="h-3.5 w-3.5" /> {t(lang, 'rejected')}
                          </span>
                        ) : (
                          <span className="text-[#F7941D]">{t(lang, 'pendingVerification')}</span>
                        )}
                      </td>
                      <td className="px-4 py-3 text-right">
                        <div className="inline-flex items-center gap-1">
                          {isAccountant && p.verificationStatus === 'pending_verification' && (
                            <>
                              <button
                                type="button"
                                onClick={() => handleVerifyPayment(p, 'verified')}
                                className="rounded bg-emerald-600 px-2 py-1 text-[11px] font-semibold text-white"
                              >
                                Verify
                              </button>
                              <button
                                type="button"
                                onClick={() => handleVerifyPayment(p, 'rejected')}
                                className="rounded bg-red-600 px-2 py-1 text-[11px] font-semibold text-white"
                              >
                                Reject
                              </button>
                            </>
                          )}
                          <button
                            type="button"
                            onClick={() => setReceiptPayment(p)}
                            className="rounded-lg border border-slate-200 px-2.5 py-1 text-xs font-semibold text-[#092D56] hover:bg-slate-50"
                          >
                            Receipt
                          </button>
                        </div>
                      </td>
                    </tr>
                  ))}
                  {payments.length === 0 && (
                    <tr>
                      <td colSpan={6} className="px-4 py-8 text-center text-slate-500">No payments recorded yet.</td>
                    </tr>
                  )}
                </tbody>
              </table>
            </div>
          </div>
        </div>
      )}

      {/* TAB 2: FEE STRUCTURES */}
      {subTab === 'structures' && (
        <div className="grid grid-cols-1 gap-6 lg:grid-cols-12">
          {isAccountant && (
            <form onSubmit={handleAddFeeStructure} className="rounded-xl border border-slate-200 bg-white p-5 space-y-3 lg:col-span-4">
              <h3 className="font-display text-sm font-bold text-[#092D56]">Add Fee Structure</h3>
              <input required value={fsTitle} onChange={(e) => setFsTitle(e.target.value)} placeholder="Title (e.g. Primary Standard Fee)" className="w-full rounded-lg border border-slate-200 px-3 py-2 text-sm" />
              <select value={fsLevel} onChange={(e) => setFsLevel(e.target.value as SchoolLevel | 'All')} className="w-full rounded-lg border border-slate-200 px-3 py-2 text-sm">
                <option value="KG">KG</option>
                <option value="Primary">Primary</option>
                <option value="Intermediate">Intermediate</option>
                <option value="All">All Levels</option>
              </select>
              <div className="grid grid-cols-2 gap-2">
                <div><label className="text-[11px] text-slate-500">Registration ($)</label><input type="number" value={fsReg} onChange={(e) => setFsReg(Number(e.target.value))} className="w-full rounded border border-slate-200 px-2 py-1.5 text-sm" /></div>
                <div><label className="text-[11px] text-slate-500">Monthly Tuition ($)</label><input type="number" value={fsTuition} onChange={(e) => setFsTuition(Number(e.target.value))} className="w-full rounded border border-slate-200 px-2 py-1.5 text-sm" /></div>
                <div><label className="text-[11px] text-slate-500">Exam Fee ($)</label><input type="number" value={fsExam} onChange={(e) => setFsExam(Number(e.target.value))} className="w-full rounded border border-slate-200 px-2 py-1.5 text-sm" /></div>
                <div><label className="text-[11px] text-slate-500">Other ($)</label><input type="number" value={fsOther} onChange={(e) => setFsOther(Number(e.target.value))} className="w-full rounded border border-slate-200 px-2 py-1.5 text-sm" /></div>
              </div>
              <button type="submit" disabled={saving} className="w-full rounded-lg bg-[#092D56] py-2 text-xs font-semibold text-white">Save Fee Structure</button>
            </form>
          )}
          <div className={`grid grid-cols-1 gap-4 sm:grid-cols-2 ${isAccountant ? 'lg:col-span-8' : 'lg:col-span-12'}`}>
            {feeStructures.map((fs) => (
              <div key={fs.id} className="rounded-xl border border-slate-200 bg-white p-5">
                <p className="text-xs font-bold text-[#F7941D]">{fs.level}</p>
                <h4 className="mt-1 font-display text-base font-bold text-[#092D56]">{fs.title}</h4>
                <div className="mt-3 grid grid-cols-2 gap-2 text-xs text-slate-600 tabular-nums">
                  <span>Registration: <strong>${fs.registrationFee}</strong></span>
                  <span>Tuition: <strong>${fs.monthlyTuitionFee}/mo</strong></span>
                  <span>Exam Fee: <strong>${fs.examFee}</strong></span>
                  <span>Other: <strong>${fs.otherFees}</strong></span>
                </div>
              </div>
            ))}
          </div>
        </div>
      )}

      {/* TAB 3: EXPENSES */}
      {subTab === 'expenses' && (
        <div className="grid grid-cols-1 gap-6 lg:grid-cols-12">
          {isAccountant && (
            <form onSubmit={handleAddExpense} className="rounded-xl border border-slate-200 bg-white p-5 space-y-3 lg:col-span-4">
              <h3 className="flex items-center gap-2 font-display text-sm font-bold text-[#092D56]">
                <Plus className="h-4 w-4 text-[#F7941D]" />
                <span>Record School Expense</span>
              </h3>
              <input required value={expTitle} onChange={(e) => setExpTitle(e.target.value)} placeholder="Expense Title" className="w-full rounded-lg border border-slate-200 px-3 py-2 text-sm" />
              <select value={expCat} onChange={(e) => setExpCat(e.target.value)} className="w-full rounded-lg border border-slate-200 px-3 py-2 text-sm">
                <option value="Salaries">Salaries & Allowances</option>
                <option value="Utilities">Electricity & Water</option>
                <option value="Supplies">Books & Stationery</option>
                <option value="Maintenance">Maintenance & Repairs</option>
                <option value="Other">Other Operating Costs</option>
              </select>
              <div className="grid grid-cols-2 gap-2">
                <input type="number" min={1} required value={expAmount} onChange={(e) => setExpAmount(Number(e.target.value))} placeholder="Amount ($)" className="rounded-lg border border-slate-200 px-3 py-2 text-sm" />
                <input type="date" required value={expDate} onChange={(e) => setExpDate(e.target.value)} className="rounded-lg border border-slate-200 px-2 py-2 text-sm" />
              </div>
              <input value={expVendor} onChange={(e) => setExpVendor(e.target.value)} placeholder="Vendor / Payee" className="w-full rounded-lg border border-slate-200 px-3 py-2 text-sm" />
              <input value={expNotes} onChange={(e) => setExpNotes(e.target.value)} placeholder="Notes" className="w-full rounded-lg border border-slate-200 px-3 py-2 text-sm" />
              <button type="submit" disabled={saving} className="w-full rounded-lg bg-[#092D56] py-2 text-xs font-semibold text-white">Save Expense</button>
            </form>
          )}
          <div className={`overflow-hidden rounded-xl border border-slate-200 bg-white ${isAccountant ? 'lg:col-span-8' : 'lg:col-span-12'}`}>
            <table className="w-full text-left text-sm">
              <thead className="border-b border-slate-200 bg-slate-50 text-xs font-semibold text-slate-600">
                <tr>
                  <th className="px-4 py-3">Date</th>
                  <th className="px-4 py-3">Expense</th>
                  <th className="px-4 py-3">Category</th>
                  <th className="px-4 py-3 text-right">Amount</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {expenses.map((ex) => (
                  <tr key={ex.id}>
                    <td className="px-4 py-3 font-mono text-xs text-slate-500">{ex.date}</td>
                    <td className="px-4 py-3 font-semibold text-[#092D56]">{ex.title}</td>
                    <td className="px-4 py-3 text-xs text-slate-600">{ex.category}</td>
                    <td className="px-4 py-3 text-right font-mono font-bold text-[#092D56] tabular-nums">${ex.amount}</td>
                  </tr>
                ))}
                {expenses.length === 0 && (
                  <tr>
                    <td colSpan={4} className="px-4 py-6 text-center text-slate-500">No expenses recorded yet.</td>
                  </tr>
                )}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {/* TAB 4: INCOME & EXPENDITURE STATEMENT */}
      {subTab === 'statements' && (
        <div className="rounded-xl border border-slate-200 bg-white p-6">
          <div className="flex items-center justify-between border-b border-slate-200 pb-4">
            <div className="flex items-center gap-3">
              <img src={SCHOOL_LOGO_PATH} alt={SCHOOL_NAME} className="h-12 w-12 rounded-full border border-slate-200 object-cover" />
              <div>
                <h3 className="font-display text-base font-bold text-[#092D56]">{SCHOOL_NAME}</h3>
                <p className="text-xs text-slate-500">Income & Expenditure Financial Statement</p>
              </div>
            </div>
            <button
              type="button"
              onClick={() => window.print()}
              className="no-print inline-flex items-center gap-2 rounded-lg bg-[#092D56] px-4 py-2 text-xs font-semibold text-white"
            >
              <Printer className="h-4 w-4 text-[#F7941D]" />
              <span>{t(lang, 'printReport')}</span>
            </button>
          </div>

          <div className="mt-6 grid grid-cols-1 gap-6 md:grid-cols-2">
            <div>
              <h4 className="font-display text-sm font-bold text-[#092D56]">Verified Income by Category</h4>
              <div className="mt-3 space-y-2 text-sm">
                {(['tuition', 'registration', 'exam', 'other'] as const).map((cat) => {
                  const total = payments
                    .filter((p) => p.verificationStatus === 'verified' && p.feeType === cat)
                    .reduce((s, p) => s + Number(p.amountPaid || 0), 0);
                  return (
                    <div key={cat} className="flex justify-between border-b border-slate-100 py-2">
                      <span className="capitalize text-slate-700">{cat} Fees</span>
                      <span className="font-mono font-semibold text-[#092D56] tabular-nums">${total.toLocaleString()}</span>
                    </div>
                  );
                })}
                <div className="flex justify-between pt-2 font-bold text-[#092D56]">
                  <span>Total Verified Income</span>
                  <span className="font-mono tabular-nums">${financialSummary.verifiedIncome.toLocaleString()}</span>
                </div>
              </div>
            </div>

            <div>
              <h4 className="font-display text-sm font-bold text-[#092D56]">Operating Expenditure</h4>
              <div className="mt-3 space-y-2 text-sm">
                {['Salaries', 'Utilities', 'Supplies', 'Maintenance', 'Other'].map((cat) => {
                  const total = expenses
                    .filter((e) => e.category === cat)
                    .reduce((s, e) => s + Number(e.amount || 0), 0);
                  return (
                    <div key={cat} className="flex justify-between border-b border-slate-100 py-2">
                      <span className="text-slate-700">{cat}</span>
                      <span className="font-mono font-semibold text-red-700 tabular-nums">${total.toLocaleString()}</span>
                    </div>
                  );
                })}
                <div className="flex justify-between pt-2 font-bold text-[#092D56]">
                  <span>Net Surplus / (Deficit)</span>
                  <span className={`font-mono tabular-nums ${financialSummary.netSurplus >= 0 ? 'text-emerald-700' : 'text-red-600'}`}>
                    ${financialSummary.netSurplus.toLocaleString()}
                  </span>
                </div>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* Printable Official Receipt Modal */}
      {receiptPayment && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4">
          <div className="w-full max-w-lg rounded-2xl border border-slate-200 bg-white p-6 shadow-xl">
            <div className="flex items-start justify-between border-b-2 border-[#092D56] pb-4">
              <div className="flex items-center gap-3">
                <img src={SCHOOL_LOGO_PATH} alt={SCHOOL_NAME} className="h-12 w-12 rounded-full border border-slate-200 object-cover" />
                <div>
                  <h3 className="font-display text-sm font-bold text-[#092D56]">{SCHOOL_NAME}</h3>
                  <p className="text-xs font-semibold text-[#F7941D]">{SCHOOL_SLOGAN}</p>
                  <p className="text-[11px] text-slate-500">OFFICIAL PAYMENT RECEIPT</p>
                </div>
              </div>
              <button
                type="button"
                onClick={() => setReceiptPayment(null)}
                className="no-print rounded-lg p-2 text-slate-500 hover:bg-slate-100"
              >
                <X className="h-5 w-5" />
              </button>
            </div>

            <div className="mt-4 space-y-2.5 text-sm">
              <div className="flex justify-between">
                <span className="text-slate-500">Receipt No:</span>
                <span className="font-mono font-bold text-[#092D56]">{receiptPayment.receiptNumber}</span>
              </div>
              <div className="flex justify-between">
                <span className="text-slate-500">Student:</span>
                <span className="font-bold text-[#092D56]">{receiptPayment.studentName}</span>
              </div>
              <div className="flex justify-between">
                <span className="text-slate-500">Fee Type / Month:</span>
                <span className="capitalize">{receiptPayment.feeType} {receiptPayment.month ? `(${receiptPayment.month})` : ''}</span>
              </div>
              <div className="flex justify-between">
                <span className="text-slate-500">Payment Method:</span>
                <span className="capitalize">
                  {receiptPayment.paymentMethod.replace('_', ' ')}
                  {receiptPayment.mobileMoneyRef ? ` · ${receiptPayment.mobileMoneyProvider} (${receiptPayment.mobileMoneyRef})` : ''}
                </span>
              </div>
              <div className="flex justify-between border-t border-slate-100 pt-2">
                <span className="text-slate-500">Amount Due (less ${receiptPayment.discount} discount):</span>
                <span className="font-mono tabular-nums">${Math.max(0, receiptPayment.amountDue - receiptPayment.discount)}</span>
              </div>
              <div className="flex justify-between text-base font-bold text-[#092D56]">
                <span>Amount Paid:</span>
                <span className="font-mono tabular-nums">${receiptPayment.amountPaid}</span>
              </div>
              <div className="flex justify-between">
                <span className="text-slate-500">Remaining Balance:</span>
                <span className="font-mono font-semibold text-[#F7941D] tabular-nums">${receiptPayment.balance}</span>
              </div>
              <div className="flex justify-between">
                <span className="text-slate-500">Verification Status:</span>
                <span className="font-bold uppercase text-[#092D56]">{receiptPayment.verificationStatus.replace('_', ' ')}</span>
              </div>
            </div>

            <div className="no-print mt-6 flex justify-end gap-3 border-t border-slate-100 pt-4">
              <button
                type="button"
                onClick={() => window.print()}
                className="inline-flex items-center gap-2 rounded-lg bg-[#092D56] px-4 py-2 text-xs font-semibold text-white"
              >
                <Printer className="h-4 w-4 text-[#F7941D]" />
                <span>{t(lang, 'downloadReceipt')}</span>
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
