import { ImageResponse } from 'next/og'
import { PROJECT } from '@/lib/content'

export const alt = `${PROJECT.name}: 2 and 3 BHK flats in Thane West`
export const size = { width: 1200, height: 630 }
export const contentType = 'image/png'

export default function OpengraphImage() {
  const floors = Array.from({ length: 18 }, (_, i) => i)
  const col = (i, j) => ((i * 7 + j * 3) % 5 < 2 ? '#c9ccd1' : (i + j) % 7 === 0 ? '#e0a43a' : '#2e9e6a')
  return new ImageResponse(
    (
      <div style={{ width: '100%', height: '100%', display: 'flex', background: '#eef0f2', color: '#121417', fontFamily: 'Arial, sans-serif', padding: 64 }}>
        <div style={{ display: 'flex', flexDirection: 'column', justifyContent: 'space-between', width: 640 }}>
          <div style={{ fontSize: 30, fontWeight: 700, color: '#6b2d5c' }}>Parkline Residences, Thane West</div>
          <div style={{ display: 'flex', flexDirection: 'column' }}>
            <div style={{ fontSize: 76, fontWeight: 800, lineHeight: 1.02 }}>2 and 3 BHK flats from ₹1.33 crore</div>
            <div style={{ fontSize: 30, marginTop: 20, color: '#555' }}>18 floors, 72 homes, possession Dec 2028</div>
          </div>
        </div>
        <div style={{ display: 'flex', flexDirection: 'column-reverse', gap: 4, marginLeft: 'auto', justifyContent: 'flex-start' }}>
          {floors.map((i) => (
            <div key={i} style={{ display: 'flex', gap: 4 }}>
              {[0, 1, 2, 3].map((j) => (
                <div key={j} style={{ width: 64, height: 24, background: col(i, j), borderRadius: 3 }} />
              ))}
            </div>
          ))}
        </div>
      </div>
    ),
    size
  )
}
