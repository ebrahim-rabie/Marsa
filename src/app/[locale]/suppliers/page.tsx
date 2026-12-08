import { setRequestLocale } from 'next-intl/server';
import Link from 'next/link';
import { VerificationBadge } from '@/components/ui/verification-badge';
import { Badge } from '@/components/ui/badge';
import { Card, CardContent, CardHeader, CardTitle, CardDescription } from '@/components/ui/card';
import { EmptyState } from '@/components/ui/empty-state';
import { SupplierFiltersBar } from '@/components/features/suppliers/supplier-filters-bar';
import { getPublicSuppliers, type SupplierDirectoryFilters } from '@/lib/database';
import { isDemoModeEnabledServer } from '@/lib/config';
import { CATEGORIES } from '@/lib/constants';

interface SupplierViewItem {
  id: string;
  name: string;
  nameAr: string;
  country: 'EG' | 'CN';
  city: string;
  cityAr: string;
  verificationLevel: 0 | 1 | 2 | 3;
  categories: string[];
  categoriesAr: string[];
  categoryIds: string[];
  totalDeals: number;
  rating: number;
  minOrder: string;
  leadTime: string;
  leadTimeAr: string;
  isMiddleman: boolean;
}

const DEMO_SAMPLE_SUPPLIERS: SupplierViewItem[] = [
  {
    id: 'sup-1',
    name: 'Guangzhou Opto-Electronics Co.',
    nameAr: 'شركة قوانغتشو للإلكترونيات الضوئية',
    country: 'CN',
    city: 'Guangzhou',
    cityAr: 'قوانغتشو',
    verificationLevel: 3,
    categories: ['Lighting', 'Electrical'],
    categoriesAr: ['إضاءة LED', 'مستلزمات كهربائية'],
    categoryIds: ['lighting', 'electrical'],
    totalDeals: 28,
    rating: 4.9,
    minOrder: '$3,000',
    leadTime: '20-25 days',
    leadTimeAr: '20-25 يوم',
    isMiddleman: false,
  },
  {
    id: 'sup-2',
    name: 'El-Delta Modern Packaging Factory',
    nameAr: 'مصنع الدلتا للتعبئة والتغليف الحديث',
    country: 'EG',
    city: '10th of Ramadan City',
    cityAr: 'العاشر من رمضان',
    verificationLevel: 2,
    categories: ['Packaging'],
    categoriesAr: ['كرتون مضلع', 'طباعة وتغليف'],
    categoryIds: ['packaging'],
    totalDeals: 19,
    rating: 4.8,
    minOrder: 'EGP 35,000',
    leadTime: '7-10 days',
    leadTimeAr: '7-10 أيام',
    isMiddleman: false,
  },
  {
    id: 'sup-3',
    name: 'Zhejiang Precision Tooling Ltd.',
    nameAr: 'مصنع تشجيانغ للأدوات وقطع الغيار',
    country: 'CN',
    city: 'Ningbo',
    cityAr: 'نينغبو',
    verificationLevel: 3,
    categories: ['Spare Parts'],
    categoriesAr: ['قطع غيار ماكينات', 'قوالب صناعية'],
    categoryIds: ['spare_parts'],
    totalDeals: 34,
    rating: 4.9,
    minOrder: '$5,000',
    leadTime: '25-30 days',
    leadTimeAr: '25-30 يوم',
    isMiddleman: false,
  },
];

function mapCategoryLabel(catId: string, isAr: boolean): string {
  const found = CATEGORIES.find((c) => c.id === catId);
  if (!found) return catId;
  return isAr ? found.labelAr : found.labelEn;
}

