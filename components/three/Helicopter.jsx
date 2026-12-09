'use client'

import { useMemo, useRef } from 'react'
import { useFrame } from '@react-three/fiber'
import * as THREE from 'three'

/*
  A light executive helicopter, nose along local +x, skids resting on y = 0, about 1.1 units
  long. The body is a lathe-turned shell (so it is smooth and rounded), with a tinted canopy,
  an engine fairing, a tapered tail boom with fin, stabiliser and tail rotor, and tubular
  skids with upturned toes. `st.current.rpm` (0…32) drives the rotors: as they speed up the
  blades fade into a translucent blur disc, as on a real rotor.
*/

const BODY = '#f3f3f1'
const TRIM = '#1d2f55'
const GOLD = '#c9a54a'

function useGeometries() {
  return useMemo(() => {
    // fuselage profile from nose (y = 0.42) to tail (y = −0.3): radius at each station
    const prof = [
      [0.0, 0.43],
      [0.05, 0.42],
      [0.1, 0.39],
      [0.14, 0.33],
      [0.165, 0.24],
      [0.175, 0.12],
      [0.172, 0.0],
      [0.16, -0.12],
      [0.12, -0.22],
      [0.07, -0.29],
      [0.0, -0.31],
    ].map(([r, y]) => new THREE.Vector2(r, y))
    const body = new THREE.LatheGeometry(prof, 32)
    body.rotateZ(-Math.PI / 2)
    body.scale(1, 0.9, 0.82)

    // canopy: the front-upper part of the same shape, slightly larger, in tinted glass
    const canopy = new THREE.LatheGeometry(
      prof.slice(0, 6).map((v) => new THREE.Vector2(v.x * 1.03 + 0.003, v.y)),
      32,
      Math.PI * 1.12, // centred on the top of the body once it's turned nose-forward
      Math.PI * 0.76
    )
    canopy.rotateZ(-Math.PI / 2)
    canopy.scale(1, 0.9, 0.82)

    // tail boom: a long taper
    const boom = new THREE.CylinderGeometry(0.022, 0.055, 0.66, 14)
    boom.rotateZ(Math.PI / 2)

    // swept vertical fin
    const fin = new THREE.Shape()
    fin.moveTo(0, 0)
    fin.lineTo(0.1, 0)
    fin.lineTo(0.02, 0.19)
    fin.lineTo(-0.06, 0.2)
    fin.lineTo(-0.02, 0.04)
    fin.lineTo(0, 0)
    const finGeo = new THREE.ExtrudeGeometry(fin, { depth: 0.012, bevelEnabled: false })
    finGeo.translate(0, 0, -0.006)

    // skid tubes with upturned toes, and curved cross tubes
    const skid = (z) =>
      new THREE.TubeGeometry(
        new THREE.CatmullRomCurve3([
          new THREE.Vector3(-0.3, 0.012, z),
          new THREE.Vector3(0.22, 0.012, z),
          new THREE.Vector3(0.3, 0.03, z),
          new THREE.Vector3(0.33, 0.065, z),
        ]),
        24,
        0.011,
        8
      )
    const cross = (x) =>
      new THREE.TubeGeometry(
        new THREE.CatmullRomCurve3([
          new THREE.Vector3(x, 0.012, -0.17),
          new THREE.Vector3(x, 0.09, -0.12),
          new THREE.Vector3(x, 0.12, 0),
          new THREE.Vector3(x, 0.09, 0.12),
          new THREE.Vector3(x, 0.012, 0.17),
        ]),
        20,
        0.009,
        6
      )

    // a rotor blade: thin, tapering towards the tip
    const blade = new THREE.BoxGeometry(0.62, 0.006, 0.042)
    const pos = blade.attributes.position
    for (let i = 0; i < pos.count; i++) {
      const x = pos.getX(i)
      if (x > 0) pos.setZ(i, pos.getZ(i) * 0.7)
    }
    blade.translate(0.33, 0, 0)

    return { body, canopy, boom, fin: finGeo, skids: [skid(-0.17), skid(0.17)], cross: [cross(-0.13), cross(0.12)], blade }
  }, [])
}

