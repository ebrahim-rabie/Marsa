import type { MetadataRoute } from 'next';

export default function robots(): MetadataRoute.Robots {
  const baseUrl = process.env.NEXT_PUBLIC_APP_URL || 'https://marsa.trade';

  return {
    rules: [
      {
        userAgent: '*',
        allow: '/',
        disallow: ['/api/', '/*/admin', '/*/dashboard', '/*/supplier-portal'],
      },
    ],
    sitemap: `${baseUrl}/sitemap.xml`,
  };
}
