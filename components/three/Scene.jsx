'use client'

import { useEffect, useMemo, useRef } from 'react'
import { Canvas, useFrame, useThree } from '@react-three/fiber'
import { Environment, Lightformer } from '@react-three/drei'
import * as THREE from 'three'
import { PROJECT, UNITS, TYPES } from '@/lib/content'
import { prefersReducedMotion } from '@/lib/store'
import { crownGeometry, facadeGeometry, groundFloorGeometry, useFacadeMaterials } from './Facade'

const S = 0.25 // metres → world units on the floor plate
const FH = 0.46 // floor to floor
const BASE = 0.7 // podium height
export const floorY = (f) => BASE + (f - 1) * FH
const COLORS = {
  light: { available: '#2e9e6a', hold: '#e0a43a', sold: '#c9ccd1', off: '#e6e7ea', slab: '#f4f4f2', core: '#a7abb2', wall: '#1b1d22' },
  dark: { available: '#3fbf84', hold: '#f0b24a', sold: '#3b4049', off: '#25282e', slab: '#2b2f36', core: '#4a4f58', wall: '#e8eaee' },
}
// facade glass: reflective blue-grey, tinted by each flat's availability
const GLASS = {
  light: { base: '#9cc0d6', sold: '#a3b0ba', off: '#7d8b96', mix: 0.38 },
  dark: { base: '#2c3d4c', sold: '#3a434d', off: '#1f262d', mix: 0.5 },
}
const ease = (k, dt) => (prefersReducedMotion ? 1 : 1 - Math.exp(-dt * k))

/* room partitions inside a unit, as fractions of its box (drawn only in plan view) */
const PARTITIONS = {
  '3bhk': [
    ['v', 0.42, 0, 1],
    ['h', 0.5, 0.42, 1],
    ['v', 0.71, 0.5, 1],
    ['v', 0.71, 0, 0.5],
  ],
  '2bhk': [
    ['v', 0.45, 0, 1],
    ['h', 0.55, 0.45, 1],
  ],
}

function Unit({ home, theme, match, plan, selected, onPick }) {
  const box = useRef()
  const mat = useMemo(() => new THREE.MeshStandardMaterial({ roughness: 0.7, transparent: true }), [])
  const wallMat = useMemo(() => new THREE.MeshBasicMaterial({ transparent: true }), [])
  const target = useMemo(() => new THREE.Color(), [])
  const [x1, x2] = home.x
  const [z1, z2] = home.z
  const w = (x2 - x1) * S - 0.04
  const d = (z2 - z1) * S - 0.04
  const cx = ((x1 + x2) / 2) * S
  const cz = ((z1 + z2) / 2) * S
  const h = FH - 0.1
  const parts = PARTITIONS[home.type]

  useFrame((_, dt) => {
    const c = COLORS[theme]
    target.set(match ? c[home.status] : c.off)
    if (selected) target.offsetHSL(0, 0, theme === 'dark' ? 0.12 : -0.08)
    mat.color.lerp(target, ease(10, dt))
    mat.opacity = THREE.MathUtils.lerp(mat.opacity, match ? 1 : 0.55, ease(10, dt))
    // in plan view the box flattens to a floor colour and the walls stand up
    const sy = THREE.MathUtils.lerp(1, 0.1, plan.current)
    if (box.current) {
      box.current.scale.y = sy
      box.current.position.y = (h * sy) / 2
    }
    wallMat.color.set(c.wall)
    wallMat.opacity = plan.current
  })

  return (
    <group position={[cx, 0.03, cz]}>
      <mesh
        ref={box}
        material={mat}
        castShadow
        receiveShadow
        onClick={(e) => {
          if (plan.current < 0.5) return
          e.stopPropagation()
          onPick(home.id)
        }}
      >
        <boxGeometry args={[w, h, d]} />
      </mesh>
      {/* outline walls and partitions for the plan */}
      {[
        [0, -d / 2, w, 0.012],
        [0, d / 2, w, 0.012],
        [-w / 2, 0, 0.012, d],
        [w / 2, 0, 0.012, d],
      ].map(([px, pz, sw, sd], i) => (
        <mesh key={i} material={wallMat} position={[px, 0.06, pz]}>
          <boxGeometry args={[sw, 0.02, sd]} />
        </mesh>
      ))}
      {parts.map(([o, at, a, b], i) =>
        o === 'v' ? (
          <mesh key={`p${i}`} material={wallMat} position={[-w / 2 + at * w, 0.06, -d / 2 + ((a + b) / 2) * d]}>
            <boxGeometry args={[0.008, 0.02, (b - a) * d]} />
          </mesh>
        ) : (
          <mesh key={`p${i}`} material={wallMat} position={[-w / 2 + ((a + b) / 2) * w, 0.06, -d / 2 + at * d]}>
            <boxGeometry args={[(b - a) * w, 0.02, 0.008]} />
          </mesh>
        )
      )}
    </group>
  )
}

