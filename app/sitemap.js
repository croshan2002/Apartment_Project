import { SITE_URL, LAST_UPDATED } from '@/lib/content'

export default function sitemap() {
  return [
    {
      url: `${SITE_URL}/`,
      lastModified: new Date(LAST_UPDATED),
      changeFrequency: 'monthly',
      priority: 1,
    },
    {
      url: `${SITE_URL}/llms.txt`,
      lastModified: new Date(LAST_UPDATED),
      changeFrequency: 'monthly',
      priority: 0.3,
    },
  ]
}
