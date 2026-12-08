import { getTranslations, setRequestLocale } from 'next-intl/server';
import { notFound } from 'next/navigation';
import { ShieldCheck, MapPin, MessageCircle, Quote } from 'lucide-react';
import Link from 'next/link';
import { ReviewDialog } from '@/components/features/reviews/review-dialog';
import { VerificationBadge } from '@/components/ui/verification-badge';
import { getWhatsAppUrl, isDemoModeEnabledServer } from '@/lib/config';
import { getPublicSupplierProfile } from '@/lib/database';

export default async function SupplierProfilePage({
  params,
}: {
  params: Promise<{ locale: string; id: string }>;
}) {
  const { locale, id } = await params;
  setRequestLocale(locale);
  const isAr = locale === 'ar';
  const t = await getTranslations('SupplierProfile');

  const profileData = await getPublicSupplierProfile(id);

  if (!profileData && !isDemoModeEnabledServer()) {
    notFound();
  }

  const supplier = profileData?.supplier;
  const company = profileData?.company;
  const reviews = profileData?.reviews || [];

  const displayName =
    (isAr ? company?.name_ar || company?.name : company?.name) ||
    'Zhejiang Future Packaging Co.';
  const country = company?.country === 'EG' ? 'EG' : 'CN';
  const locationText = company?.city
    ? `${company.city}, ${country === 'EG' ? (isAr ? 'مصر 🇪🇬' : 'Egypt 🇪🇬') : isAr ? 'الصين 🇨🇳' : 'China 🇨🇳'}`
    : isAr
    ? 'إيو، تشجيانغ، الصين 🇨🇳'
    : 'Yiwu, Zhejiang, China 🇨🇳';

  const verificationLevel = Math.min(
    3,
    Math.max(0, supplier?.verification_level ?? 3)
  ) as 0 | 1 | 2 | 3;

  const avgRating = supplier ? Number(supplier.avg_rating || 0) : 4.9;
  const avgQuality =
    reviews.length > 0
      ? reviews.reduce((acc, r) => acc + (r.review.quality_rating || r.review.rating), 0) /
        reviews.length
      : avgRating;
  const avgComm =
    reviews.length > 0
      ? reviews.reduce(
          (acc, r) => acc + (r.review.communication_rating || r.review.rating),
          0
        ) / reviews.length
      : avgRating;
  const avgDelivery =
    reviews.length > 0
      ? reviews.reduce(
          (acc, r) => acc + (r.review.delivery_rating || r.review.rating),
          0
        ) / reviews.length
      : avgRating;

  return (
    <div className="min-h-screen bg-sea-mist p-6">
      <div className="max-w-6xl mx-auto space-y-8">
        {/* Supplier Header */}
        <section className="bg-white rounded-xl shadow-sm overflow-hidden border border-gray-100">
          <div className="h-32 bg-harbor-petrol/10" />
          <div className="px-8 pb-8">
            <div className="flex flex-col md:flex-row justify-between items-start md:items-end -mt-12 mb-6">
              <div className="flex items-end gap-4">
                <div className="w-24 h-24 bg-white rounded-xl border-4 border-white shadow-sm flex items-center justify-center text-4xl">
                  🏭
                </div>
                <div className="mb-2">
                  <div className="flex flex-wrap items-center gap-2 mb-1">
                    <h1 className="text-3xl font-bold text-deep-tide">{displayName}</h1>
                    <VerificationBadge
                      level={verificationLevel}
                      locale={locale as 'ar' | 'en'}
                    />
                  </div>
                  <p className="text-steel flex items-center gap-1">
                    <MapPin className="w-4 h-4" /> {locationText}
                  </p>
                </div>
              </div>
              <div className="mt-4 md:mt-0 flex gap-3">
                <a
                  href={getWhatsAppUrl(
                    isAr
                      ? `مرحباً، أود الاستفسار عن التوريد من مصنع ${displayName} (${id})`
                      : `Hello Marsa, I would like to inquire about sourcing from ${displayName} (${id})`
                  )}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="bg-white border border-harbor-petrol text-harbor-petrol px-4 py-2 rounded-lg font-medium hover:bg-harbor-petrol/5 transition-colors flex items-center gap-2"
                >
                  <MessageCircle className="w-4 h-4" /> {t('chat')}
                </a>
                <Link
                  href={`/${locale}/request/new?supplier=${id}`}
                  className="bg-harbor-petrol text-white px-4 py-2 rounded-lg font-medium hover:bg-harbor-petrol/90 transition-colors flex items-center gap-2"
                >
                  <Quote className="w-4 h-4" /> {t('requestQuote')}
                </Link>
              </div>
            </div>

            <div className="grid grid-cols-2 md:grid-cols-4 gap-4 py-6 border-t border-gray-100">
              <div>
                <p className="text-sm text-steel mb-1">{t('verification')}</p>
                <div className="flex items-center gap-1 text-verified-green font-medium text-sm">
                  <ShieldCheck className="w-5 h-5" />
                  {supplier?.verified_at
                    ? new Date(supplier.verified_at).toLocaleDateString(
                        isAr ? 'ar-EG' : 'en-US'
                      )
                    : t('audited')}
                </div>
              </div>
              <div>
                <p className="text-sm text-steel mb-1">{t('mainCategories')}</p>
                <p className="font-medium text-deep-tide text-sm">
                  {supplier?.categories?.length
                    ? supplier.categories.join(', ')
                    : 'Packaging, Industrial'}
                </p>
              </div>
              <div>
                <p className="text-sm text-steel mb-1">{t('moq')}</p>
                <p className="font-medium text-deep-tide font-mono text-sm">
                  {supplier?.min_order_value
                    ? `${country === 'EG' ? 'EGP' : '$'} ${Number(supplier.min_order_value).toLocaleString()}`
                    : isAr
                    ? 'حسب الطلب'
                    : 'On request'}
                </p>
              </div>
              <div>
                <p className="text-sm text-steel mb-1">{t('capacity')}</p>
                <p className="font-medium text-deep-tide text-sm">
                  {supplier?.production_capacity ||
                    (isAr ? 'حسب خط الإنتاج' : 'Per production schedule')}
                </p>
              </div>
            </div>
          </div>
        </section>

        {/* Reviews Section */}
        <section className="bg-white rounded-xl shadow-sm p-8 border border-gray-100">
          <div className="flex flex-col sm:flex-row justify-between items-start sm:items-center gap-4 mb-8">
            <div>
              <h2 className="text-2xl font-bold text-deep-tide mb-2">
                {t('verifiedReviews')}
              </h2>
              <p className="text-steel text-sm">{t('reviewsNotice')}</p>
            </div>
            <div className="flex items-center gap-4">
              <ReviewDialog
                orderId=""
                supplierId={supplier?.id || id}
                factoryName={displayName}
                locale={locale}
              />
              <div className="text-end">
                <div className="text-4xl font-bold text-deep-tide mb-1 font-mono">
                  {avgRating > 0 ? avgRating.toFixed(1) : '—'}
                  <span className="text-2xl text-gray-400">/5</span>
                </div>
                <div className="flex justify-end text-signal-yellow text-xl" dir="ltr">
                  {'★'.repeat(Math.round(avgRating || 0))}
                  {'☆'.repeat(5 - Math.round(avgRating || 0))}
                </div>
              </div>
            </div>
          </div>

          <div className="grid md:grid-cols-3 gap-6 mb-8 p-6 bg-gray-50 rounded-xl">
            {[
              { label: isAr ? 'الجودة' : 'Quality', score: avgQuality },
              { label: isAr ? 'التواصل' : 'Communication', score: avgComm },
              { label: isAr ? 'الالتزام بالمواعيد' : 'Delivery', score: avgDelivery },
            ].map((stat) => (
              <div key={stat.label}>
                <p className="text-sm text-steel mb-1">{stat.label}</p>
                <div className="flex items-center gap-2">
                  <div className="flex-1 h-2 bg-gray-200 rounded-full overflow-hidden">
                    <div
                      className="h-full bg-signal-yellow rounded-full"
                      style={{ width: `${Math.min(100, (stat.score / 5) * 100)}%` }}
                    />
                  </div>
                  <span className="font-medium text-deep-tide text-sm font-mono">
                    {stat.score > 0 ? stat.score.toFixed(1) : '—'}
                  </span>
                </div>
              </div>
            ))}
          </div>

          {reviews.length === 0 ? (
            <p className="text-sm text-steel text-center py-6">
              {isAr
                ? 'لا توجد تقييمات موثّقة بعد. تُضاف التقييمات تلقائياً فور إتمام أول صفقة مستلمة عبر المنصة.'
                : 'No verified reviews yet. Reviews appear once buyers complete and confirm real deliveries on Marsa.'}
            </p>
          ) : (
            <div className="space-y-6">
              {reviews.map(({ review, reviewerName }) => (
                <div
                  key={review.id}
                  className="border-b border-gray-100 pb-6 last:border-0"
                >
                  <div className="flex justify-between items-start mb-3">
                    <div>
                      <h3 className="font-semibold text-deep-tide">{reviewerName}</h3>
                      <div className="flex items-center gap-2 mt-1">
                        <div className="flex text-signal-yellow text-sm" dir="ltr">
                          {'★'.repeat(review.rating)}
                          {'☆'.repeat(5 - review.rating)}
                        </div>
                        <span className="text-xs text-steel">
                          {new Date(review.created_at).toLocaleDateString(
                            isAr ? 'ar-EG' : 'en-US'
                          )}
                        </span>
                      </div>
                    </div>
                    <div className="bg-verified-green/10 text-verified-green px-3 py-1 rounded-full text-xs font-medium flex items-center gap-1 border border-verified-green/20">
                      <ShieldCheck className="w-4 h-4" />{' '}
                      {isAr ? 'صفقة موثّقة' : 'Verified Deal'}
                    </div>
                  </div>
                  {(review.comment_ar || review.comment) && (
                    <p className="text-deep-tide text-sm" dir="auto">
                      <bdi>{isAr ? review.comment_ar || review.comment : review.comment || review.comment_ar}</bdi>
                    </p>
                  )}
                </div>
              ))}
            </div>
          )}
        </section>
      </div>
    </div>
  );
}