function Floor({ f, homes, theme, matches, hovered, setHovered, selectedFloor, onFloor, selectedHome, onPick, plan, facade, fmats }) {
  const g = useRef()
  const skin = useRef()
  const glass = useMemo(() => Object.fromEntries(['A', 'B', 'C', 'D'].map((k) => [k, new THREE.MeshStandardMaterial({ roughness: 0.12, metalness: 0.25, envMapIntensity: 1.6 })])), [])
  const tint = useMemo(() => new THREE.Color(), [])
  const byCode = useMemo(() => Object.fromEntries(homes.map((h) => [h.code, h])), [homes])
  const slabMat = useMemo(() => new THREE.MeshStandardMaterial({ roughness: 0.8, transparent: true }), [])
  const coreMat = useMemo(() => new THREE.MeshStandardMaterial({ roughness: 0.8, transparent: true }), [])
  const y0 = floorY(f)
  useFrame((_, dt) => {
    const o = g.current
    if (!o) return
    const c = COLORS[theme]
    slabMat.color.set(c.slab)
    coreMat.color.set(c.core)
    const isSel = selectedFloor === f
    const above = selectedFloor && f > selectedFloor
    // drawer: a hovered floor slides out; floors above the chosen one lift away and fade
    const x = !selectedFloor && hovered === f ? 1.1 : 0
    const y = y0 + (above ? 7 + (f - selectedFloor) * 0.25 : 0)
    o.position.x = THREE.MathUtils.lerp(o.position.x, x, ease(9, dt))
    o.position.y = THREE.MathUtils.lerp(o.position.y, y, ease(above ? 5 : 8, dt))
    const fade = above ? 0 : selectedFloor && !isSel ? 0.35 : 1
    slabMat.opacity = coreMat.opacity = THREE.MathUtils.lerp(slabMat.opacity, fade, ease(8, dt))
    // floors above the chosen one disappear once they have lifted clear
    o.visible = !(above && o.position.y > y0 + 2.5)
    // the outside of the chosen floor comes away so its plan shows
    if (skin.current) skin.current.visible = !(isSel && plan.current > 0.04)
    const gc = GLASS[theme]
    Object.entries(glass).forEach(([code, m]) => {
      const h = byCode[code]
      if (!h) return
      const ok = matches.has(h.id)
      if (!ok) tint.set(gc.off)
      else if (h.status === 'sold') tint.set(gc.sold)
      else tint.set(gc.base).lerp(new THREE.Color(c[h.status]), gc.mix)
      if (selectedHome === h.id) tint.offsetHSL(0, 0.1, 0.12)
      m.color.lerp(tint, ease(8, dt))
      m.emissive.copy(m.color).multiplyScalar(theme === 'dark' && ok && h.status !== 'sold' ? 0.35 : 0.04)
    })
  })
  return (
    <group
      ref={g}
      position={[0, y0, 0]}
      onPointerOver={(e) => {
        if (selectedFloor) return
        e.stopPropagation()
        setHovered(f)
        document.body.style.cursor = 'pointer'
      }}
      onPointerOut={() => {
        setHovered((h) => (h === f ? null : h))
        document.body.style.cursor = ''
      }}
      onClick={(e) => {
        if (selectedFloor) return
        e.stopPropagation()
        onFloor(f)
      }}
    >
      <mesh material={slabMat} position={[0, 0, 0]} receiveShadow castShadow>
        <boxGeometry args={[24 * S + 0.12, 0.06, 14 * S + 0.12]} />
      </mesh>
      <mesh material={coreMat} position={[0, (FH - 0.06) / 2, 4 * S]}>
        <boxGeometry args={[6 * S - 0.04, FH - 0.08, 6 * S - 0.04]} />
      </mesh>
      {homes.map((h) => (
        <Unit key={h.id} home={h} theme={theme} match={matches.has(h.id)} plan={plan} selected={selectedHome === h.id} onPick={onPick} />
      ))}
      {/* the building's outside: stone, a white-framed glass corner bay, balconies */}
      <group ref={skin}>
        <mesh geometry={facade.stone} material={fmats.stone} castShadow receiveShadow />
        <mesh geometry={facade.white} material={fmats.white} castShadow receiveShadow />
        <mesh geometry={facade.wood} material={fmats.wood} castShadow />
        <mesh geometry={facade.dark} material={fmats.dark} />
        <mesh geometry={facade.rail} material={fmats.rail} />
        {Object.entries(facade.glass).map(([k, geo]) => (
          <mesh key={k} geometry={geo} material={glass[k]} receiveShadow />
        ))}
        {f % 3 === 1 && (
          <mesh position={[3.2, 0.13, -1.45]} castShadow>
            <sphereGeometry args={[0.075, 10, 8]} />
            <meshStandardMaterial color="#5f8f4e" roughness={0.9} />
          </mesh>
        )}
        {f % 4 === 2 && (
          <mesh position={[3.2, 0.11, -0.55]} castShadow>
            <sphereGeometry args={[0.06, 10, 8]} />
            <meshStandardMaterial color="#4f7f40" roughness={0.9} />
          </mesh>
        )}
      </group>
    </group>
  )
}