export default async function SuppliersPage({
  params,
  searchParams,
}: {
  params: Promise<{ locale: string }>;
  searchParams: Promise<{
    q?: string;
    country?: string;
    category?: string;
    minLevel?: string;
    factoriesOnly?: string;
  }>;
}) {
  const { locale } = await params;
  const sp = await searchParams;
  setRequestLocale(locale);
  const isAr = locale === 'ar';

  const q = sp.q?.trim() || '';
  const country = sp.country === 'EG' || sp.country === 'CN' ? sp.country : undefined;
  const category = sp.category?.trim() || '';
  const parsedMinLevel = Number(sp.minLevel || 0);
  const minLevel =
    Number.isFinite(parsedMinLevel) && parsedMinLevel >= 1 && parsedMinLevel <= 3
      ? Math.round(parsedMinLevel)
      : 0;
  const factoriesOnly = sp.factoriesOnly === '1' || sp.factoriesOnly === 'true';

  const hasActiveFilters = Boolean(q || country || category || minLevel > 0 || factoriesOnly);

  const filters: SupplierDirectoryFilters = {
    q: q || undefined,
    country,
    category: category || undefined,
    minLevel: minLevel > 0 ? minLevel : undefined,
    factoriesOnly,
  };

  const dbSuppliers = await getPublicSuppliers(filters);
  const useDemoFallback = !hasActiveFilters && dbSuppliers.length === 0 && isDemoModeEnabledServer();
  const demoFallbackFiltered =
    dbSuppliers.length === 0 && isDemoModeEnabledServer()
      ? DEMO_SAMPLE_SUPPLIERS.filter((item) => {
          if (country && item.country !== country) return false;
          if (category && !item.categoryIds.includes(category.toLowerCase())) return false;
          if (minLevel > 0 && item.verificationLevel < minLevel) return false;
          if (factoriesOnly && item.isMiddleman) return false;
          if (q) {
            const hay = `${item.name} ${item.nameAr} ${item.city} ${item.cityAr}`.toLowerCase();
            if (!hay.includes(q.toLowerCase())) return false;
          }
          return true;
        })
      : [];

  const suppliers: SupplierViewItem[] =
    dbSuppliers.length > 0
      ? dbSuppliers.map(({ supplier, company }) => {
          const supCountry: 'EG' | 'CN' = company?.country === 'EG' ? 'EG' : 'CN';
          const cats = supplier.categories || [];
          const clampedLevel = Math.min(3, Math.max(0, supplier.verification_level)) as
            | 0
            | 1
            | 2
            | 3;
          return {
            id: supplier.id,
            name: company?.name || 'Verified Factory',
            nameAr: company?.name_ar || company?.name || 'مصنع معتمد',
            country: supCountry,
            city: company?.city || (supCountry === 'EG' ? 'Cairo' : 'Guangzhou'),
            cityAr: company?.city || (supCountry === 'EG' ? 'القاهرة' : 'الصين'),
            verificationLevel: clampedLevel,
            categories: cats.map((c) => mapCategoryLabel(c, false)),
            categoriesAr: cats.map((c) => mapCategoryLabel(c, true)),
            categoryIds: cats,
            totalDeals: supplier.total_deals || 0,
            rating: Number(supplier.avg_rating || 0),
            minOrder: supplier.min_order_value
              ? supCountry === 'EG'
                ? `EGP ${Number(supplier.min_order_value).toLocaleString()}`
                : `$${Number(supplier.min_order_value).toLocaleString()}`
              : isAr
              ? 'حسب الطلب'
              : 'On request',
            leadTime: supplier.lead_time_days
              ? `${supplier.lead_time_days} days`
              : 'On request',
            leadTimeAr: supplier.lead_time_days
              ? `${supplier.lead_time_days} يوم`
              : 'حسب الطلب',
            isMiddleman: supplier.is_middleman,
          };
        })
      : useDemoFallback || isDemoModeEnabledServer()
      ? demoFallbackFiltered
      : [];

  return (
    <div className="max-w-7xl mx-auto py-12 px-4 sm:px-6 lg:px-8">
      {/* Header */}
      <div className="mb-10 text-center max-w-3xl mx-auto">
        <h1 className="text-3xl sm:text-4xl font-bold font-display text-[#0F4C5C] mb-3">
          {isAr ? 'دليل المصانع والموردين الموثّقين' : 'Verified Suppliers Directory'}
        </h1>
        <p className="text-[#465A60] text-base">
          {isAr
            ? 'تصفح المصانع المصرية والصينية المعتمدة. كل مورد خضع لتدقيق مستقل ولا تُباع شارات التوثيق أبداً.'
            : 'Browse verified Egyptian and Chinese factories. Every supplier undergoes independent audit, and badges are never for sale.'}
        </p>
      </div>

      {/* Trust Guarantee Callout */}
      <div className="bg-[#E3EEED] border-s-4 border-[#0F4C5C] p-4 rounded-lg mb-8 flex flex-col sm:flex-row items-start sm:items-center justify-between gap-4">
        <div>
          <h2 className="font-bold text-[#0F4C5C] text-sm">
            {isAr ? 'قاعدة ثقة ثابتة في مرسى:' : 'Marsa Fixed Trust Rule:'}
          </h2>
          <p className="text-xs text-[#465A60] mt-0.5">
            {isAr
              ? 'التقييمات مبنية فقط على صفقات حقيقية اكتملت عبر المنصة. الترتيب في البحث لا يُباع بالمال.'
              : 'Ratings are strictly built from completed on-platform deals. Ranking is never monetized.'}
          </p>
        </div>
        <Link
          href={`/${locale}/request/new`}
          className="shrink-0 bg-[#0F4C5C] hover:bg-[#0A2F38] text-white text-xs font-bold py-2.5 px-4 rounded-md transition-colors"
        >
          {isAr ? 'طلب عرض سعر مخصص' : 'Custom RFQ'}
        </Link>
      </div>

      {/* Search & Filter Bar */}
      <SupplierFiltersBar
        initialQ={q}
        initialCountry={country || ''}
        initialCategory={category}
        initialMinLevel={minLevel}
        initialFactoriesOnly={factoriesOnly}
        resultCount={suppliers.length}
        locale={locale}
      />

      {suppliers.length === 0 ? (
        <EmptyState
          title={
            hasActiveFilters
              ? isAr
                ? 'لا توجد مصانع مطابقة لفلاتر البحث الحالية'
                : 'No Factories Match Your Active Filters'
              : isAr
              ? 'نستقطب المصانع بناءً على طلبات الشراء الحقيقية'
              : 'Factories Are Onboarded on Real Buyer Demand'
          }
          description={
            hasActiveFilters
              ? isAr
                ? 'جرّب تعديل كلمات البحث أو إعادة تعيين الفلاتر، أو أرسل طلب شراء مخصص ليقوم فريق مرسى بالتوريد لك.'
                : 'Try broadening your search filters, or submit a custom buy request and our sourcing team will vet matching factories.'
              : isAr
              ? 'أرسل طلب الشراء الخاص بك الآن وسيقوم فريق مرسى بترشيح وتدقيق 3 إلى 5 مصانع مصرية وصينية مطابقة لمواصفاتك.'
              : 'Submit your buy request now and our sourcing team will vet 3 to 5 matching Egyptian and Chinese factories for your exact specs.'
          }
          action={
            <div className="flex flex-wrap items-center justify-center gap-3">
              {hasActiveFilters && (
                <Link
                  href={`/${locale}/suppliers`}
                  className="inline-flex items-center justify-center bg-[#E3EEED] hover:bg-[#D2DDDB] text-[#0F4C5C] font-bold py-2.5 px-5 rounded-lg text-sm transition-colors"
                >
                  {isAr ? 'إعادة تعيين الفلاتر' : 'Reset Filters'}
                </Link>
              )}
              <Link
                href={`/${locale}/request/new`}
                className="inline-flex items-center justify-center bg-[#F2B01E] hover:bg-yellow-500 text-[#2E2200] font-bold py-2.5 px-6 rounded-lg text-sm transition-colors"
              >
                {isAr ? 'ابعت طلب شراء الآن' : 'Send a Buy Request'}
              </Link>
            </div>
          }
        />
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6">
          {suppliers.map((sup) => (
            <Card
              key={sup.id}
              className="flex flex-col hover:border-[#0F4C5C] transition-colors"
            >
              <CardHeader className="pb-3">
                <div className="flex items-start justify-between gap-2">
                  <div>
                    <div className="flex items-center gap-2 mb-1.5">
                      <span className="text-lg">
                        {sup.country === 'EG' ? '🇪🇬' : '🇨🇳'}
                      </span>
                      <span className="text-xs font-semibold text-[#465A60]">
                        {isAr ? sup.cityAr : sup.city}
                      </span>
                      {sup.isMiddleman && (
                        <span className="text-[10px] bg-amber-50 text-amber-700 px-1.5 py-0.5 rounded border border-amber-200">
                          {isAr ? 'وسيط معلن' : 'Broker'}
                        </span>
                      )}
                    </div>
                    <Link
                      href={`/${locale}/suppliers/${sup.id}`}
                      className="hover:underline"
                    >
                      <CardTitle className="text-lg font-bold text-[#0F4C5C] font-display">
                        {isAr ? sup.nameAr : sup.name}
                      </CardTitle>
                    </Link>
                  </div>
                  <VerificationBadge
                    level={sup.verificationLevel}
                    locale={locale as 'ar' | 'en'}
                  />
                </div>
                <CardDescription className="flex flex-wrap gap-1.5 mt-2">
                  {(isAr ? sup.categoriesAr : sup.categories).map((cat, idx) => (
                    <Badge
                      key={idx}
                      variant="outline"
                      className="text-[11px] py-0.5 px-2 bg-sea-mist text-[#0F4C5C] border-[#D2DDDB]"
                    >
                      {cat}
                    </Badge>
                  ))}
                </CardDescription>
              </CardHeader>

              <CardContent className="mt-auto pt-3 border-t border-[#D2DDDB] text-xs text-[#465A60]">
                <div className="grid grid-cols-2 gap-2 mb-4">
                  <div>
                    <span className="block text-[11px] text-gray-500">
                      {isAr ? 'أقل قيمة طلب (MOQ)' : 'Min Order'}
                    </span>
                    <span className="font-semibold text-[#0A2F38] font-mono">
                      {sup.minOrder}
                    </span>
                  </div>
                  <div>
                    <span className="block text-[11px] text-gray-500">
                      {isAr ? 'مدة التصنيع' : 'Lead Time'}
                    </span>
                    <span className="font-semibold text-[#0A2F38]">
                      {isAr ? sup.leadTimeAr : sup.leadTime}
                    </span>
                  </div>
                  <div>
                    <span className="block text-[11px] text-gray-500">
                      {isAr ? 'الصفقات المكتملة' : 'Deals Done'}
                    </span>
                    <span className="font-semibold text-[#1B7A50] font-mono">
                      {sup.totalDeals} {isAr ? 'صفقة' : 'deals'}
                    </span>
                  </div>
                  <div>
                    <span className="block text-[11px] text-gray-500">
                      {isAr ? 'التقييم' : 'Rating'}
                    </span>
                    <span className="font-semibold text-[#0A2F38] font-mono">
                      ⭐ {sup.rating > 0 ? `${sup.rating.toFixed(1)} / 5.0` : '—'}
                    </span>
                  </div>
                </div>

                <div className="grid grid-cols-2 gap-2">
                  <Link
                    href={`/${locale}/suppliers/${sup.id}`}
                    className="inline-flex items-center justify-center bg-[#E3EEED] hover:bg-[#D2DDDB] text-[#0F4C5C] font-bold py-2 px-2 rounded-lg text-xs transition-colors"
                  >
                    {isAr ? 'الملف والتقييمات' : 'Profile'}
                  </Link>
                  <Link
                    href={`/${locale}/request/new?supplier=${sup.id}`}
                    className="inline-flex items-center justify-center bg-[#F2B01E] hover:bg-yellow-500 text-[#2E2200] font-bold py-2 px-2 rounded-lg text-xs transition-colors"
                  >
                    {isAr ? 'طلب عرض سعر' : 'Get Quote'}
                  </Link>
                </div>
              </CardContent>
            </Card>
          ))}
        </div>
      )}
    </div>
  );
}
