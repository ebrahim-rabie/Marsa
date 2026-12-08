'use client';

import React, { useState, useTransition } from 'react';
import { Landmark, ShieldCheck } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { FileUploader, type UploadedFileItem } from '@/components/ui/file-uploader';
import { useToast } from '@/components/ui/toast';
import { submitTradeCreditAction } from '@/app/[locale]/dashboard/finance/actions';
import type { TradeCreditFacilityType } from '@/types/database';

interface ActiveOrderOption {
  id: string;
  orderNumber: string;
  totalValue: number;
  currency: string;
}

interface CreditApplicationFormProps {
  activeOrders: ActiveOrderOption[];
  defaultCommercialReg?: string;
  locale: string;
}

export function CreditApplicationForm({
  activeOrders,
  defaultCommercialReg = '',
  locale,
}: CreditApplicationFormProps) {
  const isAr = locale === 'ar';
  const { toast } = useToast();
  const [isPending, startTransition] = useTransition();

  const [facilityType, setFacilityType] = useState<TradeCreditFacilityType>('form4_working_capital');
  const [requestedAmount, setRequestedAmount] = useState('500000');
  const [currency, setCurrency] = useState<'EGP' | 'USD' | 'CNY'>('EGP');
  const [tenorDays, setTenorDays] = useState<number>(60);
  const [annualRevenueBand, setAnnualRevenueBand] = useState('5M-25M EGP');
  const [commercialRegRef, setCommercialRegRef] = useState(defaultCommercialReg);
  const [orderId, setOrderId] = useState('');
  const [uploadedFiles, setUploadedFiles] = useState<UploadedFileItem[]>([]);

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    startTransition(async () => {
      const res = await submitTradeCreditAction({
        facilityType,
        requestedAmount: Number(requestedAmount) || 0,
        currency,
        tenorDays,
        annualRevenueBand,
        commercialRegRef,
        orderId: orderId || undefined,
        supportingDocRefs: uploadedFiles.map((f) => f.storageRef || f.url),
        locale,
      });

      if (res.success) {
        toast({
          variant: 'success',
          title: isAr ? 'تم إرسال طلب التأهيل التمويلي بنجاح' : 'Pre-Qualification Submitted',
          description: isAr
            ? 'سيقوم فريق مرسى بمراجعة الملف وتحويله للشريك البنكي / التمويلي المرخص خلال 48 ساعة.'
            : 'Marsa Ops will review your package and route it to our licensed NBFI/bank partner within 48 hours.',
        });
        setUploadedFiles([]);
      } else {
        toast({
          variant: 'error',
          title: isAr ? 'تعذر إرسال الطلب' : 'Submission Failed',
          description: res.error,
        });
      }
    });
  };

  return (
    <form onSubmit={handleSubmit} className="space-y-4">
      <div className="rounded-lg bg-[#E3EEED] border border-[#D2DDDB] p-3 flex items-start gap-2.5 text-xs text-[#0A2F38]">
        <ShieldCheck className="w-4 h-4 text-[#0F4C5C] shrink-0 mt-0.5" />
        <p>
          {isAr
            ? 'تسهيلات التمويل التجاري وتغطية نموذج 4 تُقدَّم حصرياً عبر شركاء مرسى المرخصين من البنك المركزي المصري والهيئة العامة للرقابة المالية (FRA). مرسى لا تُقرض من ميزانيتها.'
            : 'Trade credit and CBE Form 4 facilities are provided exclusively by CBE/FRA-licensed Egyptian banking and NBFI partners. Marsa acts as an origination and verification layer only.'}
        </p>
      </div>

      <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
        <div>
          <label className="text-xs font-semibold text-[#0F4C5C] block mb-1">
            {isAr ? 'نوع التسهيل التمويلي *' : 'Financing Facility Type *'}
          </label>
          <select
            value={facilityType}
            onChange={(e) => setFacilityType(e.target.value as TradeCreditFacilityType)}
            className="w-full h-10 rounded-lg border border-[#D2DDDB] px-3 text-xs bg-white text-[#0F4C5C]"
          >
            <option value="form4_working_capital">
              {isAr ? 'تمويل رأس مال عامل / نموذج 4 البنكي' : 'Working Capital / CBE Form 4 Financing'}
            </option>
            <option value="lc_financing">
              {isAr ? 'تسهيل اعتماد مستندي (L/C) للاستيراد' : 'Import Letter of Credit (L/C) Facility'}
            </option>
            <option value="deferred_balance">
              {isAr ? 'تقسيط رصيد الشحنة بعد الفحص (70%)' : 'Post-Inspection Deferred Balance (70%)'}
            </option>
          </select>
        </div>

        <div>
          <label className="text-xs font-semibold text-[#0F4C5C] block mb-1">
            {isAr ? 'مدة السداد المطلوبة *' : 'Requested Repayment Tenor *'}
          </label>
          <select
            value={tenorDays}
            onChange={(e) => setTenorDays(Number(e.target.value))}
            className="w-full h-10 rounded-lg border border-[#D2DDDB] px-3 text-xs bg-white text-[#0F4C5C]"
          >
            <option value={30}>{isAr ? '30 يوماً' : '30 Days'}</option>
            <option value={60}>{isAr ? '60 يوماً' : '60 Days'}</option>
            <option value={90}>{isAr ? '90 يوماً' : '90 Days'}</option>
          </select>
        </div>
      </div>

      <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
        <Input
          label={isAr ? 'قيمة التمويل المطلوب *' : 'Requested Amount *'}
          type="number"
          min={10000}
          step="1000"
          required
          value={requestedAmount}
          onChange={(e) => setRequestedAmount(e.target.value)}
        />
        <div>
          <label className="text-xs font-semibold text-[#0F4C5C] block mb-1">
            {isAr ? 'العملة' : 'Currency'}
          </label>
          <select
            value={currency}
            onChange={(e) => setCurrency(e.target.value as 'EGP' | 'USD' | 'CNY')}
            className="w-full h-10 rounded-lg border border-[#D2DDDB] px-3 text-xs bg-white text-[#0F4C5C]"
          >
            <option value="EGP">EGP (ج.م)</option>
            <option value="USD">USD ($)</option>
            <option value="CNY">CNY (¥)</option>
          </select>
        </div>
        <div>
          <label className="text-xs font-semibold text-[#0F4C5C] block mb-1">
            {isAr ? 'شريحة المبيعات السنوية' : 'Annual Revenue Band'}
          </label>
          <select
            value={annualRevenueBand}
            onChange={(e) => setAnnualRevenueBand(e.target.value)}
            className="w-full h-10 rounded-lg border border-[#D2DDDB] px-3 text-xs bg-white text-[#0F4C5C]"
          >
            <option value="<5M EGP">{isAr ? 'أقل من 5 مليون ج.م' : 'Under 5M EGP'}</option>
            <option value="5M-25M EGP">{isAr ? '5 إلى 25 مليون ج.م' : '5M – 25M EGP'}</option>
            <option value="25M-100M EGP">{isAr ? '25 إلى 100 مليون ج.م' : '25M – 100M EGP'}</option>
            <option value=">100M EGP">{isAr ? 'أكثر من 100 مليون ج.م' : 'Over 100M EGP'}</option>
          </select>
        </div>
      </div>

      <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
        <Input
          label={isAr ? 'رقم السجل التجاري / البطاقة الضريبية *' : 'Commercial Reg / Tax Card Ref *'}
          required
          value={commercialRegRef}
          onChange={(e) => setCommercialRegRef(e.target.value)}
          placeholder={isAr ? 'مثال: سجل 184920 — ضريبية 412-559-801' : 'e.g. CR 184920 / Tax 412-559-801'}
        />

        <div>
          <label className="text-xs font-semibold text-[#0F4C5C] block mb-1">
            {isAr ? 'ربط بطلب نشط على مرسى (اختياري)' : 'Link to Active Marsa Order (Optional)'}
          </label>
          <select
            value={orderId}
            onChange={(e) => setOrderId(e.target.value)}
            className="w-full h-10 rounded-lg border border-[#D2DDDB] px-3 text-xs bg-white text-[#0F4C5C]"
          >
            <option value="">{isAr ? '— تسهيل عام غير مرتبط بطلب محدد —' : '— General Facility (No specific order) —'}</option>
            {activeOrders.map((o) => (
              <option key={o.id} value={o.id}>
                {o.orderNumber} ({o.currency} {o.totalValue.toLocaleString()})
              </option>
            ))}
          </select>
        </div>
      </div>

      <FileUploader
        label={
          isAr
            ? 'المستندات الداعمة (السجل التجاري، البطاقة الضريبية، كشف حساب 6 أشهر — اختياري)'
            : 'Supporting Documents (Commercial Reg, Tax Card, 6-mo Bank Statement — Optional)'
        }
        bucket="trade-documents"
        documentType="other"
        maxFiles={3}
        onFilesChange={setUploadedFiles}
        locale={locale}
      />

      <div className="pt-2">
        <Button type="submit" variant="signal" loading={isPending} className="w-full sm:w-auto font-bold">
          <Landmark className="w-4 h-4 me-2" />
          {isAr ? 'تقديم طلب التأهيل للتمويل التجاري' : 'Submit Trade Finance Pre-Qualification'}
        </Button>
      </div>
    </form>
  );
}
