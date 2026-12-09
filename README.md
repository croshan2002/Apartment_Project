# Parkline Residences: apartment project site (Day 17)

A sales page for a fictional 18-storey tower in Thane West, Mumbai, built with **Next.js 16** (App Router), React Three Fiber, Motion, GSAP + Lenis.

## Run it

```bash
npm install
npm run dev        # http://localhost:3000
npm run build && npm start
```

Set your real domain so canonical URLs, the sitemap, OG tags and JSON-LD use it:

```bash
NEXT_PUBLIC_SITE_URL=https://your-domain.com
```

## What's on the page

- **The tower**: an evening view of the block: floor-to-ceiling glass glowing warm from the flats, glass-railed balconies framed by beige stone pilasters with LED light lines, a lit lobby and crown, a forecourt with a fountain, gate and name board, palms, street lamps, cars driving past and a lit city skyline behind. Each flat's balcony has a light strip in its availability colour (green available, amber on hold, grey sold), and flats that don't match the filters go dark. One floor's facade is built once and merged into a few geometries (one per material), then reused by all 18 floors, so it stays cheap to draw.
- **Rooftop**: the **🏊 Rooftop pool & helipad** button closes in on the roof: a lit pool with shimmering water, a timber deck with loungers and umbrellas, and a helipad. A helicopter spins up, takes off, circles the tower and lands again, on its own every so often or straight away with **🚁 Fly the helicopter**.
  - **Hover a floor** and it slides out like a drawer.
  - **Click a floor** (or pick one from the list) and the floors above lift away while the camera turns from the isometric view to a straight-down plan. The flats flatten into a floor plan with walls and room partitions, and each flat gets a label with its number, type and price.
  - Tap a flat on the plan or in the list for its price, facing and status, then call to reserve it.
- **Visualize V2, walk inside a flat**: choosing a flat (on the plan, its label or in the list) opens a first-person 3D walk-through of that 2 BHK or 3 BHK. Picking 2 BHK or 3 BHK in the filter also offers a walk-through of a sample flat of that type.
  - Walk with the arrow buttons at the bottom right (tap for one step, hold to keep going), W A S D / arrow keys, or by clicking the floor; drag to look around.
  - Jump to any room from the room buttons or the mini plan; doors on the way open by themselves.
  - Click doors, wardrobes, kitchen cabinets, the TV cabinet and the shoe cupboard to open them, open the fridge (its light comes on) and switch the TV on.
  - **Colours**: paint the walls of the room you're in or the whole home (12 shades or any colour), and pick the sofa fabric, each bed cover, the wardrobe and kitchen cabinet finish (including oak and walnut) and the floor (tiles + wood, oak, walnut, marble, grey tiles).
  - **Lights**: day or night, a switch for every room's ceiling light (or click the light itself), all on / all off.
  - Real shadows from the light in the room you're in, soft contact shadows (ambient occlusion), daylight through the windows, textured floors, fabrics and wood, curtains, skirting and wall art. The ✨ HD button adds ambient occlusion (off by default for speed); only three lights are live at a time and the picture sharpens or drops back to 1× resolution with the frame rate.
  - Esc or Close returns to the floor plan.
  - Use the arrows to move a floor up or down, or **Back to the tower** to return.
- **Filters**: 2 BHK / 3 BHK, a budget slider and "only available". Flats that don't match fade out on the tower and on the plans, and the count updates.
- **Two kinds of home** with carpet areas and price ranges, a **payment plan**, location with distances, amenities, FAQ and footer.
- **Dark/light theme**: the model, the availability colours and the plan follow it.
- If WebGL fails, the filters, floor list and flat details all still work.

## Techniques new on this day

| Technique | Where |
| --- | --- |
| Isometric ↔ top-down camera morph: slerp between two orthographic orientations, with target and zoom eased together | `Rig` in `components/three/Scene.jsx` |
| 3D → 2D: flat volumes flatten into floor fills, and wall and partition lines fade in as the camera reaches plan view | `Unit` |
| Drawer floors on hover; floors above the chosen one (and the roof) lift and hide | `Floor`, `Podium` |
| Data-driven colouring from one availability table, shared by the 3D model, the lists and the JSON-LD | `lib/content.js` |
| HTML flat labels projected onto the plan every frame | `Rig`, `components/sections/Explorer.jsx` |
| Procedural canvas textures (wood, marble, tiles, fabric, window views, paintings), per-room wall materials, a single moving shadow-casting light with on-demand shadow updates, N8AO | `components/three/textures.js`, `components/three/Interior.jsx` |
| First-person walk-through: data-driven layouts, wall/furniture colliders, room-to-room routing through doorways, hinged doors and a canvas-texture TV | `lib/interiors.js`, `components/three/Interior.jsx` |

## SEO / AEO / GEO

| Item | Where |
| --- | --- |
| Server-rendered text (summary, home types, prices, payment plan, distances, amenities, FAQ) | App Router; only the canvas is client-only |
| Metadata, canonical, Open Graph, Twitter, generated OG image | `app/layout.jsx`, `app/opengraph-image.jsx` |
| JSON-LD: ApartmentComplex (units, available units, amenities, Apartment types), RealEstateListing with AggregateOffers per type, HowTo (payment plan), RealEstateAgent, WebSite, WebPage, FAQPage | `app/page.jsx` |
| `robots.txt` (AI crawlers allowed), `sitemap.xml`, `/llms.txt` | `app/robots.js`, `app/sitemap.js`, `app/llms.txt/route.js` |
| Answer-first FAQ, tables, `<address>`, "last updated" date | components |
| Every fact in one file | `lib/content.js` |

Parkline Residences and Kalpa Developers are fictional; the address, prices, availability and RERA number are demo content.
