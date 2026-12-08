import type { MetadataRoute } from 'next';

export default function manifest(): MetadataRoute.Manifest {
  return {
    id: '/',
    name: 'مرسى | Marsa — من الطلب إلى المرسى',
    short_name: 'Marsa مرسى',
    description:
      'منصة B2B لإدارة صفقات التوريد والاستيراد من مصانع مصر والصين من الطلب حتى الوصول إلى مخزنك',
    start_url: '/ar',
    display: 'standalone',
    background_color: '#F3F7F6',
    theme_color: '#0F4C5C',
    dir: 'rtl',
    lang: 'ar',
    categories: ['business', 'finance'],
    shortcuts: [
      {
        name: 'ابعت طلب شراء',
        short_name: 'طلب شراء',
        url: '/ar/request/new',
      },
      {
        name: 'حاسبة الجمارك والتكلفة',
        short_name: 'حاسبة الجمارك',
        url: '/ar/calculator',
      },
      {
        name: 'دليل المصانع الموثّقة',
        short_name: 'المصانع',
        url: '/ar/suppliers',
      },
    ],
    icons: [
      {
        src: '/icon',
        sizes: '192x192',
        type: 'image/png',
      },
      {
        src: '/icon',
        sizes: '512x512',
        type: 'image/png',
      },
    ],
  };
}