export default function Helicopter({ st, night }) {
  const g = useGeometries()
  const rotor = useRef()
  const blades = useRef()
  const disc = useRef()
  const tail = useRef()
  const tailDisc = useRef()
  const strobe = useRef()
  const beacon = useRef()
  const beam = useRef()
  const mats = useMemo(
    () => ({
      body: new THREE.MeshStandardMaterial({ color: BODY, roughness: 0.25, metalness: 0.25, envMapIntensity: 1.2 }),
      gold: new THREE.MeshStandardMaterial({ color: GOLD, roughness: 0.3, metalness: 0.8 }),
      trim: new THREE.MeshStandardMaterial({ color: TRIM, roughness: 0.3, metalness: 0.4 }),
      glass: new THREE.MeshStandardMaterial({ color: '#0f1720', roughness: 0.04, metalness: 0.9, envMapIntensity: 2, transparent: true, opacity: 0.92 }),
      metal: new THREE.MeshStandardMaterial({ color: '#2b2e33', roughness: 0.35, metalness: 0.75 }),
      skid: new THREE.MeshStandardMaterial({ color: '#b9bcc2', roughness: 0.3, metalness: 0.85 }),
      blade: new THREE.MeshStandardMaterial({ color: '#25282d', roughness: 0.5, metalness: 0.3, transparent: true }),
      blur: new THREE.MeshBasicMaterial({ color: '#2a2d33', transparent: true, opacity: 0, depthWrite: false, side: THREE.DoubleSide }),
    }),
    []
  )
  useFrame(({ clock }, delta) => {
    const dt = Math.min(delta, 0.1)
    const rpm = st.current.rpm
    const k = Math.min(1, rpm / 32)
    if (rotor.current) rotor.current.rotation.y += rpm * dt
    if (tail.current) tail.current.rotation.z += rpm * 1.7 * dt
    // blades fade into a blur disc as they speed up; they droop a little when slow
    mats.blade.opacity = 1 - k * 0.8
    mats.blur.opacity = k * 0.28
    // at rest the blades droop under their own weight; spinning, they cone upwards with the load
    const cone = -0.05 * (1 - k) + 0.03 * k * (st.current.load ?? 1)
    if (blades.current) blades.current.children.forEach((b) => (b.rotation.z = THREE.MathUtils.lerp(b.rotation.z, cone, 1 - Math.exp(-dt * 6))))
    if (beam.current) beam.current.visible = rpm > 4 && (st.current.airborne ?? false)
    if (disc.current) disc.current.visible = k > 0.05
    if (tailDisc.current) tailDisc.current.visible = k > 0.05
    const t = clock.elapsedTime
    if (strobe.current) strobe.current.visible = (t * 1.3) % 1 < 0.08
    if (beacon.current) beacon.current.visible = rpm > 1 && (t * 1.1 + 0.5) % 1 < 0.15
  })
  return (
    <group>
      {/* skids */}
      {g.skids.map((geo, i) => (
        <mesh key={i} geometry={geo} material={mats.skid} castShadow />
      ))}
      {g.cross.map((geo, i) => (
        <mesh key={`c${i}`} geometry={geo} material={mats.skid} castShadow />
      ))}
      <group position={[0, 0.27, 0]}>
        {/* fuselage, canopy and a gold cheat line */}
        <mesh geometry={g.body} material={mats.body} castShadow receiveShadow />
        <mesh geometry={g.canopy} material={mats.glass} />
        {/* navy lower body with a thin gold line above it */}
        <mesh position={[0.0, -0.06, 0]} scale={[0.36, 0.075, 0.142]}>
          <sphereGeometry args={[1, 28, 10]} />
          <primitive object={mats.trim} attach="material" />
        </mesh>
        <mesh position={[0.0, -0.015, 0]} scale={[0.34, 0.006, 0.143]}>
          <sphereGeometry args={[1, 28, 4]} />
          <primitive object={mats.gold} attach="material" />
        </mesh>
        {/* cabin side windows */}
        {[-1, 1].map((s) => (
          <mesh key={s} position={[-0.04, 0.035, s * 0.135]} rotation-y={s > 0 ? 0 : Math.PI} scale={[0.09, 0.055, 1]}>
            <circleGeometry args={[1, 20]} />
            <primitive object={mats.glass} attach="material" />
          </mesh>
        ))}
        {/* engine fairing and exhaust */}
        <mesh position={[-0.08, 0.15, 0]} scale={[0.17, 0.055, 0.08]} castShadow>
          <sphereGeometry args={[1, 20, 12]} />
          <primitive object={mats.body} attach="material" />
        </mesh>
        <mesh position={[-0.22, 0.15, 0]} rotation-z={Math.PI / 2 - 0.3}>
          <cylinderGeometry args={[0.022, 0.026, 0.05, 12]} />
          <primitive object={mats.metal} attach="material" />
        </mesh>
        {/* tail boom, fin, stabiliser with end plates */}
        <mesh geometry={g.boom} material={mats.body} position={[-0.56, 0.05, 0]} castShadow />
        <mesh geometry={g.fin} material={mats.trim} position={[-0.88, 0.05, 0]} castShadow />
        <mesh position={[-0.8, 0.06, 0]} castShadow>
          <boxGeometry args={[0.07, 0.008, 0.24]} />
          <primitive object={mats.body} attach="material" />
        </mesh>
        {[-0.12, 0.12].map((z) => (
          <mesh key={z} position={[-0.8, 0.075, z]}>
            <boxGeometry args={[0.06, 0.04, 0.006]} />
            <primitive object={mats.trim} attach="material" />
          </mesh>
        ))}
        {/* tail rotor on the left of the fin */}
        <group position={[-0.9, 0.17, 0.022]}>
          <group ref={tail}>
            {[0, Math.PI / 2].map((a) => (
              <mesh key={a} rotation-z={a} material={mats.blade}>
                <boxGeometry args={[0.15, 0.014, 0.004]} />
              </mesh>
            ))}
          </group>
          <mesh ref={tailDisc} material={mats.blur}>
            <circleGeometry args={[0.075, 20]} />
          </mesh>
        </group>
        {/* mast, hub and the main rotor */}
        <mesh position={[0, 0.2, 0]}>
          <cylinderGeometry args={[0.014, 0.02, 0.07, 10]} />
          <primitive object={mats.metal} attach="material" />
        </mesh>
        <group ref={rotor} position={[0, 0.24, 0]}>
          <mesh>
            <cylinderGeometry args={[0.035, 0.035, 0.02, 12]} />
            <primitive object={mats.metal} attach="material" />
          </mesh>
          <group ref={blades}>
            {[0, 1, 2, 3].map((i) => (
              <group key={i} rotation-y={(i * Math.PI) / 2}>
                <mesh geometry={g.blade} material={mats.blade} castShadow />
              </group>
            ))}
          </group>
        </group>
        <mesh ref={disc} position={[0, 0.24, 0]} rotation-x={-Math.PI / 2} material={mats.blur}>
          <ringGeometry args={[0.05, 0.66, 48]} />
        </mesh>
        {/* lights: green right, red left, a white tail strobe and a red beacon on top */}
        <mesh position={[0.02, -0.06, 0.15]}>
          <sphereGeometry args={[0.012, 6, 4]} />
          <meshBasicMaterial color="#38ff6a" toneMapped={false} />
        </mesh>
        <mesh position={[0.02, -0.06, -0.15]}>
          <sphereGeometry args={[0.012, 6, 4]} />
          <meshBasicMaterial color="#ff3a3a" toneMapped={false} />
        </mesh>
        <mesh ref={strobe} position={[-0.92, 0.26, 0]}>
          <sphereGeometry args={[0.018, 6, 4]} />
          <meshBasicMaterial color="#ffffff" toneMapped={false} />
        </mesh>
        <mesh ref={beacon} position={[-0.12, 0.21, 0]}>
          <sphereGeometry args={[0.014, 6, 4]} />
          <meshBasicMaterial color="#ff2a20" toneMapped={false} />
        </mesh>
        {/* landing light under the nose, and its beam, at night */}
        {night && (
          <>
            <mesh position={[0.3, -0.11, 0]}>
              <sphereGeometry args={[0.014, 6, 4]} />
              <meshBasicMaterial color="#fff7e0" toneMapped={false} />
            </mesh>
            <mesh ref={beam} position={[0.55, -0.42, 0]} rotation-z={-0.75 + Math.PI}>
              <coneGeometry args={[0.16, 0.75, 20, 1, true]} />
              <meshBasicMaterial color="#fff1cc" transparent opacity={0.1} depthWrite={false} blending={THREE.AdditiveBlending} side={THREE.DoubleSide} toneMapped={false} />
            </mesh>
          </>
        )}
      </group>
    </group>
  )
}
