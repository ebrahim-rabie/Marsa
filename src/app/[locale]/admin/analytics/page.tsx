import { setRequestLocale } from 'next-intl/server';
import Link from 'next/link';
import { ArrowLeft, Download, BarChart3, ShieldCheck } from 'lucide-react';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { VerificationBadge } from '@/components/ui/verification-badge';
import { AnalyticsCharts } from '@/components/features/admin/analytics-charts';
import { getTradeAnalyticsData } from '@/lib/database';

export default async function AdminAnalyticsPage({
  params,
}: {
  params: Promise<{ locale: string }>;
}) {
  const { locale } = await params;
  setRequestLocale(locale);
  const isAr = locale === 'ar';

  const analytics = await getTradeAnalyticsData();

  return (
    <div className="container mx-auto p-4 py-8 space-y-6 bg-sea-mist min-h-screen">
      <div className="flex flex-col md:flex-row md:items-center justify-between gap-4">
        <div>
          <Link
            href={`/${locale}/admin`}
            className="inline-flex items-center gap-1.5 text-xs font-semibold text-[#0F4C5C] hover:underline mb-2"
          >
            <ArrowLeft className="w-3.5 h-3.5 rtl:rotate-180" />
            {isAr ? 'العودة إلى لوحة العمليات' : 'Back to Operations Console'}
          </Link>
          <h1 className="text-3xl font-bold font-display text-[#0F4C5C] flex items-center gap-2.5">
            <BarChart3 className="w-7 h-7 text-[#F2B01E]" />
            {isAr ? 'تحليلات الصفقات والممرات التجارية' : 'Executive Trade & Corridor Analytics'}
          </h1>
        </div>

        {/* One-Click CSV Exports */}
        <div className="flex flex-wrap items-center gap-2">
          <Link href="/api/admin/export?entity=orders" prefetch={false} download>
            <Button size="sm" variant="primary">
              <Download className="w-3.5 h-3.5 me-1.5" />
              {isAr ? 'تصدير الأوردرات CSV' : 'Export Orders CSV'}
            </Button>
          </Link>
          <Link href="/api/admin/export?entity=rfqs" prefetch={false} download>
            <Button size="sm" variant="secondary">
              <Download className="w-3.5 h-3.5 me-1.5" />
              {isAr ? 'تصدير RFQs CSV' : 'Export RFQs CSV'}
            </Button>
          </Link>
          <Link href="/api/admin/export?entity=payments" prefetch={false} download>
            <Button size="sm" variant="secondary">
              <Download className="w-3.5 h-3.5 me-1.5" />
              {isAr ? 'تصدير المدفوعات CSV' : 'Export Payments CSV'}
            </Button>
          </Link>
        </div>
      </div>

      {/* QC Quality Summary Strip */}
      <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
        <Card className="bg-white shadow-sm">
          <CardContent className="pt-4">
            <p className="text-xs text-steel">
              {isAr ? 'إجمالي تقارير الفحص قبل الشحن (QC)' : 'Total Pre-Shipment Inspections'}
            </p>
            <p className="text-2xl font-bold font-mono text-[#0F4C5C] mt-1">
              {analytics.qcStats.totalInspections}
            </p>
          </CardContent>
        </Card>
        <Card className="bg-white shadow-sm">
          <CardContent className="pt-4">
            <p className="text-xs text-steel">
              {isAr ? 'نسبة نجاح فحص الجودة (Passed)' : 'QC Inspection Pass Rate'}
            </p>
            <p className="text-2xl font-bold font-mono text-[#1B7A50] mt-1">
              {analytics.qcStats.passRatePercent}%
            </p>
          </CardContent>
        </Card>
        <Card className="bg-white shadow-sm">
          <CardContent className="pt-4">
            <p className="text-xs text-steel">
              {isAr ? 'متوسط نسبة العيوب المرصودة' : 'Average Observed Defect Rate'}
            </p>
            <p className="text-2xl font-bold font-mono text-[#0F4C5C] mt-1">
              {analytics.qcStats.avgDefectRatePercent}%
            </p>
          </CardContent>
        </Card>
      </div>

      {/* Interactive Corridor & Funnel Charts */}
      <AnalyticsCharts data={analytics} locale={locale} />

      {/* Top Performing Verified Suppliers */}
      <Card className="bg-white shadow-sm">
        <CardHeader>
          <CardTitle className="text-base text-[#0F4C5C] flex items-center gap-2">
            <ShieldCheck className="w-4 h-4 text-[#1B7A50]" />
            {isAr ? 'أعلى المصانع أداءً (بناءً على الصفقات الحقيقية)' : 'Top Performing Verified Factories'}
          </CardTitle>
        </CardHeader>
        <CardContent>
          {analytics.topSuppliers.length === 0 ? (
            <p className="text-xs text-steel text-center py-6">
              {isAr ? 'لا توجد مصانع نشطة مسجلة بعد.' : 'No active suppliers recorded yet.'}
            </p>
          ) : (
            <div className="divide-y divide-gray-100">
              {analytics.topSuppliers.map((sup) => (
                <div
                  key={sup.id}
                  className="py-3 flex flex-wrap items-center justify-between gap-3 text-xs"
                >
                  <div className="flex items-center gap-2">
                    <span>{sup.country === 'EG' ? '🇪🇬' : '🇨🇳'}</span>
                    <span className="font-semibold text-[#0A2F38]">{sup.companyName}</span>
                    <VerificationBadge
                      level={Math.min(3, Math.max(0, sup.verificationLevel)) as 0 | 1 | 2 | 3}
                      locale={locale as 'ar' | 'en'}
                    />
                  </div>
                  <div className="flex items-center gap-4 font-mono">
                    <span className="text-[#1B7A50] font-bold">
                      {sup.totalDeals} {isAr ? 'صفقة' : 'deals'}
                    </span>
                    <span className="text-[#0F4C5C]">
                      ⭐ {sup.avgRating > 0 ? sup.avgRating.toFixed(1) : '—'}
                    </span>
                  </div>
                </div>
              ))}
            </div>
          )}
        </CardContent>
      </Card>
    </div>
  );
}
