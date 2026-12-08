import { setRequestLocale } from 'next-intl/server';
import Link from 'next/link';
import { DealProgress } from '@/components/ui/deal-progress';
import { VerificationBadge } from '@/components/ui/verification-badge';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { EmptyState } from '@/components/ui/empty-state';
import { Card, CardContent, CardHeader, CardTitle, CardDescription } from '@/components/ui/card';
import {
  Table,
  TableHeader,
  TableBody,
  TableRow,
  TableHead,
  TableCell,
} from '@/components/ui/table';
import { AcceptQuoteButton } from '@/components/features/quotes/accept-quote-button';
import { getBuyerDashboardData, getCurrentAuthContext } from '@/lib/database';
import { getDealStageMeta } from '@/lib/constants';
import { convertCurrency, type CurrencyCode } from '@/lib/currency';

export default async function DashboardPage({
  params,
}: {
  params: Promise<{ locale: string }>;
}) {
  const { locale } = await params;
  setRequestLocale(locale);
  const isAr = locale === 'ar';

  const auth = await getCurrentAuthContext();
  const data = auth
    ? await getBuyerDashboardData(auth.userId)
    : {
        activeRequestsCount: 0,
        quotesReadyCount: 0,
        inProgressOrdersCount: 0,
        completedDealsCount: 0,
        activeOrder: null,
        comparisonRfq: null,
      };

  const activeStageMeta = data.activeOrder
    ? getDealStageMeta(data.activeOrder.order.current_stage)
    : null;

  return (
    <div className="max-w-7xl mx-auto py-10 px-4 sm:px-6 lg:px-8 space-y-8">
      {/* Top Welcome & Summary Header */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 border-b border-[#D2DDDB] pb-6">
        <div>
          <h1 className="text-3xl font-bold font-display text-[#0F4C5C]">
            {isAr ? 'لوحة تحكم المشتري' : 'Buyer Dashboard'}
          </h1>
          <p className="text-sm text-[#465A60] mt-1">
            {isAr
              ? 'متابعة طلبات الشراء، مقارنة العروض، وإدارة مراحل الصفقات النشطة'
              : 'Track buy requests, compare quotes, and monitor active deal stages'}
          </p>
        </div>
        <div className="flex items-center gap-3 flex-wrap">
          <Link href={`/${locale}/dashboard/finance`}>
            <Button variant="secondary" size="md">
              {isAr ? 'التمويل التجاري' : 'Trade Finance'}
            </Button>
          </Link>
          <Link href={`/${locale}/request/new`}>
            <Button variant="signal" size="md">
              {isAr ? '+ طلب شراء جديد' : '+ New Buy Request'}
            </Button>
          </Link>
        </div>
      </div>

      {/* KPI Stats Grid */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
        <Card className="bg-white">
          <CardHeader className="pb-2">
            <CardDescription className="text-xs text-[#465A60]">
              {isAr ? 'الطلبات النشطة' : 'Active Requests'}
            </CardDescription>
            <CardTitle className="text-2xl font-bold text-[#0F4C5C] font-mono">
              {data.activeRequestsCount}
            </CardTitle>
          </CardHeader>
        </Card>

        <Card className="bg-white">
          <CardHeader className="pb-2">
            <CardDescription className="text-xs text-[#465A60]">
              {isAr ? 'عروض الأسعار الجاهزة للمراجعة' : 'Quotes Ready for Review'}
            </CardDescription>
            <CardTitle className="text-2xl font-bold text-[#F2B01E] font-mono">
              {data.quotesReadyCount}
            </CardTitle>
          </CardHeader>
        </Card>

        <Card className="bg-white">
          <CardHeader className="pb-2">
            <CardDescription className="text-xs text-[#465A60]">
              {isAr ? 'صفقات قيد التنفيذ والشحن' : 'In-Progress Orders'}
            </CardDescription>
            <CardTitle className="text-2xl font-bold text-[#1B7A50] font-mono">
              {data.inProgressOrdersCount}
            </CardTitle>
          </CardHeader>
        </Card>

        <Card className="bg-white">
          <CardHeader className="pb-2">
            <CardDescription className="text-xs text-[#465A60]">
              {isAr ? 'إجمالي الصفقات المكتملة' : 'Completed Deals'}
            </CardDescription>
            <CardTitle className="text-2xl font-bold text-[#465A60] font-mono">
              {data.completedDealsCount}
            </CardTitle>
          </CardHeader>
        </Card>
      </div>

      {/* Section 1: Active Order with Deal Progress Tracker */}
      {data.activeOrder && activeStageMeta ? (
        <Card className="bg-white border-[#0F4C5C]/20 shadow-sm overflow-hidden">
          <CardHeader className="bg-[#E3EEED]/50 border-b border-[#D2DDDB] py-4">
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
              <div>
                <div className="flex items-center gap-2">
                  <Link
                    href={`/${locale}/dashboard/orders/${data.activeOrder.order.order_number}`}
                    className="hover:underline"
                  >
                    <span className="font-mono font-bold text-xs bg-[#0F4C5C] text-white px-2 py-0.5 rounded">
                      {data.activeOrder.order.order_number}
                    </span>
                  </Link>
                  <Link
                    href={`/${locale}/dashboard/orders/${data.activeOrder.order.order_number}`}
                    className="hover:underline"
                  >
                    <CardTitle className="text-lg font-bold text-[#0F4C5C]">
                      {data.activeOrder.productName}
                    </CardTitle>
                  </Link>
                </div>
                <p className="text-xs text-[#465A60] mt-1">
                  {isAr ? 'المورد: ' : 'Supplier: '}
                  {data.activeOrder.supplierName}{' '}
                  {data.activeOrder.supplierCountry === 'EG' ? '🇪🇬' : '🇨🇳'} •{' '}
                  {isAr ? 'إجمالي الصفقة: ' : 'Total Deal: '}
                  <span className="font-mono font-semibold">
                    {data.activeOrder.order.currency}{' '}
                    {Number(data.activeOrder.order.total_value).toLocaleString()}
                  </span>
                </p>
              </div>
              <Link
                href={`/${locale}/dashboard/orders/${data.activeOrder.order.order_number}`}
              >
                <Badge variant="warning" className="cursor-pointer hover:opacity-90">
                  {isAr
                    ? `المرحلة ${activeStageMeta.stage}: ${activeStageMeta.labelAr}`
                    : `Stage ${activeStageMeta.stage}: ${activeStageMeta.labelEn}`}
                </Badge>
              </Link>
            </div>
          </CardHeader>
          <CardContent className="pt-6 pb-6">
            <div className="mb-4">
              <h4 className="text-xs font-bold text-[#465A60] uppercase mb-4 tracking-wider">
                {isAr ? 'خط سير الصفقة (من الطلب إلى الاستلام)' : 'Deal Timeline Progress'}
              </h4>
              <DealProgress
                currentStage={data.activeOrder.order.current_stage}
                locale={locale as 'ar' | 'en'}
              />
            </div>

            <div className="bg-[#F3F7F6] p-4 rounded-xl border border-[#D2DDDB] mt-6 flex flex-col sm:flex-row items-start sm:items-center justify-between gap-4">
              <div>
                <h5 className="font-bold text-sm text-[#0F4C5C]">
                  {isAr
                    ? `الخطوة الحالية: ${activeStageMeta.labelAr}`
                    : `Current Step: ${activeStageMeta.labelEn}`}
                </h5>
                <p className="text-xs text-[#465A60] mt-1">
                  {isAr
                    ? 'لن يُصرف متبقي المبلغ للمصنع إلا بعد موافقتك على تقرير فحص الجودة قبل الشحن.'
                    : 'Balance funds remain protected in escrow until you review and approve the pre-shipment inspection report.'}
                </p>
              </div>
              <Link
                href={`/${locale}/dashboard/orders/${data.activeOrder.order.order_number}`}
                className="shrink-0"
              >
                <Button variant="signal" size="sm">
                  {isAr ? 'عرض تفاصيل الصفقة' : 'View Order Details'}
                </Button>
              </Link>
            </div>
          </CardContent>
        </Card>
      ) : (
        <EmptyState
          title={isAr ? 'لا توجد صفقات نشطة بعد' : 'No Active Orders Yet'}
          description={
            isAr
              ? 'بمجرد اعتماد أحد عروض الأسعار الموثّقة، ستظهر صفقتك هنا مع تتبع كامل للمراحل السبع والضمان المشروط.'
              : 'Once you accept a verified quote, your order will appear here with full 7-stage tracking and escrow protection.'
          }
          action={
            <Link href={`/${locale}/request/new`}>
              <Button variant="signal" size="md">
                {isAr ? '+ أرسل طلب شراء جديد' : '+ Send Your First Buy Request'}
              </Button>
            </Link>
          }
        />
      )}

      {/* Section 2: Side-by-Side Quote Comparison */}
      {data.comparisonRfq && (
        <Card className="bg-white border-[#D2DDDB] shadow-sm">
          <CardHeader className="border-b border-[#D2DDDB] pb-4">
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
              <div>
                <div className="flex items-center gap-2">
                  <span className="font-mono font-bold text-xs bg-[#F2B01E] text-[#2E2200] px-2 py-0.5 rounded">
                    {data.comparisonRfq.rfq.request_number}
                  </span>
                  <CardTitle className="text-lg font-bold text-[#0F4C5C]">
                    {isAr ? 'مقارنة عروض الأسعار: ' : 'Quotes Comparison: '}
                    {data.comparisonRfq.rfq.product_name} (
                    {data.comparisonRfq.rfq.quantity.toLocaleString()}{' '}
                    {data.comparisonRfq.rfq.unit || (isAr ? 'وحدة' : 'units')})
                  </CardTitle>
                </div>
                <p className="text-xs text-[#465A60] mt-1">
                  {isAr
                    ? 'عروض موثّقة ومحسوبة بنفس الشروط شاملاً الشحن والجمارك التقديرية للمفاضلة العادلة بين المحلي والمستورد'
                    : 'Normalized quotes side-by-side including estimated freight & customs for fair local vs. import comparison'}
                </p>
              </div>
              <span className="text-xs text-[#1B7A50] font-bold bg-green-50 px-2.5 py-1 rounded-full border border-green-200">
                {isAr ? 'جاهز للمفاضلة والاختيار' : 'Ready for Selection'}
              </span>
            </div>
          </CardHeader>

          <CardContent className="p-0">
            <Table>
              <TableHeader>
                <TableRow className="bg-[#E3EEED]">
                  <TableHead className="font-bold text-[#0F4C5C]">
                    {isAr ? 'بند المقارنة' : 'Comparison Item'}
                  </TableHead>
                  {data.comparisonRfq.quotes.map(({ quote, supplier, company }) => (
                    <TableHead
                      key={quote.id}
                      className="font-bold text-[#0F4C5C] text-center border-s border-[#D2DDDB]"
                    >
                      <div className="flex items-center justify-center gap-1.5">
                        <span>{company?.country === 'EG' ? '🇪🇬' : '🇨🇳'}</span>
                        <span>
                          {isAr
                            ? company?.name_ar || company?.name || 'مصنع موثّق'
                            : company?.name || 'Verified Factory'}
                        </span>
                      </div>
                      <div className="mt-1">
                        <VerificationBadge
                          level={
                            Math.min(
                              3,
                              Math.max(0, supplier?.verification_level ?? 0)
                            ) as 0 | 1 | 2 | 3
                          }
                          locale={locale as 'ar' | 'en'}
                        />
                      </div>
                    </TableHead>
                  ))}
                </TableRow>
              </TableHeader>
              <TableBody>
                <TableRow>
                  <TableCell className="font-medium text-[#465A60]">
                    {isAr ? 'سعر الوحدة' : 'Unit Price'}
                  </TableCell>
                  {data.comparisonRfq.quotes.map(({ quote }) => (
                    <TableCell
                      key={quote.id}
                      className="text-center border-s border-[#D2DDDB] font-mono font-bold text-[#0A2F38]"
                    >
                      {quote.currency} {Number(quote.unit_price).toLocaleString()}
                    </TableCell>
                  ))}
                </TableRow>

                <TableRow>
                  <TableCell className="font-medium text-[#465A60]">
                    {isAr ? 'أقل كمية طلب (MOQ)' : 'Minimum Order (MOQ)'}
                  </TableCell>
                  {data.comparisonRfq.quotes.map(({ quote }) => (
                    <TableCell
                      key={quote.id}
                      className="text-center border-s border-[#D2DDDB] font-mono"
                    >
                      {(quote.moq || 1).toLocaleString()}
                    </TableCell>
                  ))}
                </TableRow>

                <TableRow>
                  <TableCell className="font-medium text-[#465A60]">
                    {isAr ? 'مدة التصنيع' : 'Lead Time'}
                  </TableCell>
                  {data.comparisonRfq.quotes.map(({ quote }) => (
                    <TableCell
                      key={quote.id}
                      className="text-center border-s border-[#D2DDDB]"
                    >
                      {quote.lead_time_days
                        ? `${quote.lead_time_days} ${isAr ? 'يوم' : 'days'}`
                        : '—'}
                    </TableCell>
                  ))}
                </TableRow>

                <TableRow className="bg-[#F3F7F6] font-bold">
                  <TableCell className="text-[#0F4C5C]">
                    {isAr ? 'الإجمالي التقديري الواصل' : 'Estimated Landed Total'}
                  </TableCell>
                  {data.comparisonRfq.quotes.map(({ quote }) => {
                    const total = Number(quote.estimated_total || quote.total_price);
                    const curr: CurrencyCode =
                      quote.currency === 'EGP' || quote.currency === 'CNY'
                        ? quote.currency
                        : 'USD';
                    const egp = convertCurrency(total, curr, 'EGP');
                    return (
                      <TableCell
                        key={quote.id}
                        className="text-center border-s border-[#D2DDDB] font-mono text-sm text-[#0F4C5C]"
                      >
                        <div>
                          {curr} {total.toLocaleString()}
                        </div>
                        {curr !== 'EGP' && (
                          <div className="text-[11px] font-normal text-[#465A60]">
                            ≈ {egp.toLocaleString()} EGP
                          </div>
                        )}
                      </TableCell>
                    );
                  })}
                </TableRow>

                <TableRow>
                  <TableCell className="font-medium text-[#465A60]">
                    {isAr ? 'الإجراء' : 'Action'}
                  </TableCell>
                  {data.comparisonRfq.quotes.map(({ quote }) => (
                    <TableCell
                      key={quote.id}
                      className="text-center border-s border-[#D2DDDB] p-3"
                    >
                      <AcceptQuoteButton quoteId={quote.id} locale={locale} />
                    </TableCell>
                  ))}
                </TableRow>
              </TableBody>
            </Table>
          </CardContent>
        </Card>
      )}
    </div>
  );
}
