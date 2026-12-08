'use client';

import React, { useTransition } from 'react';
import { CheckCircle2, FileText } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { useToast } from '@/components/ui/toast';
import { confirmPaymentAction } from '@/app/[locale]/admin/actions';

interface ConfirmPaymentButtonProps {
  paymentId: string;
  orderNumber: string;
  proofStorageRef?: string | null;
  locale: string;
}

export function ConfirmPaymentButton({
  paymentId,
  orderNumber,
  proofStorageRef,
  locale,
}: ConfirmPaymentButtonProps) {
  const isAr = locale === 'ar';
  const { toast } = useToast();
  const [isPending, startTransition] = useTransition();

  const handleConfirm = () => {
    startTransition(async () => {
      const res = await confirmPaymentAction({
        paymentId,
        orderNumber,
        locale,
      });

      if (res.success) {
        toast({
          variant: 'success',
          title: isAr ? 'تم تأكيد التحويل البنكي' : 'Bank Deposit Confirmed',
          description: isAr
            ? `تم تحديث حالة الطلب ${orderNumber} وإشعار المشتري.`
            : `Order ${orderNumber} advanced to production and buyer notified.`,
        });
      } else {
        toast({
          variant: 'error',
          title: isAr ? 'تعذر تأكيد الدفعة' : 'Confirmation Failed',
          description: res.error,
        });
      }
    });
  };

  const handleOpenProof = async () => {
    if (!proofStorageRef) return;
    const slashIdx = proofStorageRef.indexOf('/');
    if (slashIdx <= 0) return;
    const bucket = proofStorageRef.slice(0, slashIdx);
    const objectPath = proofStorageRef.slice(slashIdx + 1);
    try {
      const res = await fetch(
        `/api/storage/signed-url?bucket=${encodeURIComponent(bucket)}&path=${encodeURIComponent(objectPath)}`
      );
      const data = (await res.json()) as { signedUrl?: string; error?: string };
      if (!res.ok || !data.signedUrl) {
        toast({
          variant: 'error',
          title: isAr ? 'تعذر فتح الإيصال' : 'Cannot open receipt',
          description: data.error,
        });
        return;
      }
      window.open(data.signedUrl, '_blank', 'noopener,noreferrer');
    } catch {
      toast({
        variant: 'error',
        title: isAr ? 'خطأ في فتح الملف' : 'Error opening file',
      });
    }
  };

  return (
    <div className="flex items-center gap-1.5 shrink-0">
      {proofStorageRef && (
        <Button
          size="sm"
          variant="secondary"
          type="button"
          onClick={() => void handleOpenProof()}
          className="text-xs"
        >
          <FileText className="w-3.5 h-3.5 me-1" />
          {isAr ? 'الإيصال' : 'Receipt'}
        </Button>
      )}
      <Button
        size="sm"
        variant="signal"
        type="button"
        loading={isPending}
        onClick={handleConfirm}
        className="text-xs"
      >
        <CheckCircle2 className="w-3.5 h-3.5 me-1" />
        {isAr ? 'تأكيد الاستلام' : 'Confirm Deposit'}
      </Button>
    </div>
  );
}
