'use client';

import { useTransition } from 'react';
import { Button } from '@/components/ui/button';
import { useToast } from '@/components/ui/toast';
import { approveInspectionAction } from '@/app/[locale]/dashboard/actions';

interface ApproveInspectionButtonProps {
  orderNumber: string;
  locale: string;
  disabled?: boolean;
  label: string;
}

export function ApproveInspectionButton({
  orderNumber,
  locale,
  disabled = false,
  label,
}: ApproveInspectionButtonProps) {
  const { toast } = useToast();
  const [isPending, startTransition] = useTransition();
  const isAr = locale === 'ar';

  const handleApprove = () => {
    startTransition(async () => {
      const res = await approveInspectionAction(orderNumber, locale);
      if (res.success) {
        toast({
          variant: 'success',
          title: isAr
            ? 'تم اعتماد الفحص وتوجيه الإفراج عن الرصيد'
            : 'Inspection Approved & Balance Release Initiated',
        });
      } else {
        toast({
          variant: 'error',
          title: isAr ? 'تعذر تنفيذ الإجراء' : 'Action Failed',
          description: res.error,
        });
      }
    });
  };

  return (
    <Button
      type="button"
      variant="signal"
      className="w-full"
      disabled={disabled}
      loading={isPending}
      onClick={handleApprove}
    >
      {label}
    </Button>
  );
}
