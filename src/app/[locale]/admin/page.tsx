import { setRequestLocale, getTranslations } from 'next-intl/server';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from '@/components/ui/table';
import Link from 'next/link';
import { ResolveDisputeDialog } from '@/components/features/disputes/resolve-dispute-dialog';
import { RfqTriageActions } from '@/components/features/admin/rfq-triage-actions';
import { SupplierVerificationDialog } from '@/components/features/admin/supplier-verification-dialog';
import { UploadInspectionDialog } from '@/components/features/admin/upload-inspection-dialog';
import { ConfirmPaymentButton } from '@/components/features/admin/confirm-payment-button';
import { AdminAddQuoteDialog } from '@/components/features/admin/admin-add-quote-dialog';
import { AdvanceStageDialog } from '@/components/features/admin/advance-stage-dialog';
import { ReviewCreditDialog } from '@/components/features/admin/review-credit-dialog';
import { VerificationBadge } from '@/components/ui/verification-badge';
import { getAdminDashboardData } from '@/lib/database';
import { DEAL_STAGES, getDealStageMeta } from '@/lib/constants';

export default async function AdminDashboard({
  params,
}: {
  params: Promise<{ locale: string }>;
}) {
  const { locale } = await params;
  setRequestLocale(locale);
  const isAr = locale === 'ar';
  const t = await getTranslations('AdminDashboard');

  const data = await getAdminDashboardData();
  const maxStageCount = Math.max(1, ...data.stageCounts);
  const supplierOptions = data.suppliersQueue.map(({ supplier, companyName, country }) => ({
    id: supplier.id,
    companyName,
    country,
  }));

  return (
    <div className="container mx-auto p-4 space-y-6 bg-sea-mist min-h-screen">
      <div className="flex flex-wrap justify-between items-center gap-3">
        <h1 className="text-3xl font-bold text-harbor-petrol">{t('title')}</h1>
        <Link href={`/${locale}/admin/analytics`}>
          <Button variant="primary" size="sm">
            {isAr ? 'تحليلات الصفقات والتصدير (CSV)' : 'Trade Analytics & CSV Export'}
          </Button>
        </Link>
      </div>

      {/* Live KPI Cards */}
      <div className="grid grid-cols-1 md:grid-cols-5 gap-4">
        <Card className="bg-white shadow-sm">
          <CardHeader className="pb-2">
            <CardTitle className="text-sm font-medium text-steel">
              {t('totalGmv')}
            </CardTitle>
          </CardHeader>
          <CardContent>
            <div
              className="text-2xl font-bold text-harbor-petrol font-mono"
              style={{ fontVariantNumeric: 'tabular-nums' }}
            >
              ${data.totalGmv.toLocaleString()}
            </div>
          </CardContent>
        </Card>

        <Card className="bg-white shadow-sm">
          <CardHeader className="pb-2">
            <CardTitle className="text-sm font-medium text-steel">
              {t('activeDeals')}
            </CardTitle>
          </CardHeader>
          <CardContent>
            <div
              className="text-2xl font-bold text-harbor-petrol font-mono"
              style={{ fontVariantNumeric: 'tabular-nums' }}
            >
              {data.activeDealsCount}
            </div>
          </CardContent>
        </Card>

        <Card className="bg-white shadow-sm">
          <CardHeader className="pb-2">
            <CardTitle className="text-sm font-medium text-steel">
              {t('sourcingPipeline')}
            </CardTitle>
          </CardHeader>
          <CardContent>
            <div
              className="text-2xl font-bold text-harbor-petrol font-mono"
              style={{ fontVariantNumeric: 'tabular-nums' }}
            >
              {data.sourcingPipelineCount}
            </div>
          </CardContent>
        </Card>

        <Card className="bg-white shadow-sm">
          <CardHeader className="pb-2">
            <CardTitle className="text-sm font-medium text-steel">
              {t('preShipmentInspections')}
            </CardTitle>
          </CardHeader>
          <CardContent>
            <div
              className="text-2xl font-bold text-harbor-petrol font-mono"
              style={{ fontVariantNumeric: 'tabular-nums' }}
            >
              {data.preShipmentInspectionsCount}
            </div>
          </CardContent>
        </Card>

        <Card className="bg-white shadow-sm">
          <CardHeader className="pb-2">
            <CardTitle className="text-sm font-medium text-steel">
              {t('totalCommission')}
            </CardTitle>
          </CardHeader>
          <CardContent>
            <div
              className="text-2xl font-bold text-harbor-petrol font-mono"
              style={{ fontVariantNumeric: 'tabular-nums' }}
            >
              ${data.totalCommission.toLocaleString()}
            </div>
          </CardContent>
        </Card>
      </div>

      {/* Canonical 7-Stage Pipeline */}
      <div className="space-y-4">
        <h2 className="text-xl font-bold text-harbor-petrol">{t('dealPipeline')}</h2>
        <Card className="bg-white shadow-sm p-4">
          <div className="grid grid-cols-2 sm:grid-cols-7 gap-3 text-center text-xs text-steel">
            {DEAL_STAGES.map((stage, idx) => {
              const count = data.stageCounts[idx] || 0;
              const opacity = count === 0 ? 0.15 : 0.35 + (count / maxStageCount) * 0.65;
              return (
                <div key={stage.stage} className="space-y-2">
                  <div className="font-medium text-[#0A2F38]">
                    {stage.stage}. {isAr ? stage.shortAr : stage.shortEn}
                  </div>
                  <div className="font-mono font-bold text-sm text-[#0F4C5C]">{count}</div>
                  <div
                    className="h-2 rounded bg-signal-yellow"
                    style={{ opacity }}
                  />
                </div>
              );
            })}
          </div>
        </Card>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
        {/* Active Orders Table */}
        <div className="lg:col-span-2 space-y-4">
          <h2 className="text-xl font-bold text-harbor-petrol">{t('activeOrders')}</h2>
          <Card className="bg-white shadow-sm">
            {data.orders.length === 0 ? (
              <div className="p-8 text-center text-sm text-steel">
                {isAr
                  ? 'لا توجد أوردرات مسجلة بعد في قاعدة البيانات.'
                  : 'No orders recorded in the database yet.'}
              </div>
            ) : (
              <Table>
                <TableHeader>
                  <TableRow>
                    <TableHead>{t('order')}</TableHead>
                    <TableHead>{t('product')}</TableHead>
                    <TableHead>{t('buyer')}</TableHead>
                    <TableHead>{t('supplier')}</TableHead>
                    <TableHead>{t('stage')}</TableHead>
                    <TableHead className="text-end">{t('value')}</TableHead>
                    <TableHead className="text-end">{t('action')}</TableHead>
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {data.orders.map(
                    ({ order, productName, buyerName, supplierName, supplierCountry }) => {
                      const stageMeta = getDealStageMeta(order.current_stage);
                      const orderNum = order.order_number || order.id.slice(0, 8);
                      return (
                        <TableRow key={order.id}>
                          <TableCell className="font-medium font-mono">{orderNum}</TableCell>
                          <TableCell>{productName}</TableCell>
                          <TableCell>{buyerName}</TableCell>
                          <TableCell>
                            {supplierName} {supplierCountry === 'EG' ? '🇪🇬' : '🇨🇳'}
                          </TableCell>
                          <TableCell>
                            <Badge
                              variant="outline"
                              className="bg-sea-mist text-harbor-petrol border-harbor-petrol"
                            >
                              {stageMeta.stage}. {isAr ? stageMeta.shortAr : stageMeta.shortEn}
                            </Badge>
                          </TableCell>
                          <TableCell
                            className="text-end font-mono"
                            style={{ fontVariantNumeric: 'tabular-nums' }}
                          >
                            {order.currency} {Number(order.total_value).toLocaleString()}
                          </TableCell>
                          <TableCell className="text-end">
                            <div className="flex items-center justify-end gap-1.5 flex-wrap">
                              <AdvanceStageDialog
                                orderId={order.id}
                                orderNumber={orderNum}
                                currentStage={order.current_stage}
                                locale={locale}
                              />
                              <UploadInspectionDialog
                                orderId={order.id}
                                orderNumber={orderNum}
                                locale={locale}
                              />
                              <Link href={`/${locale}/dashboard/orders/${orderNum}`}>
                                <Button size="sm" variant="primary">
                                  {t('view')}
                                </Button>
                              </Link>
                            </div>
                          </TableCell>
                        </TableRow>
                      );
                    }
                  )}
                </TableBody>
              </Table>
            )}
          </Card>
        </div>

        {/* Open Disputes Arbitration Queue */}
        <div className="space-y-4">
          <h2 className="text-xl font-bold text-alert-red">{t('recentDisputes')}</h2>
          <Card className="bg-white shadow-sm">
            {data.openDisputes.length === 0 ? (
              <div className="p-6 text-center text-sm text-steel">
                {isAr ? 'لا توجد نزاعات مفتوحة حالياً.' : 'No open disputes right now.'}
              </div>
            ) : (
              <div className="divide-y divide-gray-100">
                {data.openDisputes.map(({ dispute, orderNumber, frozenBalance }) => {
                  const isUrgent = dispute.status === 'escalated' || dispute.type === 'quality';
                  return (
                    <div key={dispute.id} className="p-4 space-y-2">
                      <div className="flex justify-between items-start gap-2">
                        <div>
                          <div className="font-medium text-harbor-petrol font-mono">
                            {orderNumber}
                          </div>
                          <div className="text-sm text-steel">
                            {dispute.description || dispute.type}
                          </div>
                        </div>
                        <Badge
                          className={
                            isUrgent
                              ? 'bg-alert-red text-white hover:bg-alert-red/90'
                              : 'bg-signal-yellow text-harbor-petrol hover:bg-signal-yellow/90'
                          }
                        >
                          {isUrgent ? t('urgent') : t('pending')}
                        </Badge>
                      </div>
                      <ResolveDisputeDialog
                        disputeId={dispute.id}
                        orderUuid={dispute.order_id}
                        orderId={orderNumber}
                        reason={dispute.description || dispute.type}
                        frozenBalance={frozenBalance}
                        isUrgent={isUrgent}
                        locale={locale}
                      />
                    </div>
                  );
                })}
              </div>
            )}
          </Card>
        </div>
      </div>

      {/* Pending Bank Transfers / Form 4 Deposit Verification Queue */}
      <div className="space-y-4">
        <div className="flex items-center justify-between">
          <h2 className="text-xl font-bold text-harbor-petrol">
            {isAr
              ? 'إيصالات التحويل البنكي / نموذج 4 بانتظار التأكيد'
              : 'Pending Bank Deposits / Form 4 Proofs'}
          </h2>
          {data.pendingPayments.length > 0 && (
            <Badge className="bg-signal-yellow text-harbor-petrol">
              {data.pendingPayments.length} {isAr ? 'بانتظار المطابقة' : 'Pending'}
            </Badge>
          )}
        </div>
        <Card className="bg-white shadow-sm">
          {data.pendingPayments.length === 0 ? (
            <div className="p-6 text-center text-sm text-steel">
              {isAr
                ? 'لا توجد إيصالات تحويل بنكي بانتظار المراجعة حالياً.'
                : 'No pending bank transfer proofs awaiting verification.'}
            </div>
          ) : (
            <div className="divide-y divide-gray-100">
              {data.pendingPayments.map(({ payment, orderNumber, buyerName, proofStorageRef }) => (
                <div
                  key={payment.id}
                  className="p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3"
                >
                  <div className="space-y-0.5">
                    <div className="flex items-center gap-2 flex-wrap">
                      <span className="font-mono text-xs font-bold text-[#0F4C5C]">
                        {orderNumber}
                      </span>
                      <Badge variant="outline" className="text-[11px] font-mono">
                        {payment.currency} {Number(payment.amount).toLocaleString()}
                      </Badge>
                      <span className="text-xs text-steel">
                        {isAr ? 'المرجع:' : 'Ref:'}{' '}
                        <span className="font-mono font-semibold text-[#0A2F38]">
                          {payment.reference || '—'}
                        </span>
                      </span>
                    </div>
                    <p className="text-xs text-steel">
                      {buyerName} • {payment.method || 'bank_transfer'}
                    </p>
                  </div>
                  <ConfirmPaymentButton
                    paymentId={payment.id}
                    orderNumber={orderNumber}
                    proofStorageRef={proofStorageRef}
                    locale={locale}
                  />
                </div>
              ))}
            </div>
          )}
        </Card>
      </div>

      {/* Incoming RFQs Triage & Supplier Verification Queue */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        <div className="space-y-4">
          <h2 className="text-xl font-bold text-harbor-petrol">
            {isAr ? 'فرز طلبات الشراء الواردة (RFQ Triage)' : 'Incoming Buy Requests (RFQ Triage)'}
          </h2>
          <Card className="bg-white shadow-sm">
            {data.incomingRfqs.length === 0 ? (
              <div className="p-6 text-center text-sm text-steel">
                {isAr ? 'لا توجد طلبات شراء بانتظار المراجعة.' : 'No incoming RFQs pending triage.'}
              </div>
            ) : (
              <div className="divide-y divide-gray-100">
                {data.incomingRfqs.map((rfq) => (
                  <div key={rfq.id} className="p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                    <div className="space-y-0.5">
                      <div className="flex items-center gap-2">
                        <span className="font-mono text-xs font-bold text-[#0F4C5C]">
                          {rfq.request_number || 'RFQ'}
                        </span>
                        <Badge variant="outline" className="text-[11px]">
                          {rfq.status}
                        </Badge>
                      </div>
                      <p className="text-sm font-semibold text-[#0A2F38]">{rfq.product_name}</p>
                      <p className="text-xs text-steel">
                        {rfq.contact_company || rfq.contact_name || 'Buyer'} •{' '}
                        <span className="font-mono">{rfq.quantity.toLocaleString()}</span>{' '}
                        {rfq.unit || 'units'}
                      </p>
                    </div>
                    <div className="flex items-center gap-2 flex-wrap">
                      <AdminAddQuoteDialog
                        rfqId={rfq.id}
                        requestNumber={rfq.request_number || 'RFQ'}
                        productName={rfq.product_name}
                        quantity={rfq.quantity}
                        suppliers={supplierOptions}
                        locale={locale}
                      />
                      <RfqTriageActions
                        rfqId={rfq.id}
                        currentStatus={rfq.status}
                        locale={locale}
                      />
                    </div>
                  </div>
                ))}
              </div>
            )}
          </Card>
        </div>

        <div className="space-y-4">
          <h2 className="text-xl font-bold text-harbor-petrol">
            {isAr ? 'قائمة تدقيق وتوثيق المصانع' : 'Supplier Verification Queue'}
          </h2>
          <Card className="bg-white shadow-sm">
            {data.suppliersQueue.length === 0 ? (
              <div className="p-6 text-center text-sm text-steel">
                {isAr ? 'لا توجد مصانع مسجلة بعد.' : 'No suppliers registered yet.'}
              </div>
            ) : (
              <div className="divide-y divide-gray-100">
                {data.suppliersQueue.map(({ supplier, companyName, country }) => {
                  const clamped = Math.min(3, Math.max(0, supplier.verification_level)) as
                    | 0
                    | 1
                    | 2
                    | 3;
                  return (
                    <div key={supplier.id} className="p-4 flex items-center justify-between gap-3">
                      <div className="space-y-1">
                        <div className="flex items-center gap-2">
                          <span>{country === 'EG' ? '🇪🇬' : '🇨🇳'}</span>
                          <span className="text-sm font-semibold text-[#0A2F38]">
                            {companyName}
                          </span>
                        </div>
                        <VerificationBadge level={clamped} locale={locale as 'ar' | 'en'} />
                      </div>
                      <SupplierVerificationDialog
                        supplierId={supplier.id}
                        companyName={companyName}
                        currentLevel={supplier.verification_level}
                        locale={locale}
                      />
                    </div>
                  );
                })}
              </div>
            )}
          </Card>
        </div>
      </div>

      {/* Trade Finance Pre-Qualification Queue */}
      <div className="space-y-4">
        <div className="flex items-center justify-between">
          <h2 className="text-xl font-bold text-harbor-petrol">
            {isAr
              ? 'طلبات التأهيل للتمويل التجاري (شركاء مرسى المرخصون)'
              : 'Trade Finance Pre-Qualification Queue'}
          </h2>
          {data.creditApplications.length > 0 && (
            <Badge variant="outline" className="font-mono text-harbor-petrol">
              {data.creditApplications.length}
            </Badge>
          )}
        </div>
        <Card className="bg-white shadow-sm">
          {data.creditApplications.length === 0 ? (
            <div className="p-6 text-center text-sm text-steel">
              {isAr
                ? 'لا توجد طلبات تمويل تجاري مسجلة حالياً.'
                : 'No trade finance pre-qualification applications yet.'}
            </div>
          ) : (
            <div className="divide-y divide-gray-100">
              {data.creditApplications.map(({ application, applicantName, companyName }) => {
                const amountLabel = `${application.currency} ${Number(
                  application.requested_amount
                ).toLocaleString()} (${application.tenor_days}d)`;
                return (
                  <div
                    key={application.id}
                    className="p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3"
                  >
                    <div className="space-y-0.5">
                      <div className="flex items-center gap-2 flex-wrap">
                        <span className="font-mono text-xs font-bold text-[#0F4C5C]">
                          {amountLabel}
                        </span>
                        <Badge variant="outline" className="text-[11px]">
                          {application.facility_type}
                        </Badge>
                        <Badge variant="outline" className="text-[11px]">
                          {application.status}
                        </Badge>
                      </div>
                      <p className="text-xs text-steel">
                        {applicantName} • {companyName}
                        {application.partner_name ? ` • ${application.partner_name}` : ''}
                      </p>
                    </div>
                    <ReviewCreditDialog
                      applicationId={application.id}
                      applicantName={applicantName}
                      amountLabel={amountLabel}
                      currentStatus={application.status}
                      initialPartner={application.partner_name}
                      locale={locale}
                    />
                  </div>
                );
              })}
            </div>
          )}
        </Card>
      </div>
    </div>
  );
}