/* camera: isometric ortho view of the tower ↔ straight-down plan of the chosen floor */
function Rig({ selectedFloor, plan, homes, labelRefs }) {
  const { camera, size } = useThree()
  const qIso = useMemo(() => {
    const c = new THREE.PerspectiveCamera()
    c.position.set(10, 8.5, 12)
    c.lookAt(0, 0, 0)
    return c.quaternion.clone()
  }, [])
  const qTop = useMemo(() => {
    const c = new THREE.PerspectiveCamera()
    c.position.set(0, 10, 0)
    c.up.set(0, 0, -1)
    c.lookAt(0, 0, 0)
    return c.quaternion.clone()
  }, [])
  const target = useMemo(() => new THREE.Vector3(0, 4, 0), [])
  const goal = useMemo(() => new THREE.Vector3(), [])
  const fwd = useMemo(() => new THREE.Vector3(), [])
  const v = useMemo(() => new THREE.Vector3(), [])
  const towerH = BASE + PROJECT.floors * FH

  useFrame((_, dt) => {
    const want = selectedFloor ? 1 : 0
    plan.current = THREE.MathUtils.lerp(plan.current, want, ease(3.2, dt))
    if (Math.abs(plan.current - want) < 0.002) plan.current = want
    const m = plan.current
    const narrow = size.width < 760
    goal.set(narrow ? 0 : -1.2 * (1 - m), selectedFloor ? floorY(selectedFloor) + 0.1 : towerH / 2, 0)
    if (!selectedFloor) goal.y = towerH / 2 - 0.3
    target.lerp(goal, ease(5, dt))
    camera.quaternion.slerpQuaternions(qIso, qTop, m)
    fwd.set(0, 0, -1).applyQuaternion(camera.quaternion)
    camera.position.copy(target).addScaledVector(fwd, -40)
    const zIso = Math.min(size.width / 12, size.height / (towerH * 1.35))
    const zPlan = Math.min(size.width / (24 * S * 1.15), size.height / (14 * S * 1.5))
    camera.zoom = THREE.MathUtils.lerp(zIso, zPlan, m * m)
    camera.updateProjectionMatrix()

    // unit labels follow their units on screen in plan view (no React renders)
    const el = labelRefs.current
    if (!el.wrap) return
    const W = el.wrap.clientWidth
    const H = el.wrap.clientHeight
    homes.forEach((h) => {
      const b = el[h.code]
      if (!b) return
      v.set((((h.x[0] + h.x[1]) / 2) * S), selectedFloor ? floorY(selectedFloor) + 0.1 : 0, ((h.z[0] + h.z[1]) / 2) * S).project(camera)
      b.style.transform = `translate(${((v.x + 1) / 2) * W}px, ${((1 - v.y) / 2) * H}px)`
      b.style.opacity = m > 0.7 ? String((m - 0.7) / 0.3) : '0'
      b.style.visibility = m > 0.7 ? 'visible' : 'hidden'
    })
  })
  return null
}

