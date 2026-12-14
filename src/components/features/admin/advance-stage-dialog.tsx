'use client';

import React, { useState, useTransition } from 'react';
import { ArrowRightCircle } from 'lucide-react';
import { Modal } from '@/components/ui/modal';
import { Button } from '@/components/ui/button';
import { useToast } from '@/components/ui/toast';
import { DEAL_STAGES } from '@/lib/constants';
import { adminAdvanceStageAction } from '@/app/[locale]/admin/actions';

interface AdvanceStageDialogProps {
  orderId: string;
  orderNumber: string;
  currentStage: number;
  locale: string;
}

export function AdvanceStageDialog({
  orderId,
  orderNumber,
  currentStage,
  locale,
}: AdvanceStageDialogProps) {
  const isAr = locale === 'ar';
  const { toast } = useToast();
  const [isOpen, setIsOpen] = useState(false);
  const [isPending, startTransition] = useTransition();

  const [targetStage, setTargetStage] = useState<number>(Math.min(7, Math.max(1, currentStage + 1)));
  const [notes, setNotes] = useState('');

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    startTransition(async () => {
      const res = await adminAdvanceStageAction({
        orderId,
        orderNumber,
        targetStage,
        notes,
        locale,
      });

      if (res.success) {
        toast({
          variant: 'success',
          title: isAr ? 'تم تحديث مرحلة الأوردر وإشعار المشتري' : 'Order Stage Updated & Buyer Notified',
        });
        setIsOpen(false);
        setNotes('');
      } else {
        toast({
          variant: 'error',
          title: isAr ? 'تعذر تحديث المرحلة' : 'Stage Update Failed',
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
        <ArrowRightCircle className="w-3.5 h-3.5 me-1" />
        {isAr ? 'تحديث المرحلة' : 'Stage'}
      </Button>

      <Modal
        isOpen={isOpen}
        onClose={() => setIsOpen(false)}
        title={isAr ? `تحديث مرحلة الأوردر — ${orderNumber}` : `Update Order Stage — ${orderNumber}`}
        description={
          isAr
            ? 'تحكّم يدوي لعمليات مرسى في نقل الصفقة عبر المراحل الـ 7 الرسمية مع تسجيل سجل تدقيق وإشعار فوري للمشتري.'
            : 'Move this deal across the 7 canonical Marsa stages with an audited stage entry and automatic buyer notification.'
        }
      >
        <form onSubmit={handleSubmit} className="space-y-4 pt-2">
          <div>
            <label className="text-xs font-semibold text-[#0F4C5C] block mb-1">
              {isAr ? 'المرحلة الجديدة (1 - 7)' : 'Target Stage (1 - 7)'}
            </label>
            <select
              value={targetStage}
              onChange={(e) => setTargetStage(Number(e.target.value))}
              className="w-full h-10 rounded-md border border-[#D2DDDB] px-3 text-xs bg-white text-[#0F4C5C]"
            >
              {DEAL_STAGES.map((s) => (
                <option key={s.stage} value={s.stage}>
                  {s.stage}. {isAr ? s.labelAr : s.labelEn}
                  {s.stage === currentStage ? (isAr ? ' (الحالية)' : ' (Current)') : ''}
                </option>
              ))}
            </select>
          </div>

          {targetStage === 7 && (
            <div className="rounded-md bg-emerald-50 border border-emerald-200 p-2.5 text-xs text-emerald-900">
              {isAr
                ? 'اختيار المرحلة 7 يغلق الطلب كـ «مكتمل» ويفتح التقييم — يشترط تأكيد المقدم والإفراج عن الرصيد وعدم وجود نزاع مفتوح.'
                : 'Stage 7 marks the order Completed and unlocks reviews — requires confirmed deposit, released balance, and no open disputes.'}
            </div>
          )}

          <div>
            <label className="text-xs font-semibold text-[#0F4C5C] block mb-1">
              {Math.abs(targetStage - currentStage) > 1
                ? isAr
                  ? 'ملاحظات التدقيق (إلزامية عند تخطي المراحل) *'
                  : 'Audit Notes (required when skipping stages) *'
                : isAr
                ? 'ملاحظات التحديث (تظهر في إشعار المشتري وسجل المراحل)'
                : 'Audit Notes (logged & sent to buyer)'}
            </label>
            <textarea
              rows={3}
              required={Math.abs(targetStage - currentStage) > 1}
              value={notes}
              onChange={(e) => setNotes(e.target.value)}
              placeholder={
                isAr
                  ? 'تم شحن الحاوية من ميناء شينزين — رقم بوليصة الشحن COSU...'
                  : 'Container loaded at Shenzhen Port — B/L COSU...'
              }
              className="w-full rounded-md border border-[#D2DDDB] p-2 text-xs resize-none"
            />
          </div>

          <div className="flex justify-end gap-2 pt-3 border-t border-[#D2DDDB]">
            <Button type="button" variant="secondary" size="sm" onClick={() => setIsOpen(false)}>
              {isAr ? 'إلغاء' : 'Cancel'}
            </Button>
            <Button type="submit" variant="signal" size="sm" loading={isPending}>
              {isAr ? 'حفظ المرحلة وإشعار المشتري' : 'Save Stage & Notify'}
            </Button>
          </div>
        </form>
      </Modal>
    </>
  );
}
