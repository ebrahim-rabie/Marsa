import { setRequestLocale, getTranslations } from 'next-intl/server';
import { notFound } from 'next/navigation';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { DealProgress } from '@/components/ui/deal-progress';
import { VerificationBadge } from '@/components/ui/verification-badge';
import { OrderInteractiveClient } from '@/components/features/orders/order-interactive-client';
import { ApproveInspectionButton } from '@/components/features/orders/approve-inspection-button';
import { DepositPaymentDialog } from '@/components/features/orders/deposit-payment-dialog';
import {
  CustomsTrackerCard,
  type CustomsStage,
} from '@/components/features/shipping/customs-tracker-card';
import Link from 'next/link';
import { getCurrentAuthContext, getOrderDetailByNumber } from '@/lib/database';
import { getDealStageMeta } from '@/lib/constants';
import { isDemoModeEnabledServer } from '@/lib/config';
import {
  convertCurrency,
  DEFAULT_FX_RATES,
  parseOrderFxRates,
  type CurrencyCode,
} from '@/lib/currency';
import { SignedFileLink } from '@/components/features/documents/signed-file-link';
import type { ChatMessage, LanguageCode } from '@/types/chat';

export default async function OrderDetailPage({
  params,
}: {
  params: Promise<{ locale: string; id: string }>;
}) {
  const { locale, id } = await params;
  setRequestLocale(locale);
  const isAr = locale === 'ar';
  const t = await getTranslations('OrderDetail');

  const [auth, detail] = await Promise.all([
    getCurrentAuthContext(),
    getOrderDetailByNumber(id),
  ]);

  if (!detail && !isDemoModeEnabledServer()) {
    notFound();
  }

  const canEditCustoms =
    auth?.profile?.role === 'admin' || auth?.profile?.role === 'agent';

  const order = detail?.order;
  const buyRequest = detail?.buyRequest;
  const supplier = detail?.supplier;
  const supplierCompany = detail?.supplierCompany;
  const inspection = detail?.latestInspection;
  const documents = detail?.documents || [];
  const disputes = detail?.disputes || [];

  const orderNumber = order?.order_number || id;
  const productName = buyRequest?.product_name || 'Industrial LED Lights';
  const supplierName =
    (isAr ? supplierCompany?.name_ar || supplierCompany?.name : supplierCompany?.name) ||
    'Shenzhen Lighting Co.';
  const supplierCountry = supplierCompany?.country === 'EG' ? 'EG' : 'CN';
  const flag = supplierCountry === 'EG' ? '🇪🇬' : '🇨🇳';
  const verificationLevel = Math.min(
    3,
    Math.max(0, supplier?.verification_level ?? 3)
  ) as 0 | 1 | 2 | 3;

  const currentStage = order?.current_stage ?? 5;
  const stageMeta = getDealStageMeta(currentStage);
  const totalValue = Number(order?.total_value ?? 45000);
  const currency: CurrencyCode =
    order?.currency === 'EGP' || order?.currency === 'CNY' ? order.currency : 'USD';
  const lockedFxRates = parseOrderFxRates(order?.fx_rates_snapshot) || DEFAULT_FX_RATES;
  const orderValueUsd = convertCurrency(totalValue, currency, 'USD', lockedFxRates);
  const depositAmount = Number(order?.deposit_amount ?? totalValue * 0.3);
  const balanceAmount = Number(order?.balance_amount ?? totalValue * 0.7);
  const depositPaid = order?.deposit_paid ?? true;
  const balanceReleased = order?.balance_released ?? false;
  const status = order?.status ?? 'active';
  const hasPassedInspection = Boolean(
    inspection && (inspection.result === 'passed' || inspection.result === 'conditional')
  );
  const canApproveInspection =
    status === 'active' &&
    depositPaid &&
    !balanceReleased &&
    currentStage === 5 &&
    hasPassedInspection;
  const hasPendingBankProof = (detail?.payments || []).some(
    (p) => p.type === 'deposit' && p.status === 'pending'
  );

  const defectRate =
    inspection && inspection.total_units && inspection.total_units > 0
      ? Number((((inspection.defective_units || 0) / inspection.total_units) * 100).toFixed(2))
      : 0;

  const initialMessages: ChatMessage[] = (detail?.messages || []).map((m) => ({
    id: m.id,
    orderId: orderNumber,
    senderId: m.sender_id,
    senderName:
      m.sender_role === 'supplier'
        ? supplierName
        : m.sender_role === 'admin'
        ? 'Marsa Operations'
        : isAr
        ? 'المشتري'
        : 'Buyer',
    senderRole: m.sender_role === 'agent' ? 'admin' : m.sender_role,
    originalText: m.original_text,
    translatedText: m.translated_text ?? undefined,
    sourceLanguage: m.source_language as LanguageCode,
    targetLanguage: m.target_language as LanguageCode,
    createdAt: new Date(m.created_at).toLocaleTimeString([], {
      hour: '2-digit',
      minute: '2-digit',
    }),
  }));

  return (
    <div className="container mx-auto p-4 space-y-6 bg-sea-mist min-h-screen font-body">
      {/* Header */}
      <div className="flex flex-col md:flex-row justify-between items-start md:items-center gap-4 bg-white p-6 rounded-lg shadow-sm border border-gray-100">
        <div>
          <div className="flex items-center gap-2 mb-1">
            <h1 className="text-2xl font-display font-bold text-harbor-petrol font-mono">
              {orderNumber}
            </h1>
            <Badge
              className={
                status === 'disputed'
                  ? 'bg-alert-red text-white'
                  : 'bg-verified-green text-white hover:bg-verified-green/90'
              }
            >
              {status === 'disputed'
                ? isAr
                  ? 'مجمّد (نزاع)'
                  : 'Disputed'
                : status === 'completed'
                ? isAr
                  ? 'مكتمل'
                  : 'Completed'
                : t('active')}
            </Badge>
          </div>
          <p className="text-lg text-harbor-petrol font-medium">
            <bdi>{productName}</bdi>
          </p>
          <div className="flex flex-wrap items-center gap-2 mt-2 text-steel">
            <span>
              {t('supplier')}: <bdi>{supplierName}</bdi>
            </span>
            <span className="text-xl" role="img" aria-label="Country flag">
              {flag}
            </span>
            <VerificationBadge level={verificationLevel} locale={locale as 'ar' | 'en'} />
          </div>
        </div>
        <div className="flex flex-col gap-2 min-w-[220px]">
          {!depositPaid && status === 'active' && (
            <DepositPaymentDialog
              orderNumber={orderNumber}
              orderUuid={order?.id}
              depositAmount={depositAmount}
              currency={currency}
              hasPendingBankProof={hasPendingBankProof}
              locale={locale}
            />
          )}
          <ApproveInspectionButton
            orderNumber={orderNumber}
            locale={locale}
            disabled={!canApproveInspection}
            label={
              balanceReleased
                ? isAr
                  ? 'تم الإفراج عن الرصيد ✅'
                  : 'Balance Released ✅'
                : t('approveRelease')
            }
          />
          <Link href={`/${locale}/dashboard/disputes/new?order=${orderNumber}`} className="w-full">
            <Button variant="destructive" className="w-full">
              {t('raiseDispute')}
            </Button>
          </Link>
        </div>
      </div>

      {/* Interactive Deal Suite: Chat, PO, Escrow PDF, and FX Rate Lock */}
      <OrderInteractiveClient
        orderNumber={orderNumber}
        orderUuid={order?.id}
        supplierName={supplierName}
        orderValueUsd={orderValueUsd}
        fxRates={lockedFxRates}
        initialMessages={initialMessages}
        locale={locale}
      />

      {/* Progress tracking */}
      <Card className="bg-white shadow-sm">
        <CardHeader>
          <CardTitle className="text-harbor-petrol">{t('dealProgress')}</CardTitle>
        </CardHeader>
        <CardContent>
          <DealProgress currentStage={currentStage} locale={locale as 'ar' | 'en'} />

          <div className="mt-6 p-4 bg-sea-mist border-s-4 border-signal-yellow rounded-e-md">
            <h3 className="font-bold text-harbor-petrol mb-1">
              {isAr
                ? `المرحلة ${stageMeta.stage}: ${stageMeta.labelAr}`
                : `Stage ${stageMeta.stage}: ${stageMeta.labelEn}`}
            </h3>
            <p className="text-steel text-sm">{t('currentStageDesc')}</p>
          </div>
        </CardContent>
      </Card>

      <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
        {/* Financial Breakdown */}
        <Card className="bg-white shadow-sm">
          <CardHeader>
            <CardTitle className="text-harbor-petrol">{t('financialBreakdown')}</CardTitle>
          </CardHeader>
          <CardContent className="space-y-4">
            <div className="flex justify-between items-center pb-2 border-b border-gray-100">
              <span className="text-steel">{t('totalValue')}</span>
              <span
                className="font-bold text-harbor-petrol text-lg font-mono"
                style={{ fontVariantNumeric: 'tabular-nums' }}
              >
                {currency} {totalValue.toLocaleString()}
              </span>
            </div>
            <div className="flex justify-between items-center pb-2 border-b border-gray-100">
              <span className="text-steel">{t('deposit')}</span>
              <div className="flex items-center gap-2">
                <span
                  className="font-medium text-harbor-petrol font-mono"
                  style={{ fontVariantNumeric: 'tabular-nums' }}
                >
                  {currency} {depositAmount.toLocaleString()}
                </span>
                <span className={depositPaid ? 'text-verified-green' : 'text-signal-yellow'}>
                  {depositPaid ? '✅' : '⏳'}
                </span>
              </div>
            </div>
            {!depositPaid && hasPendingBankProof && (
              <div className="rounded-md bg-amber-50 border border-amber-200 px-3 py-2 text-xs text-amber-900">
                {isAr
                  ? 'تم استلام إيصال التحويل البنكي وجاري التحقق منه بواسطة فريق مرسى.'
                  : 'Bank transfer receipt received — pending verification by Marsa Operations.'}
              </div>
            )}
            <div className="flex justify-between items-center pb-2 border-b border-gray-100">
              <div className="flex flex-col">
                <span className="text-steel">{t('balance')}</span>
                <span className="text-xs text-steel/70 max-w-[220px]">{t('balanceDesc')}</span>
              </div>
              <div className="flex items-center gap-2">
                <span
                  className="font-medium text-harbor-petrol font-mono"
                  style={{ fontVariantNumeric: 'tabular-nums' }}
                >
                  {currency} {balanceAmount.toLocaleString()}
                </span>
                <span className={balanceReleased ? 'text-verified-green' : 'text-signal-yellow'}>
                  {balanceReleased ? '✅' : '⏳'}
                </span>
              </div>
            </div>
            <div className="flex justify-between items-center pt-2">
              <span className="text-steel text-sm">{t('fees')}</span>
            </div>
          </CardContent>
        </Card>

        {/* Inspection Report Section */}
        <Card className="bg-white shadow-sm">
          <CardHeader>
            <CardTitle className="text-harbor-petrol">{t('inspectionReport')}</CardTitle>
          </CardHeader>
          <CardContent className="space-y-4">
            {inspection ? (
              <>
                <div className="flex justify-between items-start">
                  <div>
                    <p className="font-medium text-harbor-petrol">{inspection.inspector}</p>
                    <p className="text-sm text-steel">{inspection.inspection_date}</p>
                  </div>
                  <Badge
                    className={
                      inspection.result === 'failed'
                        ? 'bg-alert-red text-white'
                        : 'bg-verified-green text-white'
                    }
                  >
                    {inspection.result === 'passed'
                      ? t('passed')
                      : inspection.result.toUpperCase()}
                  </Badge>
                </div>

                {inspection.notes && (
                  <p className="text-xs text-steel leading-relaxed">{inspection.notes}</p>
                )}

                <div className="bg-sea-mist p-3 rounded-md">
                  <span className="text-sm text-steel">{t('defectRate')}: </span>
                  <span className="font-medium text-harbor-petrol font-mono">
                    {defectRate}% ({inspection.defective_units || 0} / {inspection.total_units || 0})
                  </span>
                </div>

                {(inspection.report_url || (inspection.photo_urls && inspection.photo_urls.length > 0)) && (
                  <div className="flex flex-wrap gap-2 pt-2">
                    {inspection.report_url && (
                      <SignedFileLink
                        storageRef={inspection.report_url}
                        label={isAr ? 'فتح تقرير الفحص (PDF)' : 'Open Inspection Report'}
                        locale={locale}
                      />
                    )}
                    {(inspection.photo_urls || []).map((photoRef, idx) => (
                      <SignedFileLink
                        key={photoRef}
                        storageRef={photoRef}
                        label={isAr ? `صورة فحص #${idx + 1}` : `QC Photo #${idx + 1}`}
                        locale={locale}
                      />
                    ))}
                  </div>
                )}
              </>
            ) : (
              <div className="py-6 text-center text-sm text-steel">
                {isAr
                  ? 'لم يتم رفع تقرير الفحص الميداني بعد. سيتم إشعارك فور انتهاء زيارة المفتش.'
                  : 'Pre-shipment inspection report has not been uploaded yet. You will be notified as soon as the inspector finishes.'}
              </div>
            )}
          </CardContent>
        </Card>

        {/* Order Documents & Dispute Evidence */}
        {(documents.length > 0 ||
          disputes.some((d) => d.evidence_urls && d.evidence_urls.length > 0)) && (
          <Card className="bg-white shadow-sm md:col-span-2">
            <CardHeader>
              <CardTitle className="text-harbor-petrol">
                {isAr ? 'مستندات الصفقة والمرفقات' : 'Order Documents & Evidence'}
              </CardTitle>
            </CardHeader>
            <CardContent className="space-y-3">
              {documents.length > 0 && (
                <div className="flex flex-wrap gap-2">
                  {documents.map((doc) => (
                    <SignedFileLink
                      key={doc.id}
                      storageRef={doc.file_url}
                      label={`${doc.name} (${doc.type})`}
                      locale={locale}
                    />
                  ))}
                </div>
              )}
              {disputes.map(
                (dsp) =>
                  dsp.evidence_urls &&
                  dsp.evidence_urls.length > 0 && (
                    <div key={dsp.id} className="pt-2 border-t border-gray-100">
                      <p className="text-xs font-semibold text-alert-red mb-2">
                        {isAr ? `مرفقات النزاع (${dsp.type}):` : `Dispute Evidence (${dsp.type}):`}
                      </p>
                      <div className="flex flex-wrap gap-2">
                        {dsp.evidence_urls.map((evRef, idx) => (
                          <SignedFileLink
                            key={evRef}
                            storageRef={evRef}
                            label={isAr ? `دليل #${idx + 1}` : `Evidence #${idx + 1}`}
                            locale={locale}
                          />
                        ))}
                      </div>
                    </div>
                  )
              )}
            </CardContent>
          </Card>
        )}

        {/* Advanced Logistics & Egyptian Customs Tracking (Nafeza ACID) */}
        <div className="md:col-span-2">
          <CustomsTrackerCard
            orderNumber={orderNumber}
            initialAcidNumber={order?.acid_number || ''}
            initialPort={order?.port_of_entry || 'sokhna'}
            initialBlNumber={order?.bl_number || ''}
            initialCarrier={order?.shipping_carrier || 'COSCO Shipping Lines'}
            initialStage={(order?.customs_status as CustomsStage) || 'acid_issued'}
            canEdit={canEditCustoms}
            locale={locale}
          />
        </div>
      </div>
    </div>
  );
}
