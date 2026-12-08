'use client';

import React, { useState, useTransition } from 'react';
import { CreditCard, Landmark, ShieldCheck, ExternalLink } from 'lucide-react';
import { Modal } from '@/components/ui/modal';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { FileUploader, type UploadedFileItem } from '@/components/ui/file-uploader';
import { useToast } from '@/components/ui/toast';
import { submitBankTransferProofAction } from '@/app/[locale]/dashboard/actions';
import { convertCurrency, type CurrencyCode } from '@/lib/currency';

interface DepositPaymentDialogProps {
  orderNumber: string;
  orderUuid?: string;
  depositAmount: number;
  currency: CurrencyCode;
  hasPendingBankProof?: boolean;
  locale: string;
}

export function DepositPaymentDialog({
  orderNumber,
  orderUuid,
  depositAmount,
  currency,
  hasPendingBankProof = false,
  locale,
}: DepositPaymentDialogProps) {
  const isAr = locale === 'ar';
  const { toast } = useToast();
  const [isOpen, setIsOpen] = useState(false);
  const [activeTab, setActiveTab] = useState<'paymob' | 'bank'>('paymob');

  // Paymob tab state
  const [firstName, setFirstName] = useState('');
  const [lastName, setLastName] = useState('');
  const [email, setEmail] = useState('');
  const [phone, setPhone] = useState('');
  const [isPaymobLoading, setIsPaymobLoading] = useState(false);

  // Bank transfer / Form 4 tab state
  const [bankRef, setBankRef] = useState('');
  const [bankAmount, setBankAmount] = useState(String(depositAmount));
  const [bankCurrency, setBankCurrency] = useState<CurrencyCode>(currency);
  const [bankNotes, setBankNotes] = useState('');
  const [proofFiles, setProofFiles] = useState<UploadedFileItem[]>([]);
  const [isBankPending, startBankTransition] = useTransition();

  const estimatedEgp = convertCurrency(depositAmount, currency, 'EGP');

  const handlePaymobCheckout = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!phone.trim()) {
      toast({
        variant: 'error',
        title: isAr ? 'رقم الهاتف مطلوب' : 'Phone number required',
        description: isAr
          ? 'يرجى إدخال رقم الهاتف المصري (فودافون كاش / البطاقة).'
          : 'Please enter your phone number for Paymob checkout.',
      });
      return;
    }

    setIsPaymobLoading(true);
    try {
      const res = await fetch('/api/payments/paymob/create-intention', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          orderNumber,
          locale: isAr ? 'ar' : 'en',
          customer: {
            firstName: firstName.trim() || 'Buyer',
            lastName: lastName.trim() || 'Marsa',
            email: email.trim() || undefined,
            phone: phone.trim(),
          },
        }),
      });

      const payload = (await res.json()) as {
        success?: boolean;
        mock?: boolean;
        checkoutUrl?: string;
        error?: string;
      };

      if (!res.ok || !payload.checkoutUrl) {
        toast({
          variant: 'error',
          title: isAr ? 'تعذر بدء عملية الدفع' : 'Could not start checkout',
          description:
            payload.error ||
            (isAr
              ? 'يرجى المحاولة مرة أخرى أو استخدام التحويل البنكي / نموذج 4.'
              : 'Please retry or use Bank Transfer / Form 4.'),
        });
        return;
      }

      toast({
        variant: 'info',
        title: isAr ? 'جاري التحويل لبوابة Paymob...' : 'Redirecting to Paymob Checkout...',
      });
      window.location.href = payload.checkoutUrl;
    } catch {
      toast({
        variant: 'error',
        title: isAr ? 'خطأ في الاتصال' : 'Network Error',
        description: isAr
          ? 'تعذر الاتصال ببوابة الدفع حالياً.'
          : 'Unable to reach the payment gateway.',
      });
    } finally {
      setIsPaymobLoading(false);
    }
  };

  const handleBankProofSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    startBankTransition(async () => {
      const res = await submitBankTransferProofAction({
        orderNumber,
        reference: bankRef,
        amount: Number(bankAmount) || depositAmount,
        currency: bankCurrency,
        proofStorageRef: proofFiles[0]?.storageRef || proofFiles[0]?.url,
        notes: bankNotes,
        locale,
      });

      if (res.success) {
        toast({
          variant: 'success',
          title: isAr ? 'تم رفع إيصال التحويل للمراجعة' : 'Bank Proof Submitted',
          description: isAr
            ? 'سيقوم فريق عمليات مرسى بمطابقة الإيصال وتأكيد الضمان المشروط خلال ساعات العمل.'
            : 'Marsa Operations will verify your transfer receipt and unlock production.',
        });
        setIsOpen(false);
        setBankRef('');
        setBankNotes('');
        setProofFiles([]);
      } else {
        toast({
          variant: 'error',
          title: isAr ? 'تعذر تسجيل الإيصال' : 'Submission Failed',
          description: res.error,
        });
      }
    });
  };

  return (
    <>
      <Button
        variant="signal"
        className="w-full font-bold"
        onClick={() => setIsOpen(true)}
      >
        <ShieldCheck className="w-4 h-4 me-2" />
        {hasPendingBankProof
          ? isAr
            ? 'متابعة / رفع إيصال تحويل آخر'
            : 'Deposit Pending — Upload Another Proof'
          : isAr
          ? 'سداد مقدم الضمان المشروط (30%)'
          : 'Pay 30% Escrow Deposit'}
      </Button>

      <Modal
        isOpen={isOpen}
        onClose={() => setIsOpen(false)}
        title={
          isAr
            ? `سداد مقدم الضمان المشروط — ${orderNumber}`
            : `Pay Escrow Deposit — ${orderNumber}`
        }
        description={
          isAr
            ? `قيمة المقدم المطلوب: ${currency} ${depositAmount.toLocaleString()} (≈ ${estimatedEgp.toLocaleString()} ج.م). تُحفظ الأموال في حساب الضمان ولا تُصرف إلا بعد الفحص.`
            : `Required deposit: ${currency} ${depositAmount.toLocaleString()} (≈ EGP ${estimatedEgp.toLocaleString()}). Funds remain protected until pre-shipment inspection.`
        }
      >
        <div className="space-y-4 pt-2">
          {/* Payment Method Switcher */}
          <div className="grid grid-cols-2 gap-2 p-1 bg-sea-mist rounded-lg border border-[#D2DDDB]">
            <button
              type="button"
              onClick={() => setActiveTab('paymob')}
              className={`flex items-center justify-center gap-2 py-2 px-3 rounded-md text-xs font-bold transition-colors ${
                activeTab === 'paymob'
                  ? 'bg-[#0F4C5C] text-white shadow-sm'
                  : 'text-[#0F4C5C] hover:bg-white/70'
              }`}
            >
              <CreditCard className="w-4 h-4" />
              {isAr ? 'Paymob (كارت / محفظة)' : 'Paymob (EGP Card / Wallet)'}
            </button>
            <button
              type="button"
              onClick={() => setActiveTab('bank')}
              className={`flex items-center justify-center gap-2 py-2 px-3 rounded-md text-xs font-bold transition-colors ${
                activeTab === 'bank'
                  ? 'bg-[#0F4C5C] text-white shadow-sm'
                  : 'text-[#0F4C5C] hover:bg-white/70'
              }`}
            >
              <Landmark className="w-4 h-4" />
              {isAr ? 'تحويل بنكي / نموذج 4' : 'Bank Transfer / Form 4'}
            </button>
          </div>

          {activeTab === 'paymob' ? (
            <form onSubmit={handlePaymobCheckout} className="space-y-3">
              <div className="rounded-lg bg-sea-mist/70 border border-[#D2DDDB] p-3 text-xs text-[#0A2F38] flex justify-between items-center">
                <span>
                  {isAr ? 'المبلغ المحتسب تلقائياً بالجنيه المصري:' : 'Server-calculated EGP amount:'}
                </span>
                <span className="font-mono font-bold text-sm text-[#0F4C5C]">
                  EGP {estimatedEgp.toLocaleString()}
                </span>
              </div>

              <div className="grid grid-cols-2 gap-3">
                <Input
                  label={isAr ? 'الاسم الأول' : 'First Name'}
                  value={firstName}
                  onChange={(e) => setFirstName(e.target.value)}
                  placeholder={isAr ? 'أحمد' : 'Ahmed'}
                />
                <Input
                  label={isAr ? 'اسم العائلة' : 'Last Name'}
                  value={lastName}
                  onChange={(e) => setLastName(e.target.value)}
                  placeholder={isAr ? 'محمود' : 'Mahmoud'}
                />
              </div>

              <div className="grid grid-cols-2 gap-3">
                <Input
                  label={isAr ? 'رقم الهاتف المصري *' : 'Egyptian Phone *'}
                  type="tel"
                  required
                  dir="ltr"
                  value={phone}
                  onChange={(e) => setPhone(e.target.value)}
                  placeholder="+2010xxxxxxxx"
                />
                <Input
                  label={isAr ? 'البريد الإلكتروني' : 'Email'}
                  type="email"
                  dir="ltr"
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  placeholder="buyer@company.eg"
                />
              </div>

              <div className="flex justify-end gap-2 pt-3 border-t border-[#D2DDDB]">
                <Button type="button" variant="secondary" size="sm" onClick={() => setIsOpen(false)}>
                  {isAr ? 'إلغاء' : 'Cancel'}
                </Button>
                <Button type="submit" variant="signal" size="sm" loading={isPaymobLoading}>
                  <ExternalLink className="w-3.5 h-3.5 me-1.5" />
                  {isAr ? 'متابعة إلى Paymob' : 'Proceed to Paymob'}
                </Button>
              </div>
            </form>
          ) : (
            <form onSubmit={handleBankProofSubmit} className="space-y-3">
              <div className="rounded-lg bg-amber-50 border border-amber-200 p-3 text-xs text-amber-950 space-y-1">
                <p className="font-bold">
                  {isAr
                    ? 'الاستيراد التجاري (تحويل SWIFT / اعتماد مستندي / نموذج 4 البنكي)'
                    : 'Commercial Import Settlement (SWIFT / L/C / CBE Form 4)'}
                </p>
                <p className="text-amber-900/90">
                  {isAr
                    ? 'ارفع صورة إيصال التحويل البنكي أو موافقة نموذج 4 وأدخل الرقم المرجعي للتحويل ليقوم فريق مرسى بتوثيق الدفعة فوراً.'
                    : 'Upload your bank transfer slip or CBE Form 4 receipt with the bank reference number for Marsa Operations verification.'}
                </p>
              </div>

              <Input
                label={isAr ? 'الرقم المرجعي للتحويل / SWIFT / نموذج 4 *' : 'Transfer / SWIFT / Form 4 Reference *'}
                required
                dir="ltr"
                value={bankRef}
                onChange={(e) => setBankRef(e.target.value)}
                placeholder="e.g. CIB-2026-88421 or FORM4-99102"
              />

              <div className="grid grid-cols-2 gap-3">
                <Input
                  label={isAr ? 'المبلغ المحوّل *' : 'Transferred Amount *'}
                  type="number"
                  min={1}
                  step="0.01"
                  required
                  value={bankAmount}
                  onChange={(e) => setBankAmount(e.target.value)}
                />
                <div>
                  <label className="text-xs font-semibold text-[#0F4C5C] block mb-1">
                    {isAr ? 'العملة' : 'Currency'}
                  </label>
                  <select
                    value={bankCurrency}
                    onChange={(e) => setBankCurrency(e.target.value as CurrencyCode)}
                    className="w-full h-10 rounded-md border border-[#D2DDDB] px-3 text-xs bg-white text-[#0F4C5C]"
                  >
                    <option value="USD">USD ($)</option>
                    <option value="EGP">EGP (ج.م)</option>
                    <option value="CNY">CNY (¥)</option>
                  </select>
                </div>
              </div>

              <FileUploader
                label={isAr ? 'إيصال التحويل البنكي أو نموذج 4 (PDF / JPG / PNG)' : 'Bank Receipt / Form 4 Copy (PDF / JPG / PNG)'}
                bucket="trade-documents"
                documentType="invoice"
                orderId={orderUuid}
                maxFiles={2}
                onFilesChange={setProofFiles}
                locale={locale}
              />

              <div>
                <label className="text-xs font-semibold text-[#0F4C5C] block mb-1">
                  {isAr ? 'ملاحظات إضافية (اسم البنك / الفرع)' : 'Notes (Bank Name / Branch)'}
                </label>
                <textarea
                  rows={2}
                  value={bankNotes}
                  onChange={(e) => setBankNotes(e.target.value)}
                  placeholder={isAr ? 'البنك التجاري الدولي CIB — فرع المعادي' : 'CIB Maadi Branch — SWIFT sent'}
                  className="w-full rounded-md border border-[#D2DDDB] p-2 text-xs resize-none"
                />
              </div>

              <div className="flex justify-end gap-2 pt-3 border-t border-[#D2DDDB]">
                <Button type="button" variant="secondary" size="sm" onClick={() => setIsOpen(false)}>
                  {isAr ? 'إلغاء' : 'Cancel'}
                </Button>
                <Button type="submit" variant="signal" size="sm" loading={isBankPending}>
                  {isAr ? 'إرسال الإيصال للتوثيق' : 'Submit Proof for Verification'}
                </Button>
              </div>
            </form>
          )}
        </div>
      </Modal>
    </>
  );
}
