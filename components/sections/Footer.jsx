import { PROJECT, LAST_UPDATED } from '@/lib/content'

export default function Footer() {
  const date = new Date(LAST_UPDATED).toLocaleDateString('en-IN', { day: 'numeric', month: 'long', year: 'numeric' })
  return (
    <footer className="footer">
      <p className="footer__mark">Parkline Residences</p>
      <p>
        Developed by {PROJECT.developerLegal}. {PROJECT.street}, {PROJECT.city}. Write to <a href={`mailto:${PROJECT.email}`}>{PROJECT.email}</a>
      </p>
      <p>
        Page last updated <time dateTime={LAST_UPDATED}>{date}</time>. Concept page for a fictional project, built with Next.js, React Three Fiber and GSAP.
      </p>
    </footer>
  )
}
