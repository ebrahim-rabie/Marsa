import { getTranslations, setRequestLocale } from 'next-intl/server';
import Link from 'next/link';
import { CheckCircle, MapPin, Package, Calendar, ArrowRight } from 'lucide-react';
import { QuoteSubmissionDialog } from '@/components/features/quotes/quote-submission-dialog';
import { SupplierChatButton } from '@/components/features/supplier-portal/supplier-portal-chat-button';
import { VerificationBadge } from '@/components/ui/verification-badge';
import { EmptyState } from '@/components/ui/empty-state';
import { SignedFileLink } from '@/components/features/documents/signed-file-link';
import { getCurrentAuthContext, getSupplierPortalData } from '@/lib/database';
import { getDealStageMeta } from '@/lib/constants';

export default async function SupplierPortalPage({
  params,
}: {
  params: Promise<{ locale: string }>;
}) {
  const { locale } = await params;
  setRequestLocale(locale);
  const isAr = locale === 'ar';
  const t = await getTranslations('SupplierPortal');

  const auth = await getCurrentAuthContext();
  const data = auth
    ? await getSupplierPortalData(auth.userId)
    : {
        supplier: null,
        company: null,
        verifications: [],
        matchingRfqs: [],
        activeOrders: [],
      };

  const companyName =
    (isAr ? data.company?.name_ar || data.company?.name : data.company?.name) ||
    (isAr ? 'ملف المصنع' : 'Factory Profile');
  const country = data.company?.country === 'EG' ? 'EG' : 'CN';
  const location = data.company?.city
    ? `${data.company.city}, ${country}`
    : country === 'EG'
    ? 'Egypt'
    : 'China';
  const verificationLevel = Math.min(
    3,
    Math.max(0, data.supplier?.verification_level ?? 0)
  ) as 0 | 1 | 2 | 3;

  return (
    <div className="min-h-screen bg-sea-mist p-6">
      <div className="max-w-7xl mx-auto space-y-8">
        {/* Top Supplier Profile Header */}
        <section className="bg-white rounded-xl shadow-sm p-6 border border-gray-100 flex flex-col md:flex-row justify-between items-start md:items-center gap-4">
          <div className="flex items-start gap-4">
            <div className="w-16 h-16 bg-gray-100 rounded-lg flex items-center justify-center text-2xl">
              🏭
            </div>
            <div>
              <h1 className="text-2xl font-bold text-deep-tide flex items-center gap-2">
                {companyName}
                <span className="text-xl">{country === 'EG' ? '🇪🇬' : '🇨🇳'}</span>
              </h1>
              <p className="text-steel flex items-center gap-1 text-sm mt-1">
                <MapPin className="w-4 h-4" /> {location}
              </p>
              <div className="mt-2">
                <VerificationBadge
                  level={verificationLevel}
                  locale={locale as 'ar' | 'en'}
                />
              </div>
            </div>
          </div>
          <div className="flex-shrink-0">
            <Link
              href={`/${locale}/supplier-portal/verification`}
              className="inline-flex items-center gap-2 bg-signal-yellow text-deep-tide px-4 py-2 rounded-lg font-medium hover:bg-signal-yellow/90 transition-colors"
            >
              {t('upgradeLevel3')}
            </Link>
          </div>
        </section>

        <div className="grid md:grid-cols-2 gap-8">
          {/* Matching Buy Requests (RFQs) Feed */}
          <section className="bg-white rounded-xl shadow-sm p-6 border border-gray-100">
            <h2 className="text-xl font-bold text-deep-tide mb-4 flex items-center gap-2">
              <Package className="w-5 h-5 text-harbor-petrol" />
              {t('rfqs')}
            </h2>

            {data.matchingRfqs.length === 0 ? (
              <EmptyState
                title={isAr ? 'لا توجد طلبات مفتوحة حالياً' : 'No Open RFQs Right Now'}
                description={
                  isAr
                    ? 'تظهر هنا طلبات الشراء المنشورة والمطابقة لفئة مصنعك فور مراجعتها من فريق مرسى.'
                    : 'Published buyer RFQs matching your factory categories appear here as soon as Marsa ops triages them.'
                }
              />
            ) : (
              <div className="space-y-4">
                {data.matchingRfqs.map((rfq) => (
                  <div
                    key={rfq.id}
                    className="border border-gray-100 rounded-lg p-4 hover:border-harbor-petrol/30 transition-colors bg-white"
                  >
                    <div className="flex justify-between items-start mb-2 gap-2">
                      <h3 className="font-semibold text-deep-tide">{rfq.product_name}</h3>
                      <span className="bg-gray-100 text-steel text-xs px-2 py-1 rounded font-mono shrink-0">
                        {rfq.request_number || 'RFQ'}
                      </span>
                    </div>
                    <div className="text-sm text-steel space-y-1 mb-4">
                      <p>
                        <bdi className="font-mono font-semibold">
                          {rfq.quantity.toLocaleString()}
                        </bdi>{' '}
                        {rfq.unit || (isAr ? 'وحدة' : 'units')}
                        {rfq.delivery_date ? ` • ${rfq.delivery_date}` : ''}
                      </p>
                      <p>
                        {isAr ? 'القسم: ' : 'Category: '}
                        {rfq.category || 'General'}
                      </p>
                      {rfq.attachments && rfq.attachments.length > 0 && (
                        <div className="flex flex-wrap gap-1.5 pt-2">
                          {rfq.attachments.map((attRef, idx) => (
                            <SignedFileLink
                              key={attRef}
                              storageRef={attRef}
                              label={isAr ? `مرفق #${idx + 1}` : `Attachment #${idx + 1}`}
                              locale={locale}
                            />
                          ))}
                        </div>
                      )}
                    </div>
                    <QuoteSubmissionDialog
                      buyRequestId={rfq.id}
                      rfqTitle={rfq.product_name}
                      rfqQuantity={rfq.quantity.toLocaleString()}
                      rfqQuantityNumber={rfq.quantity}
                      destination={isAr ? 'مصر 🇪🇬' : 'Egypt 🇪🇬'}
                      locale={locale}
                    />
                  </div>
                ))}
              </div>
            )}
          </section>

          {/* Active Orders Section */}
          <section className="bg-white rounded-xl shadow-sm p-6 border border-gray-100">
            <h2 className="text-xl font-bold text-deep-tide mb-4 flex items-center gap-2">
              <Calendar className="w-5 h-5 text-harbor-petrol" />
              {t('activeOrders')}
            </h2>

            {data.activeOrders.length === 0 ? (
              <EmptyState
                title={isAr ? 'لا توجد أوردرات نشطة بعد' : 'No Active Orders Yet'}
                description={
                  isAr
                    ? 'بمجرد قبول أحد عروض أسعارك، يظهر الأوردر هنا مع الشات المترجم وتأكيد الدفعة المقدمة.'
                    : 'Once a buyer accepts one of your quotes, the contracted order will appear here with translated chat and escrow updates.'
                }
              />
            ) : (
              <div className="space-y-4">
                {data.activeOrders.map(({ order, productName, buyerName }) => {
                  const stageMeta = getDealStageMeta(order.current_stage);
                  const orderNum = order.order_number || order.id.slice(0, 8);
                  return (
                    <div key={order.id} className="border border-gray-100 rounded-lg p-4">
                      <div className="flex justify-between items-start mb-2 gap-2">
                        <h3 className="font-semibold text-deep-tide">
                          #{orderNum} - {productName}
                        </h3>
                        <span className="bg-signal-yellow/20 text-deep-tide text-xs px-2 py-1 rounded font-medium shrink-0">
                          {isAr ? stageMeta.shortAr : stageMeta.shortEn}
                        </span>
                      </div>
                      <div className="text-sm text-steel space-y-1 mb-4">
                        <p className="text-verified-green flex items-center gap-1">
                          <CheckCircle className="w-4 h-4" />
                          {order.deposit_paid
                            ? isAr
                              ? 'تم تأكيد المقدم (30%)'
                              : '30% Deposit Confirmed'
                            : isAr
                            ? 'في انتظار إيداع المقدم'
                            : 'Awaiting 30% Deposit'}
                        </p>
                        <p>
                          {isAr ? 'القيمة: ' : 'Value: '}
                          <span className="font-mono font-semibold">
                            {order.currency} {Number(order.total_value).toLocaleString()}
                          </span>
                        </p>
                      </div>
                      <div className="flex items-center justify-between gap-3 pt-2">
                        <SupplierChatButton
                          orderNumber={orderNum}
                          orderUuid={order.id}
                          buyerName={buyerName}
                          locale={locale}
                        />
                        <Link
                          href={`/${locale}/dashboard/orders/${orderNum}`}
                          className="text-harbor-petrol text-sm font-medium flex items-center gap-1 hover:underline w-fit"
                        >
                          {isAr ? 'التفاصيل' : 'View Details'}{' '}
                          <ArrowRight className="w-4 h-4 rtl:-scale-x-100" />
                        </Link>
                      </div>
                    </div>
                  );
                })}
              </div>
            )}
          </section>
        </div>
      </div>
    </div>
  );
}
