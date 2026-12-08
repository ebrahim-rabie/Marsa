import { setRequestLocale } from 'next-intl/server';
import Link from 'next/link';
import { ArrowLeft, CheckCircle2, Clock, Landmark } from 'lucide-react';
import { Card, CardContent, CardHeader, CardTitle, CardDescription } from '@/components/ui/card';
import { Badge } from '@/components/ui/badge';
import { CreditApplicationForm } from '@/components/features/finance/credit-application-form';
import { getBuyerTradeCreditData, getCurrentAuthContext } from '@/lib/database';

export default async function BuyerFinancePage({
  params,
}: {
  params: Promise<{ locale: string }>;
}) {
  const { locale } = await params;
  setRequestLocale(locale);
  const isAr = locale === 'ar';

  const auth = await getCurrentAuthContext();
  const data = auth
    ? await getBuyerTradeCreditData(auth.userId)
    : {
        completedDealsCount: 0,
        activeOrders: [],
        applications: [],
        company: null,
      };

  const statusBadge = (status: string) => {
    switch (status) {
      case 'pre_approved':
      case 'partner_referred':
        return 'bg-verified-green text-white';
      case 'declined':
        return 'bg-alert-red text-white';
      case 'under_review':
        return 'bg-signal-yellow text-harbor-petrol';
      default:
        return 'bg-sea-mist text-harbor-petrol border border-[#D2DDDB]';
    }
  };

  return (
    <div className="max-w-5xl mx-auto py-10 px-4 sm:px-6 lg:px-8 space-y-8">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 border-b border-[#D2DDDB] pb-5">
        <div>
          <Link
            href={`/${locale}/dashboard`}
            className="inline-flex items-center gap-1.5 text-xs font-semibold text-[#0F4C5C] hover:underline mb-2"
          >
            <ArrowLeft className="w-3.5 h-3.5 rtl:rotate-180" />
            {isAr ? 'العودة إلى لوحة تحكم المشتري' : 'Back to Buyer Dashboard'}
          </Link>
          <h1 className="text-3xl font-bold font-display text-[#0F4C5C] flex items-center gap-2.5">
            <Landmark className="w-7 h-7 text-[#F2B01E]" />
            {isAr ? 'التمويل التجاري وتسهيلات الاستيراد' : 'Trade Finance & Deferred Credit'}
          </h1>
          <p className="text-sm text-steel mt-1">
            {isAr
              ? 'احصل على تأهيل مبدئي لتمويل رأس المال العامل أو نموذج 4 البنكي لمدة 30–90 يوماً عبر شركاء مرسى المرخصين.'
              : 'Pre-qualify for 30–90 day working capital, CBE Form 4, or post-inspection balance financing through Marsa licensed partners.'}
          </p>
        </div>
      </div>

      {/* Eligibility Strip */}
      <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
        <Card className="bg-white">
          <CardContent className="pt-4 flex items-center gap-3">
            <CheckCircle2
              className={`w-6 h-6 shrink-0 ${
                data.completedDealsCount > 0 ? 'text-[#1B7A50]' : 'text-steel/40'
              }`}
            />
            <div>
              <p className="text-xs text-steel">{isAr ? 'صفقات مرسى المكتملة' : 'Completed Marsa Deals'}</p>
              <p className="text-lg font-bold font-mono text-[#0F4C5C]">
                {data.completedDealsCount}
              </p>
            </div>
          </CardContent>
        </Card>

        <Card className="bg-white">
          <CardContent className="pt-4 flex items-center gap-3">
            <Clock className="w-6 h-6 shrink-0 text-[#F2B01E]" />
            <div>
              <p className="text-xs text-steel">{isAr ? 'فترات السداد المتاحة' : 'Available Tenors'}</p>
              <p className="text-lg font-bold font-mono text-[#0F4C5C]">30 / 60 / 90d</p>
            </div>
          </CardContent>
        </Card>

        <Card className="bg-white">
          <CardContent className="pt-4 flex items-center gap-3">
            <Landmark className="w-6 h-6 shrink-0 text-[#0F4C5C]" />
            <div>
              <p className="text-xs text-steel">{isAr ? 'طلباتك المسجلة' : 'Submitted Applications'}</p>
              <p className="text-lg font-bold font-mono text-[#0F4C5C]">
                {data.applications.length}
              </p>
            </div>
          </CardContent>
        </Card>
      </div>

      {/* Application Form */}
      <Card className="bg-white shadow-sm">
        <CardHeader className="border-b border-[#D2DDDB]">
          <CardTitle className="text-lg text-[#0F4C5C]">
            {isAr ? 'طلب تأهيل مبدئي جديد' : 'New Pre-Qualification Application'}
          </CardTitle>
          <CardDescription>
            {isAr
              ? 'املأ بيانات شركتك والتسهيل المطلوب؛ يراجع فريق مرسى ملفك ويربطك بأفضل شريك تمويلي مرخص.'
              : 'Complete your company & facility details; Marsa Ops packages your deal history for licensed NBFI/bank partners.'}
          </CardDescription>
        </CardHeader>
        <CardContent className="pt-5">
          <CreditApplicationForm
            activeOrders={data.activeOrders.map((o) => ({
              id: o.id,
              orderNumber: o.order_number || o.id.slice(0, 8),
              totalValue: Number(o.total_value),
              currency: o.currency,
            }))}
            defaultCommercialReg={data.company?.commercial_reg || ''}
            locale={locale}
          />
        </CardContent>
      </Card>

      {/* Submitted Applications Tracker */}
      <Card className="bg-white shadow-sm">
        <CardHeader className="border-b border-[#D2DDDB]">
          <CardTitle className="text-lg text-[#0F4C5C]">
            {isAr ? 'سجل طلبات التمويل التجاري' : 'Your Trade Finance Applications'}
          </CardTitle>
        </CardHeader>
        <CardContent className="p-0">
          {data.applications.length === 0 ? (
            <div className="p-6 text-center text-sm text-steel">
              {isAr
                ? 'لم تقدم أي طلبات تمويل تجاري بعد.'
                : 'You have not submitted any trade finance applications yet.'}
            </div>
          ) : (
            <div className="divide-y divide-gray-100">
              {data.applications.map((app) => (
                <div
                  key={app.id}
                  className="p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3"
                >
                  <div className="space-y-1">
                    <div className="flex items-center gap-2 flex-wrap">
                      <span className="font-mono font-bold text-sm text-[#0F4C5C]">
                        {app.currency} {Number(app.requested_amount).toLocaleString()}
                      </span>
                      <Badge variant="outline" className="text-[11px]">
                        {app.tenor_days}d • {app.facility_type}
                      </Badge>
                      <Badge className={`text-[11px] ${statusBadge(app.status)}`}>
                        {app.status}
                      </Badge>
                    </div>
                    {app.partner_name && (
                      <p className="text-xs text-[#1B7A50] font-semibold">
                        {isAr ? 'الشريك التمويلي:' : 'Assigned Partner:'} {app.partner_name}
                      </p>
                    )}
                    {app.reviewer_notes && (
                      <p className="text-xs text-steel">{app.reviewer_notes}</p>
                    )}
                  </div>
                  <span className="text-[11px] font-mono text-steel">
                    {new Date(app.created_at).toLocaleDateString()}
                  </span>
                </div>
              ))}
            </div>
          )}
        </CardContent>
      </Card>
    </div>
  );
}
