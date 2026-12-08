import { getTranslations, setRequestLocale } from 'next-intl/server';
import {
  FileText,
  Video,
  ClipboardCheck,
  Calendar as CalendarIcon,
  CheckCircle2,
  Clock,
} from 'lucide-react';
import { ScheduleTourDialog } from '@/components/features/verification/schedule-tour-dialog';
import { VerificationUploaderSection } from '@/components/features/verification/verification-uploader-section';
import { getCurrentAuthContext, getSupplierPortalData } from '@/lib/database';

export default async function VerificationCenterPage({
  params,
}: {
  params: Promise<{ locale: string }>;
}) {
  const { locale } = await params;
  setRequestLocale(locale);
  const isAr = locale === 'ar';
  const t = await getTranslations('Verification');

  const auth = await getCurrentAuthContext();
  const data = auth ? await getSupplierPortalData(auth.userId) : null;
  const level = data?.supplier?.verification_level ?? 0;
  const videoRequests = (data?.verifications || []).filter(
    (v) => v.method === 'video_call'
  );

  return (
    <div className="min-h-screen bg-sea-mist p-6">
      <div className="max-w-4xl mx-auto space-y-8">
        <header>
          <h1 className="text-3xl font-bold text-deep-tide mb-2">{t('title')}</h1>
          <p className="text-steel">{t('subtitle')}</p>
        </header>

        <div className="grid gap-6">
          {/* Level 1 */}
          <section className="bg-white rounded-xl shadow-sm border border-verified-green p-6 relative overflow-hidden">
            <div className="absolute top-0 end-0 bg-verified-green text-white px-3 py-1 rounded-bl-lg text-sm font-medium flex items-center gap-1">
              {level >= 1 ? (
                <>
                  <CheckCircle2 className="w-4 h-4" /> {t('completed')}
                </>
              ) : (
                <>
                  <Clock className="w-4 h-4" /> {isAr ? 'مطلوب التفعيل' : 'Action Required'}
                </>
              )}
            </div>
            <div className="flex items-start gap-4">
              <div className="p-3 bg-verified-green/10 text-verified-green rounded-lg">
                <FileText className="w-6 h-6" />
              </div>
              <div className="flex-1">
                <h2 className="text-xl font-bold text-deep-tide mb-1">
                  {t('level1Title')}
                </h2>
                <p className="text-steel text-sm mb-4">{t('level1Desc')}</p>

                <VerificationUploaderSection
                  label={
                    isAr
                      ? 'رفع السجل التجاري والبطاقة الضريبية ورخصة المصنع:'
                      : 'Upload Commercial Register, Tax Card, or Business License:'
                  }
                  locale={locale}
                />
              </div>
            </div>
          </section>

          {/* Level 2 */}
          <section className="bg-white rounded-xl shadow-sm border border-signal-yellow p-6 relative overflow-hidden">
            <div className="absolute top-0 end-0 bg-signal-yellow text-deep-tide px-3 py-1 rounded-bl-lg text-sm font-medium flex items-center gap-1">
              {level >= 2 ? (
                <>
                  <CheckCircle2 className="w-4 h-4" /> {t('completed')}
                </>
              ) : (
                <>
                  <Clock className="w-4 h-4" />{' '}
                  {isAr ? 'في انتظار جولة الفيديو' : 'Pending Video Call'}
                </>
              )}
            </div>
            <div className="flex items-start gap-4">
              <div className="p-3 bg-signal-yellow/20 text-deep-tide rounded-lg">
                <Video className="w-6 h-6" />
              </div>
              <div className="flex-1">
                <h2 className="text-xl font-bold text-deep-tide mb-1">
                  {t('level2Title')}
                </h2>
                <p className="text-steel text-sm mb-4">{t('level2Desc')}</p>

                {videoRequests.length > 0 && (
                  <div className="mb-4 p-3 rounded-lg bg-[#E3EEED]/60 border border-[#D2DDDB] text-xs text-[#0F4C5C]">
                    <span className="font-bold">
                      {isAr ? 'آخر طلب جولة مسجل:' : 'Latest Scheduled Request:'}
                    </span>{' '}
                    {videoRequests[0].notes}
                  </div>
                )}

                <div className="border border-dashed border-gray-300 rounded-lg p-6 bg-gray-50 text-center">
                  <CalendarIcon className="w-8 h-8 text-gray-400 mx-auto mb-2" />
                  <p className="text-sm font-medium text-deep-tide mb-4">
                    {t('scheduleCall')}
                  </p>
                  <ScheduleTourDialog locale={locale} />
                </div>
              </div>
            </div>
          </section>

          {/* Level 3 */}
          <section className="bg-white rounded-xl shadow-sm border border-gray-200 p-6">
            <div className="flex items-start gap-4">
              <div className="p-3 bg-gray-100 text-gray-500 rounded-lg">
                <ClipboardCheck className="w-6 h-6" />
              </div>
              <div className="flex-1">
                <h2 className="text-xl font-bold text-deep-tide mb-1">
                  {t('level3Title')}
                </h2>
                <p className="text-steel text-sm mb-4">{t('level3Desc')}</p>

                <VerificationUploaderSection
                  label={
                    isAr
                      ? 'رفع تقرير الفحص الميداني المعتمد (SGS / TÜV / Intertek):'
                      : 'Upload Third-Party On-Site Audit Report (SGS / TÜV / Intertek):'
                  }
                  description={
                    isAr
                      ? 'يجب أن يكون التقرير صادراً خلال آخر 12 شهراً بصيغة PDF'
                      : 'Report must be issued within the last 12 months in PDF format'
                  }
                  documentType="inspection_report"
                  locale={locale}
                />
              </div>
            </div>
          </section>
        </div>
      </div>
    </div>
  );
}
