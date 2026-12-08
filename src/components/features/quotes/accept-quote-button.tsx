'use client';

import { useTransition } from 'react';
import { useRouter } from 'next/navigation';
import { Button } from '@/components/ui/button';
import { useToast } from '@/components/ui/toast';
import { acceptQuoteAction } from '@/app/[locale]/dashboard/actions';

interface AcceptQuoteButtonProps {
  quoteId: string;
  locale: string;
  isDemo?: boolean;
}

export function AcceptQuoteButton({
  quoteId,
  locale,
  isDemo = false,
}: AcceptQuoteButtonProps) {
  const router = useRouter();
  const { toast } = useToast();
  const [isPending, startTransition] = useTransition();
  const isAr = locale === 'ar';

  const handleAccept = () => {
    if (isDemo) {
      router.push(`/${locale}/dashboard/orders/ORD-0042`);
      return;
    }

    startTransition(async () => {
      const res = await acceptQuoteAction(quoteId, locale);
      if (res.success && res.data?.orderNumber) {
        toast({
          variant: 'success',
          title: isAr ? 'تم اعتماد العرض بنجاح' : 'Quote Accepted',
          description: isAr
            ? `تم إنشاء الأوردر ${res.data.orderNumber}`
            : `Order ${res.data.orderNumber} created`,
        });
        router.push(`/${locale}/dashboard/orders/${res.data.orderNumber}`);
      } else {
        toast({
          variant: 'error',
          title: isAr ? 'تعذر اعتماد العرض' : 'Could not accept quote',
          description: res.error,
        });
      }
    });
  };

  return (
    <Button
      type="button"
      variant="signal"
      size="sm"
      loading={isPending}
      onClick={handleAccept}
      className="w-full text-xs font-bold shadow-sm"
    >
      {isAr ? 'اعتماد العرض والتعاقد' : 'Accept & Contract'}
    </Button>
  );
}
