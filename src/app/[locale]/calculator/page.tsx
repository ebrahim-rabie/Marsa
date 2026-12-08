import { setRequestLocale } from 'next-intl/server';
import { getLiveFxRates } from '@/lib/fx';
import { LandedCostCalculator } from '@/components/features/calculator/landed-cost-calculator';

export default async function CalculatorPage({
  params,
}: {
  params: Promise<{ locale: string }>;
}) {
  const { locale } = await params;
  setRequestLocale(locale);
  const isAr = locale === 'ar';

  const fx = await getLiveFxRates();

  return (
    <div className="max-w-7xl mx-auto py-12 px-4 sm:px-6 lg:px-8">
      <div className="mb-8 text-center max-w-3xl mx-auto">
        <h1 className="text-3xl sm:text-4xl font-bold font-display text-[#0F4C5C] mb-3">
          {isAr
            ? 'حاسبة تكلفة الاستيراد والجمارك المصرية (مصر ⟷ الصين)'
            : 'Egypt Import Landed-Cost & Customs Calculator'}
        </h1>
        <p className="text-[#465A60] text-base">
          {isAr
            ? 'احسب التكلفة الحقيقية الواصلة لمخزنك شامل الشحن البحري/الجوي، الجمارك حسب البند الجمركي، 14% ضريبة قيمة مضافة، 1% أرباح تجارية، وتكلفة نافذة ACID — وقارنها بالمصنع المصري.'
            : 'Estimate true warehouse-delivered cost in Egypt including ocean/air freight, HS-code customs duty, 14% VAT, 1% commercial tax, and Nafeza ACID clearance — then compare against local Egyptian factories.'}
        </p>
      </div>

      <LandedCostCalculator initialFx={fx} locale={locale} />
    </div>
  );
}
