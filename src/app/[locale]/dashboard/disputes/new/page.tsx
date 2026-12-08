'use client';

import { useState, useTransition } from 'react';
import { useTranslations } from 'next-intl';
import { useParams, useRouter, useSearchParams } from 'next/navigation';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Textarea } from '@/components/ui/textarea';
import { Select } from '@/components/ui/select';
import { FileUploader, type UploadedFileItem } from '@/components/ui/file-uploader';
import { useToast } from '@/components/ui/toast';
import { AlertCircle } from 'lucide-react';
import { createDisputeAction } from '@/app/[locale]/dashboard/actions';
import type { DisputeType } from '@/types/database';

export default function NewDisputePage() {
  const t = useTranslations('NewDispute');
  const router = useRouter();
  const params = useParams();
  const locale = (params?.locale as string) === 'en' ? 'en' : 'ar';
  const isAr = locale === 'ar';
  const searchParams = useSearchParams();
  const { toast } = useToast();
  const initialOrder = searchParams.get('order') || '';

  const [isPending, startTransition] = useTransition();
  const [orderId, setOrderId] = useState(initialOrder);
  const [reason, setReason] = useState<DisputeType | ''>('');
  const [details, setDetails] = useState('');
  const [evidenceFiles, setEvidenceFiles] = useState<UploadedFileItem[]>([]);
  const [error, setError] = useState<string | null>(null);

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);

    if (!reason) {
      setError(isAr ? 'يرجى اختيار سبب النزاع' : 'Please select a dispute reason');
      return;
    }

    startTransition(async () => {
      const res = await createDisputeAction({
        orderNumber: orderId,
        type: reason,
        description: details,
        evidenceUrls: evidenceFiles.map((f) => f.storageRef || f.url),
        locale,
      });

      if (res.success) {
        toast({
          variant: 'success',
          title: isAr
            ? 'تم تسجيل النزاع وتجميد المستحقات'
            : 'Dispute Filed & Escrow Frozen',
        });
        router.push(`/${locale}/dashboard/orders/${orderId}`);
      } else {
        setError(res.error || (isAr ? 'تعذر تسجيل النزاع' : 'Failed to file dispute'));
      }
    });
  };

  return (
    <div className="container max-w-3xl mx-auto p-4 space-y-6 min-h-screen bg-sea-mist">
      <div>
        <h1 className="text-3xl font-display font-bold text-harbor-petrol mb-2">
          {t('title')}
        </h1>
        <p className="text-steel">{t('subtitle')}</p>
      </div>

      <div className="bg-alert-red/10 border-s-4 border-alert-red p-4 rounded-e-md flex items-start gap-3">
        <AlertCircle className="text-alert-red shrink-0 mt-0.5" />
        <p className="text-sm font-medium text-alert-red">{t('protectedFundsAlert')}</p>
      </div>

      <Card className="bg-white shadow-sm border-gray-100">
        <CardHeader>
          <CardTitle className="text-harbor-petrol">{t('disputeDetails')}</CardTitle>
        </CardHeader>
        <CardContent>
          <form onSubmit={handleSubmit} className="space-y-6">
            {error && (
              <div
                role="alert"
                className="p-3 rounded-lg bg-red-50 border border-red-200 text-xs text-[#B42318]"
              >
                {error}
              </div>
            )}

            <div className="space-y-2">
              <label htmlFor="orderId" className="text-sm font-medium text-harbor-petrol">
                {t('orderNumber')}
              </label>
              <Input
                id="orderId"
                value={orderId}
                onChange={(e) => setOrderId(e.target.value)}
                placeholder="e.g. ORD-1001"
                dir="ltr"
                required
                className="border-gray-200 focus-visible:ring-harbor-petrol font-mono"
              />
            </div>

            <Select
              id="reason"
              label={t('reason')}
              value={reason}
              onChange={(e) => setReason(e.target.value as DisputeType | '')}
              options={[
                { value: '', label: t('selectReason') },
                { value: 'quality', label: t('reasonQuality') },
                { value: 'quantity', label: t('reasonShortage') },
                { value: 'delay', label: t('reasonDelay') },
                { value: 'wrong_item', label: t('reasonSpecs') },
                { value: 'other', label: t('reasonDamaged') },
              ]}
              required
            />

            <div className="space-y-2">
              <label htmlFor="details" className="text-sm font-medium text-harbor-petrol">
                {t('detailedExplanation')}
              </label>
              <Textarea
                id="details"
                value={details}
                onChange={(e) => setDetails(e.target.value)}
                placeholder={t('explanationPlaceholder')}
                rows={5}
                required
                className="border-gray-200 focus-visible:ring-harbor-petrol resize-none"
              />
            </div>

            <FileUploader
              label={t('evidence')}
              bucket="dispute-evidence"
              documentType="other"
              maxSizeMb={15}
              onFilesChange={setEvidenceFiles}
              locale={locale}
            />

            <div className="flex justify-end gap-3 pt-4 border-t border-gray-100">
              <Button type="button" variant="secondary" onClick={() => router.back()}>
                {t('cancel')}
              </Button>
              <Button
                type="submit"
                variant="destructive"
                loading={isPending}
                className="min-w-[150px]"
              >
                {isPending ? t('submitting') : t('submitDispute')}
              </Button>
            </div>
          </form>
        </CardContent>
      </Card>
    </div>
  );
}
