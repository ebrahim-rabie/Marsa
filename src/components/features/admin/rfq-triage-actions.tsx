'use client';

import { useTransition } from 'react';
import { Button } from '@/components/ui/button';
import { useToast } from '@/components/ui/toast';
import { updateBuyRequestStatusAction } from '@/app/[locale]/admin/actions';
import type { BuyRequestStatus } from '@/types/database';

interface RfqTriageActionsProps {
  rfqId: string;
  currentStatus: BuyRequestStatus;
  locale: string;
}

export function RfqTriageActions({
  rfqId,
  currentStatus,
  locale,
}: RfqTriageActionsProps) {
  const isAr = locale === 'ar';
  const { toast } = useToast();
  const [isPending, startTransition] = useTransition();

  const handleTransition = (status: BuyRequestStatus) => {
    startTransition(async () => {
      const res = await updateBuyRequestStatusAction({ rfqId, status, locale });
      if (res.success) {
        toast({
          variant: 'success',
          title: isAr ? 'تم تحديث حالة الطلب' : 'RFQ Status Updated',
        });
      } else {
        toast({
          variant: 'error',
          title: isAr ? 'تعذر تحديث الحالة' : 'Update Failed',
          description: res.error,
        });
      }
    });
  };

  return (
    <div className="flex flex-wrap items-center justify-end gap-1.5">
      {currentStatus === 'pending' && (
        <Button
          size="sm"
          variant="signal"
          loading={isPending}
          onClick={() => handleTransition('sourcing')}
          className="text-xs"
        >
          {isAr ? 'نشر للمصانع' : 'Publish to Sourcing'}
        </Button>
      )}
      {currentStatus === 'sourcing' && (
        <Button
          size="sm"
          variant="primary"
          loading={isPending}
          onClick={() => handleTransition('quotes_ready')}
          className="text-xs"
        >
          {isAr ? 'تجهيز العروض للمشتري' : 'Mark Quotes Ready'}
        </Button>
      )}
      {currentStatus !== 'cancelled' && (
        <Button
          size="sm"
          variant="ghost"
          disabled={isPending}
          onClick={() => handleTransition('cancelled')}
          className="text-xs text-[#B42318]"
        >
          {isAr ? 'إلغاء' : 'Cancel'}
        </Button>
      )}
    </div>
  );
}