function Tree({ at, s = 1 }) {
  return (
    <group position={[at[0], 0, at[1]]} scale={s}>
      <mesh position={[0, 0.35, 0]} castShadow>
        <cylinderGeometry args={[0.04, 0.06, 0.7, 6]} />
        <meshStandardMaterial color="#5a4332" />
      </mesh>
      <mesh position={[0, 0.85, 0]} castShadow>
        <icosahedronGeometry args={[0.42, 1]} />
        <meshStandardMaterial color="#4f8a4a" roughness={0.9} flatShading />
      </mesh>
      <mesh position={[0.15, 1.15, 0.05]} castShadow>
        <icosahedronGeometry args={[0.28, 1]} />
        <meshStandardMaterial color="#5f9b55" roughness={0.9} flatShading />
      </mesh>
    </group>
  )
}

function Podium({ theme, open, fmats }) {
  const c = COLORS[theme]
  const towerH = BASE + PROJECT.floors * FH
  const roof = useRef()
  const ground = useMemo(() => groundFloorGeometry(BASE), [])
  const crown = useMemo(() => crownGeometry(), [])
  const shopMat = useMemo(() => new THREE.MeshStandardMaterial({ color: '#33414c', roughness: 0.1, metalness: 0.5, emissive: '#ffd9a0', emissiveIntensity: 0.12 }), [])
  useFrame((_, dt) => {
    if (!roof.current) return
    const y = towerH + 0.02 + (open ? 9 : 0)
    roof.current.position.y = THREE.MathUtils.lerp(roof.current.position.y, y, ease(5, dt))
    roof.current.visible = roof.current.position.y < towerH + 3
  })
  return (
    <group>
      {/* ground floor: stone piers, lit shopfronts and a white canopy */}
      <mesh geometry={ground.stone} material={fmats.stone} castShadow receiveShadow />
      <mesh geometry={ground.white} material={fmats.white} castShadow receiveShadow />
      <mesh geometry={ground.dark} material={fmats.dark} />
      <mesh geometry={ground.shop} material={shopMat} />
      {/* paved forecourt and street trees */}
      <mesh rotation-x={-Math.PI / 2} position={[0.6, -0.008, 0.6]} receiveShadow>
        <planeGeometry args={[9, 7]} />
        <meshStandardMaterial color={theme === 'dark' ? '#23262b' : '#d4d2cc'} roughness={0.95} />
      </mesh>
      <Tree at={[-3.9, 2.6]} s={1.1} />
      <Tree at={[4.3, 2.9]} s={0.9} />
      <Tree at={[4.4, -2.3]} s={1} />
      <Tree at={[-4.1, -1.6]} s={0.8} />
      {/* rooftop pool and pergola */}
      <group ref={roof} position={[0, towerH + 0.02, 0]}>
        <mesh receiveShadow>
          <boxGeometry args={[24 * S + 0.12, 0.06, 14 * S + 0.12]} />
          <meshStandardMaterial color={c.slab} roughness={0.8} />
        </mesh>
        <mesh geometry={crown.stone} material={fmats.stone} position={[0, 0.03, 0]} castShadow />
        <mesh geometry={crown.white} material={fmats.white} position={[0, 0.03, 0]} castShadow />
        <mesh position={[-0.9, 0.05, -0.3]}>
          <boxGeometry args={[3, 0.04, 1.2]} />
          <meshStandardMaterial color="#3fb3c9" roughness={0.1} />
        </mesh>
        <mesh position={[1.9, 0.35, 0.6]}>
          <boxGeometry args={[1.6, 0.04, 1.6]} />
          <meshStandardMaterial color={c.core} />
        </mesh>
      </group>
      {/* ground: a park to the north, lake to the north-east */}
      <mesh rotation={[-Math.PI / 2, 0, 0]} position={[0, -0.02, 0]} receiveShadow>
        <circleGeometry args={[11, 64]} />
        <meshStandardMaterial color={theme === 'dark' ? '#15181c' : '#dfe3dc'} roughness={1} />
      </mesh>
      <mesh rotation={[-Math.PI / 2, 0, 0]} position={[0, -0.01, -4.6]}>
        <planeGeometry args={[12, 3.6]} />
        <meshStandardMaterial color={theme === 'dark' ? '#1d3325' : '#b9d2b0'} roughness={1} />
      </mesh>
      <mesh rotation={[-Math.PI / 2, 0, 0]} position={[6.5, -0.005, -6.5]}>
        <circleGeometry args={[3.2, 40]} />
        <meshStandardMaterial color={theme === 'dark' ? '#173445' : '#9fc4d6'} roughness={0.2} />
      </mesh>
    </group>
  )
}

