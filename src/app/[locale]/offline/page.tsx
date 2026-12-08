import { setRequestLocale } from 'next-intl/server';
import Link from 'next/link';
import { WifiOff, MessageCircle } from 'lucide-react';
import { Card, CardContent } from '@/components/ui/card';
import { getWhatsAppUrl } from '@/lib/config';

export default async function OfflinePage({
  params,
}: {
  params: Promise<{ locale: string }>;
}) {
  const { locale } = await params;
  setRequestLocale(locale);
  const isAr = locale === 'ar';

  const whatsappUrl = getWhatsAppUrl(
    isAr
      ? 'مرحباً فريق مرسى، أحتاج لمتابعة طلب التوريد الخاص بي.'
      : 'Hello Marsa team, I need assistance with my sourcing order.'
  );

  return (
    <div className="min-h-[70vh] flex items-center justify-center px-4 py-12 bg-sea-mist">
      <Card className="max-w-md w-full bg-white shadow-sm border-[#D2DDDB]">
        <CardContent className="pt-8 pb-8 text-center space-y-5">
          <div className="w-14 h-14 rounded-full bg-[#E3EEED] text-[#0F4C5C] flex items-center justify-center mx-auto">
            <WifiOff className="w-7 h-7" />
          </div>

          <div className="space-y-2">
            <h1 className="text-2xl font-bold font-display text-[#0F4C5C]">
              {isAr ? 'لا يوجد اتصال بالإنترنت حالياً' : 'You Are Currently Offline'}
            </h1>
            <p className="text-sm text-steel leading-relaxed">
              {isAr
                ? 'تحقق من اتصالك بالشبكة ثم أعد تحميل الصفحة. جميع بيانات صفقاتك محفوظة بأمان على خوادم مرسى.'
                : 'Please check your mobile or Wi-Fi connection and retry. All your deals and escrow records remain safely synced on Marsa.'}
            </p>
          </div>

          <div className="flex flex-col gap-2.5 pt-2">
            <Link
              href={`/${locale}`}
              className="inline-flex items-center justify-center bg-[#0F4C5C] hover:bg-[#0A2F38] text-white font-bold py-2.5 px-5 rounded-lg text-sm transition-colors"
            >
              {isAr ? 'إعادة المحاولة والعودة للرئيسية' : 'Retry & Return Home'}
            </Link>

            {whatsappUrl && (
              <a
                href={whatsappUrl}
                target="_blank"
                rel="noopener noreferrer"
                className="inline-flex items-center justify-center gap-2 bg-[#F2B01E] hover:bg-yellow-500 text-[#0A2F38] font-bold py-2.5 px-5 rounded-lg text-sm transition-colors"
              >
                <MessageCircle className="w-4 h-4" />
                {isAr ? 'التواصل الطارئ عبر واتساب مرسى' : 'Reach Marsa Operations on WhatsApp'}
              </a>
            )}
          </div>
        </CardContent>
      </Card>
    </div>
  );
}
