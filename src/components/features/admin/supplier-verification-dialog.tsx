'use client';

import React, { useState, useTransition } from 'react';
import { Modal } from '@/components/ui/modal';
import { Button } from '@/components/ui/button';
import { useToast } from '@/components/ui/toast';
import { updateSupplierVerificationAction } from '@/app/[locale]/admin/actions';
import type { VerificationMethod } from '@/types/database';

interface SupplierVerificationDialogProps {
  supplierId: string;
  companyName: string;
  currentLevel: number;
  locale: string;
}

export function SupplierVerificationDialog({
  supplierId,
  companyName,
  currentLevel,
  locale,
}: SupplierVerificationDialogProps) {
  const isAr = locale === 'ar';
  const { toast } = useToast();
  const [isOpen, setIsOpen] = useState(false);
  const [isPending, startTransition] = useTransition();
  const [level, setLevel] = useState<number>(Math.min(3, currentLevel + 1));
  const [method, setMethod] = useState<VerificationMethod>(
    currentLevel === 0 ? 'documents' : currentLevel === 1 ? 'video_call' : 'on_site_audit'
  );
  const [notes, setNotes] = useState('');

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    startTransition(async () => {
      const res = await updateSupplierVerificationAction({
        supplierId,
        level,
        method,
        notes,
        locale,
      });

      if (res.success) {
        toast({
          variant: 'success',
          title: isAr ? 'تم تحديث مستوى التوثيق' : 'Verification Level Updated',
        });
        setIsOpen(false);
        setNotes('');
      } else {
        toast({
          variant: 'error',
          title: isAr ? 'تعذر تحديث التوثيق' : 'Update Failed',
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
        onClick={() => setIsOpen(true)}
        className="text-xs"
      >
        {isAr ? 'تدقيق / ترقية' : 'Audit / Upgrade'}
      </Button>

      <Modal
        isOpen={isOpen}
        onClose={() => setIsOpen(false)}
        title={isAr ? `تدقيق المصنع: ${companyName}` : `Audit Supplier: ${companyName}`}
        description={
          isAr
            ? 'يتم ترقية شارة التوثيق فقط بعد التحقق الفعلي من المستندات أو جولة الفيديو أو تقرير الفحص.'
            : 'Verification badges are granted strictly after independent document, video, or on-site audit.'
        }
      >
        <form onSubmit={handleSubmit} className="space-y-4 pt-2">
          <div>
            <label className="text-xs font-semibold text-[#0F4C5C] block mb-1">
              {isAr ? 'مستوى التوثيق الجديد' : 'New Verification Level'}
            </label>
            <select
              value={level}
              onChange={(e) => setLevel(Number(e.target.value))}
              className="w-full h-10 rounded-md border border-[#D2DDDB] px-3 text-xs bg-white text-[#0F4C5C]"
            >
              <option value={0}>0 — {isAr ? 'غير موثّق / سحب الشارة' : 'Unverified / Revoke'}</option>
              <option value={1}>1 — {isAr ? 'مسجّل (فحص المستندات)' : 'Level 1: Registered (Docs)'}</option>
              <option value={2}>2 — {isAr ? 'متحقق بالفيديو' : 'Level 2: Video-verified'}</option>
              <option value={3}>3 — {isAr ? 'مدقّق ميدانياً (SGS / TÜV)' : 'Level 3: Audited On-Site'}</option>
            </select>
          </div>

          <div>
            <label className="text-xs font-semibold text-[#0F4C5C] block mb-1">
              {isAr ? 'وسيلة التحقق' : 'Verification Method'}
            </label>
            <select
              value={method}
              onChange={(e) => setMethod(e.target.value as VerificationMethod)}
              className="w-full h-10 rounded-md border border-[#D2DDDB] px-3 text-xs bg-white text-[#0F4C5C]"
            >
              <option value="documents">{isAr ? 'فحص المستندات الرسمية' : 'Documents Audit'}</option>
              <option value="video_call">{isAr ? 'جولة فيديو حية بالمصنع' : 'Live Video Tour'}</option>
              <option value="on_site_audit">{isAr ? 'تدقيق ميداني مستقل' : 'Third-Party On-Site Audit'}</option>
            </select>
          </div>

          <div>
            <label className="text-xs font-semibold text-[#0F4C5C] block mb-1">
              {isAr ? 'ملاحظات المراجع' : 'Auditor Notes'}
            </label>
            <textarea
              rows={3}
              value={notes}
              onChange={(e) => setNotes(e.target.value)}
              placeholder={
                isAr ? 'رقم السجل التجاري أو ملخص الجولة الميدانية...' : 'License ref or audit summary...'
              }
              className="w-full rounded-md border border-[#D2DDDB] p-2 text-xs resize-none"
            />
          </div>

          <div className="flex justify-end gap-2 pt-3 border-t border-[#D2DDDB]">
            <Button type="button" variant="secondary" size="sm" onClick={() => setIsOpen(false)}>
              {isAr ? 'إلغاء' : 'Cancel'}
            </Button>
            <Button type="submit" variant="signal" size="sm" loading={isPending}>
              {isAr ? 'حفظ التوثيق' : 'Save Verification'}
            </Button>
          </div>
        </form>
      </Modal>
    </>
  );
}
