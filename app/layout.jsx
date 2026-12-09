import '@fontsource-variable/schibsted-grotesk/wght.css'
import './globals.css'
import { SITE_URL, PROJECT } from '@/lib/content'

const title = `${PROJECT.name}: 2 and 3 BHK flats in Thane West from ₹1.33 crore`
const description =
  '18-storey tower near Upvan Lake, Thane West. 2 BHK (760 sq ft carpet) from ₹1.33 crore and 3 BHK (1,080 sq ft) from ₹1.89 crore. Live availability by floor, construction-linked payment plan, possession December 2028.'

export const metadata = {
  metadataBase: new URL(SITE_URL),
  title: { default: title, template: `%s | ${PROJECT.name}` },
  description,
  applicationName: PROJECT.name,
  keywords: ['2 BHK Thane West', '3 BHK Thane West', 'new project Thane', 'flats near Upvan Lake', 'under construction Thane'],
  alternates: { canonical: '/' },
  openGraph: { type: 'website', url: '/', siteName: PROJECT.name, title, description, locale: 'en_IN' },
  twitter: { card: 'summary_large_image', title, description },
  robots: { index: true, follow: true, googleBot: { index: true, follow: true, 'max-image-preview': 'large', 'max-snippet': -1 } },
  category: 'Real estate',
}

export const viewport = {
  themeColor: '#eef0f2',
}

// light by default; dark only once someone picks it with the toggle (the key changed when the
// default did, so an older saved choice doesn't override it)
const themeScript = `(function(){var t;try{t=localStorage.getItem('parkline-theme-v2')}catch(e){}
if(t!=='dark')t='light';
document.documentElement.dataset.theme=t;})()`

export default function RootLayout({ children }) {
  return (
    <html lang="en-IN" suppressHydrationWarning>
      <head>
        <script dangerouslySetInnerHTML={{ __html: themeScript }} />
      </head>
      <body>{children}</body>
    </html>
  )
}