export default function Scene({ theme, homesByFloor, matches, hovered, setHovered, selectedFloor, onFloor, selectedHome, onPick, labelRefs, running }) {
  const plan = useRef(0)
  const facade = useMemo(() => facadeGeometry(), [])
  const fmats = useFacadeMaterials(theme)
  const selHomes = selectedFloor ? homesByFloor[selectedFloor] : UNITS
  return (
    <Canvas
      className="tower__canvas"
      orthographic
      shadows
      dpr={[1, 1.75]}
      camera={{ position: [10, 12, 12], zoom: 60, near: -100, far: 200 }}
      gl={{ alpha: true, antialias: true }}
      frameloop={running ? 'always' : 'never'}
      onPointerMissed={() => setHovered(null)}
    >
      <ambientLight intensity={theme === 'dark' ? 0.35 : 0.75} />
      <directionalLight position={[6, 14, 4]} intensity={theme === 'dark' ? 1.4 : 2.2} castShadow shadow-mapSize={[2048, 2048]} shadow-camera-left={-12} shadow-camera-right={12} shadow-camera-top={14} shadow-camera-bottom={-12} shadow-camera-far={60} />
      <Environment resolution={64}>
        <Lightformer form="rect" intensity={2} position={[0, 8, 4]} rotation-x={Math.PI / 2} scale={[10, 4, 1]} />
      </Environment>
      <Podium theme={theme} open={!!selectedFloor} fmats={fmats} />
      {Array.from({ length: PROJECT.floors }, (_, i) => i + 1).map((f) => (
        <Floor
          key={f}
          f={f}
          homes={homesByFloor[f]}
          theme={theme}
          matches={matches}
          hovered={hovered}
          setHovered={setHovered}
          selectedFloor={selectedFloor}
          onFloor={onFloor}
          selectedHome={selectedHome}
          onPick={onPick}
          plan={plan}
          facade={facade}
          fmats={fmats}
        />
      ))}
      <Rig selectedFloor={selectedFloor} plan={plan} homes={selHomes} labelRefs={labelRefs} />
    </Canvas>
  )
}

export { TYPES }
