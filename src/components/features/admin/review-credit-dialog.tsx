'use client';

import React, { useState, useTransition } from 'react';
import { Landmark } from 'lucide-react';
import { Modal } from '@/components/ui/modal';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { useToast } from '@/components/ui/toast';
import { reviewTradeCreditAction } from '@/app/[locale]/admin/actions';
import type { TradeCreditStatus } from '@/types/database';

interface ReviewCreditDialogProps {
  applicationId: string;
  applicantName: string;
  amountLabel: string;
  currentStatus: TradeCreditStatus;
  initialPartner?: string | null;
  locale: string;
}

export function ReviewCreditDialog({
  applicationId,
  applicantName,
  amountLabel,
  currentStatus,
  initialPartner,
  locale,
}: ReviewCreditDialogProps) {
  const isAr = locale === 'ar';
  const { toast } = useToast();
  const [isOpen, setIsOpen] = useState(false);
  const [isPending, startTransition] = useTransition();

  const [status, setStatus] = useState<TradeCreditStatus>(
    currentStatus === 'submitted' ? 'under_review' : currentStatus
  );
  const [partnerName, setPartnerName] = useState(initialPartner || '');
  const [reviewerNotes, setReviewerNotes] = useState('');

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    startTransition(async () => {
      const res = await reviewTradeCreditAction({
        applicationId,
        status,
        partnerName,
        reviewerNotes,
        locale,
      });

      if (res.success) {
        toast({
          variant: 'success',
          title: isAr ? 'تم تحديث حالة طلب التمويل وإشعار العميل' : 'Trade Finance Status Updated',
        });
        setIsOpen(false);
        setReviewerNotes('');
      } else {
        toast({
          variant: 'error',
          title: isAr ? 'تعذر حفظ التحديث' : 'Update Failed',
          description: res.error,
        });
      }
    });
  };

  return (
    <>
      <Button
        size="sm"
        variant="secondary"
        type="button"
        onClick={() => setIsOpen(true)}
        className="text-xs"
      >
        <Landmark className="w-3.5 h-3.5 me-1" />
        {isAr ? 'مراجعة وتحويل' : 'Review'}
      </Button>

      <Modal
        isOpen={isOpen}
        onClose={() => setIsOpen(false)}
        title={isAr ? `مراجعة طلب التمويل — ${applicantName}` : `Review Trade Credit — ${applicantName}`}
        description={`${amountLabel} — ${
          isAr
            ? 'اختر الحالة المحدّثة واسم الشريك البنكي أو التمويلي المرخص.'
            : 'Update pre-qualification decision and assign a licensed Egyptian bank or NBFI partner.'
        }`}
      >
        <form onSubmit={handleSubmit} className="space-y-4 pt-2">
          <div>
            <label className="text-xs font-semibold text-[#0F4C5C] block mb-1">
              {isAr ? 'الحالة الجديدة' : 'Decision Status'}
            </label>
            <select
              value={status}
              onChange={(e) => setStatus(e.target.value as TradeCreditStatus)}
              className="w-full h-10 rounded-md border border-[#D2DDDB] px-3 text-xs bg-white text-[#0F4C5C]"
            >
              <option value="under_review">{isAr ? 'قيد المراجعة المالية' : 'Under Review'}</option>
              <option value="pre_approved">{isAr ? 'مؤهل مبدئياً (Pre-Approved)' : 'Pre-Approved'}</option>
              <option value="partner_referred">{isAr ? 'تم التحويل للشريك التمويلي' : 'Referred to Licensed Partner'}</option>
              <option value="declined">{isAr ? 'مرفوض حالياً' : 'Declined'}</option>
            </select>
          </div>

          <Input
            label={isAr ? 'الشريك البنكي / شركة التخصيم المرخصة' : 'Licensed Bank / NBFI Partner'}
            value={partnerName}
            onChange={(e) => setPartnerName(e.target.value)}
            placeholder={isAr ? 'مثال: CIB Trade Finance / Contact Factoring' : 'e.g. CIB Trade Finance / Contact Factoring'}
          />

          <div>
            <label className="text-xs font-semibold text-[#0F4C5C] block mb-1">
              {isAr ? 'ملاحظات للمشتري' : 'Notes to Buyer'}
            </label>
            <textarea
              rows={3}
              value={reviewerNotes}
              onChange={(e) => setReviewerNotes(e.target.value)}
              placeholder={
                isAr
                  ? 'تم التحقق من السجل التجاري وجارٍ جدولة مكالمة الشريك التمويلي...'
                  : 'Commercial reg verified; introducing relationship manager...'
              }
              className="w-full rounded-md border border-[#D2DDDB] p-2 text-xs resize-none"
            />
          </div>

          <div className="flex justify-end gap-2 pt-3 border-t border-[#D2DDDB]">
            <Button type="button" variant="secondary" size="sm" onClick={() => setIsOpen(false)}>
              {isAr ? 'إلغاء' : 'Cancel'}
            </Button>
            <Button type="submit" variant="signal" size="sm" loading={isPending}>
              {isAr ? 'حفظ وإشعار العميل' : 'Save & Notify Buyer'}
            </Button>
          </div>
        </form>
      </Modal>
    </>
  );
}
