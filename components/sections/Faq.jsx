'use client'

import { useState } from 'react'
import { FAQ } from '@/lib/content'

// Answers are always in the HTML; CSS grid rows animate open and closed.
export default function Faq() {
  const [open, setOpen] = useState(0)
  return (
    <section id="faq" className="band" aria-labelledby="faq-title">
      <h2 id="faq-title" className="h2">
        Questions buyers ask us
      </h2>
      <div className="faq">
        {FAQ.map((f, i) => {
          const on = open === i
          return (
            <div key={f.q} className={`qa ${on ? 'on' : ''}`}>
              <h3>
                <button id={`q${i}`} aria-expanded={on} aria-controls={`a${i}`} onClick={() => setOpen(on ? -1 : i)}>
                  <span>{f.q}</span>
                  <span className="qa__mark" aria-hidden="true" />
                </button>
              </h3>
              <div id={`a${i}`} role="region" aria-labelledby={`q${i}`} className="qa__body">
                <div>
                  <p>{f.a}</p>
                </div>
              </div>
            </div>
          )
        })}
      </div>
    </section>
  )
}
