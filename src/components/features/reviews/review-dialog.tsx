'use client';

import React, { useState, useTransition } from 'react';
import { useTranslations } from 'next-intl';
import { useToast } from '@/components/ui/toast';
import { submitReviewAction } from '@/app/[locale]/dashboard/actions';

interface ReviewDialogProps {
  orderId: string;
  supplierId?: string;
  factoryName: string;
  locale?: string;
  onReviewSubmit?: (data: ReviewData) => void;
}

export interface ReviewData {
  overall: number;
  quality: number;
  communication: number;
  delivery: number;
  comment: string;
}

const StarRating = ({
  rating,
  onChange,
}: {
  rating: number;
  onChange: (rating: number) => void;
}) => {
  return (
    <div className="flex gap-1" dir="ltr">
      {[1, 2, 3, 4, 5].map((star) => (
        <button
          key={star}
          type="button"
          onClick={() => onChange(star)}
          className={`text-2xl transition-colors ${
            rating >= star ? 'text-signal-yellow' : 'text-gray-300'
          }`}
        >
          ★
        </button>
      ))}
    </div>
  );
};

export function ReviewDialog({
  orderId,
  supplierId = '',
  factoryName,
  locale = 'ar',
  onReviewSubmit,
}: ReviewDialogProps) {
  const t = useTranslations('Reviews');
  const { toast } = useToast();
  const isAr = locale === 'ar';

  const [open, setOpen] = useState(false);
  const [isPending, startTransition] = useTransition();
  const [error, setError] = useState<string | null>(null);
  const [orderNumberInput, setOrderNumberInput] = useState(orderId);
  const [data, setData] = useState<ReviewData>({
    overall: 5,
    quality: 5,
    communication: 5,
    delivery: 5,
    comment: '',
  });

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);

    if (data.overall < 1) {
      setError(isAr ? 'يرجى اختيار التقييم العام' : 'Please select an overall rating');
      return;
    }

    startTransition(async () => {
      const res = await submitReviewAction({
        orderNumber: orderNumberInput.trim() || orderId,
        supplierId,
        rating: data.overall,
        qualityRating: data.quality,
        communicationRating: data.communication,
        deliveryRating: data.delivery,
        comment: data.comment,
        locale,
      });

      if (res.success) {
        onReviewSubmit?.(data);
        toast({
          variant: 'success',
          title: isAr ? 'تم نشر تقييمك الموثّق' : 'Verified Review Published',
        });
        setOpen(false);
        setData({ overall: 5, quality: 5, communication: 5, delivery: 5, comment: '' });
      } else {
        setError(res.error || (isAr ? 'تعذر حفظ التقييم' : 'Failed to submit review'));
      }
    });
  };

  if (!open) {
    return (
      <button
        type="button"
        onClick={() => setOpen(true)}
        className="bg-signal-yellow text-deep-tide px-4 py-2 rounded-lg font-medium hover:bg-signal-yellow/90 transition-colors"
      >
        {t('writeReview')}
      </button>
    );
  }

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4">
      <div className="bg-white rounded-xl shadow-lg w-full max-w-[500px] overflow-hidden">
        <div className="p-6 border-b border-gray-100">
          <h2 className="text-xl font-bold text-deep-tide mb-1">
            {t('writeReview')}: {factoryName}
          </h2>
          <p className="text-sm text-steel">
            {isAr
              ? 'مقتصر على الصفقات المكتملة عبر مرسى'
              : 'Restricted to completed Marsa orders'}
          </p>
        </div>
        <form onSubmit={handleSubmit} className="p-6 space-y-5">
          {error && (
            <div
              role="alert"
              className="p-3 rounded-lg bg-red-50 border border-red-200 text-xs text-[#B42318]"
            >
              {error}
            </div>
          )}

          <div className="space-y-1.5">
            <label htmlFor="review-order-number" className="text-xs font-medium text-deep-tide">
              {isAr ? 'رقم الأوردر المكتمل' : 'Completed Order Number'}
            </label>
            <input
              id="review-order-number"
              type="text"
              required
              dir="ltr"
              value={orderNumberInput}
              onChange={(e) => setOrderNumberInput(e.target.value)}
              placeholder="ORD-1001"
              className="w-full px-3 py-2 text-sm font-mono border border-gray-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-harbor-petrol"
            />
          </div>

          <div className="space-y-3">
            <div className="flex items-center justify-between">
              <label className="text-sm font-medium text-deep-tide">{t('overallRating')}</label>
              <StarRating
                rating={data.overall}
                onChange={(r) => setData({ ...data, overall: r })}
              />
            </div>
            <div className="flex items-center justify-between">
              <label className="text-sm font-medium text-deep-tide">{t('quality')}</label>
              <StarRating
                rating={data.quality}
                onChange={(r) => setData({ ...data, quality: r })}
              />
            </div>
            <div className="flex items-center justify-between">
              <label className="text-sm font-medium text-deep-tide">{t('communication')}</label>
              <StarRating
                rating={data.communication}
                onChange={(r) => setData({ ...data, communication: r })}
              />
            </div>
            <div className="flex items-center justify-between">
              <label className="text-sm font-medium text-deep-tide">{t('delivery')}</label>
              <StarRating
                rating={data.delivery}
                onChange={(r) => setData({ ...data, delivery: r })}
              />
            </div>
          </div>

          <div className="space-y-2">
            <label htmlFor="comment" className="text-sm font-medium text-deep-tide">
              {t('comment')}
            </label>
            <textarea
              id="comment"
              placeholder={
                isAr
                  ? 'شارك تجربتك مع جودة المنتج والالتزام بالمواعيد...'
                  : 'Share your experience with product quality and delivery...'
              }
              value={data.comment}
              onChange={(e) => setData({ ...data, comment: e.target.value })}
              rows={4}
              className="w-full p-3 border border-gray-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-harbor-petrol"
            />
          </div>

          <div className="flex gap-3 justify-end mt-4">
            <button
              type="button"
              onClick={() => setOpen(false)}
              disabled={isPending}
              className="px-4 py-2 text-steel hover:bg-gray-100 rounded-lg font-medium transition-colors"
            >
              {isAr ? 'إلغاء' : 'Cancel'}
            </button>
            <button
              type="submit"
              disabled={isPending}
              className="px-4 py-2 bg-harbor-petrol text-white rounded-lg font-medium hover:bg-harbor-petrol/90 transition-colors disabled:opacity-60"
            >
              {isPending
                ? isAr
                  ? 'جاري الحفظ...'
                  : 'Saving...'
                : isAr
                ? 'نشر التقييم'
                : 'Submit Review'}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}
