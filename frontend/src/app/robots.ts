import { MetadataRoute } from 'next';

export default function robots(): MetadataRoute.Robots {
  return {
    rules: [
      {
        userAgent: '*',
        allow: '/',
        // Rutas privadas de la app: sin valor SEO, no indexar
        disallow: [
          '/dashboard',
          '/pos',
          '/orders',
          '/washer',
          '/cash',
          '/finance',
          '/services',
          '/clients',
          '/inventory',
          '/purchases',
          '/suppliers',
          '/users',
          '/settings',
          '/platform',
          '/parking',
          '/shop',
          '/time',
          '/api/',
        ],
      },
    ],
    sitemap: 'https://lavio.site/sitemap.xml',
    host: 'https://lavio.site',
  };
}
