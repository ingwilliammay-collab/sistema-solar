import { useRef, useMemo, useEffect } from 'react'
import { useFrame } from '@react-three/fiber'
import * as THREE from 'three'
import Planet from './Planet'

// -------------------------------------------------------------
// Camera-screen basis in Xenara's local space.
// The focus camera sits along (0.8, 0.55, 0.8) from the planet, so
// E_F points from the planet towards the camera, E_R is screen-right
// and E_U is screen-up. Decorations are laid out with these so the
// composition is readable once the camera arrives.
// -------------------------------------------------------------
const E_F = new THREE.Vector3(0.8, 0.55, 0.8).normalize()
const E_R = new THREE.Vector3(0.70710678, 0, -0.70710678)
const E_U = new THREE.Vector3().crossVectors(E_R, E_F.clone().negate()).normalize()

// Direction on the visible hemisphere from screen-plane coordinates
// (a = right, b = up, both in planet radii)
function screenDir(a, b) {
  const c = Math.sqrt(Math.max(0, 1 - a * a - b * b))
  return new THREE.Vector3().addScaledVector(E_R, a).addScaledVector(E_U, b).addScaledVector(E_F, c).normalize()
}

const RIM_COLORS = ['#56f0ff', '#ff5fd2', '#ffd166', '#7dffb0']
const WINDOW_COLORS = ['#ffe9a8', '#8ff3ff', '#ffe9a8', '#b6ffcf']

// Saucer hull profile (radius, height) traced from bottom center to canopy ring
const HULL_PROFILE = [
  [0.0, -0.36],
  [0.45, -0.38],
  [0.95, -0.3],
  [1.4, -0.14],
  [1.63, -0.02],
  [1.68, 0.03],
  [1.58, 0.09],
  [1.05, 0.17],
  [0.62, 0.24],
  [0.47, 0.3],
  [0.44, 0.37],
]

// Orbiting escorts. Orbits are fixed planes (tilt applied outside the spin)
// chosen so they read as ellipses around the planet from the focus camera
// instead of sweeping in front of it.
const ORBITERS = [
  { radius: 10.6, speed: 0.3, tiltX: 0.55, tiltZ: -0.35, phase: 0.6, scale: 0.6 },
  { radius: 12.4, speed: -0.22, tiltX: 0.4, tiltZ: 0.3, phase: 2.4, scale: 0.7 },
  { radius: 11.4, speed: 0.17, tiltX: 0.3, tiltZ: -0.8, phase: 4.3, scale: 0.52 },
]

// -------------------------------------------------------------
// Flying saucer
// -------------------------------------------------------------
function Ufo({ scale = 1, phase = 0, beam = null }) {
  const spinRef = useRef()
  const beamRef = useRef()
  const beamCoreRef = useRef()
  const ringRefs = useRef([])
  const pilotRef = useRef()

  const hullGeo = useMemo(
    () => new THREE.LatheGeometry(HULL_PROFILE.map(([r, y]) => new THREE.Vector2(r, y)), 64),
    [],
  )
  const hullMat = useMemo(
    () => new THREE.MeshStandardMaterial({ color: '#eef1f6', metalness: 0.5, roughness: 0.3, envMapIntensity: 1.9 }),
    [],
  )
  const darkMat = useMemo(
    () => new THREE.MeshStandardMaterial({ color: '#33405a', metalness: 0.6, roughness: 0.4, envMapIntensity: 1.4 }),
    [],
  )
  const glassMat = useMemo(
    () =>
      new THREE.MeshPhysicalMaterial({
        color: '#a8e8ff',
        metalness: 0.1,
        roughness: 0.04,
        transparent: true,
        opacity: 0.3,
        clearcoat: 1,
        clearcoatRoughness: 0.04,
        envMapIntensity: 2.6,
        depthWrite: false,
      }),
    [],
  )
  const pilotSkinMat = useMemo(
    () => new THREE.MeshStandardMaterial({ color: '#8fe3a8', roughness: 0.5, emissive: '#1c5c3c', emissiveIntensity: 0.4 }),
    [],
  )
  const pilotEyeMat = useMemo(
    () => new THREE.MeshStandardMaterial({ color: '#06060a', roughness: 0.15, metalness: 0.3 }),
    [],
  )
  const undersideMat = useMemo(() => new THREE.MeshBasicMaterial({ color: '#7dffe0', toneMapped: false }), [])
  const rimMat = useMemo(
    () => new THREE.MeshBasicMaterial({ color: '#6ff4ff', toneMapped: false, transparent: true, opacity: 0.9 }),
    [],
  )
  const lightMats = useMemo(
    () =>
      Array.from(
        { length: 10 },
        (_, i) => new THREE.MeshBasicMaterial({ color: RIM_COLORS[i % RIM_COLORS.length], transparent: true, toneMapped: false }),
      ),
    [],
  )
  const windowMats = useMemo(
    () =>
      Array.from(
        { length: 8 },
        (_, i) => new THREE.MeshBasicMaterial({ color: WINDOW_COLORS[i % WINDOW_COLORS.length], transparent: true, toneMapped: false }),
      ),
    [],
  )

  useEffect(() => {
    return () => {
      hullGeo.dispose()
      hullMat.dispose()
      darkMat.dispose()
      glassMat.dispose()
      pilotSkinMat.dispose()
      pilotEyeMat.dispose()
      undersideMat.dispose()
      rimMat.dispose()
      lightMats.forEach((m) => m.dispose())
      windowMats.forEach((m) => m.dispose())
    }
  }, [hullGeo, hullMat, darkMat, glassMat, pilotSkinMat, pilotEyeMat, undersideMat, rimMat, lightMats, windowMats])

  useFrame(({ clock }) => {
    const t = clock.getElapsedTime()
    if (spinRef.current) spinRef.current.rotation.y = t * 0.45 + phase
    for (let i = 0; i < lightMats.length; i++) {
      lightMats[i].opacity = 0.3 + Math.pow(0.5 + 0.5 * Math.sin(t * 5 - i * 0.75 + phase), 3) * 0.7
    }
    for (let i = 0; i < windowMats.length; i++) {
      windowMats[i].opacity = 0.55 + 0.45 * Math.sin(t * 2.2 + i * 1.3 + phase)
    }
    if (beamRef.current) beamRef.current.material.opacity = 0.17 + Math.sin(t * 3.1) * 0.035
    if (beamCoreRef.current) beamCoreRef.current.material.opacity = 0.13 + Math.sin(t * 4.3 + 1) * 0.03
    if (pilotRef.current) pilotRef.current.rotation.y = Math.sin(t * 0.9 + phase) * 0.55
    if (beam) {
      // energy rings sliding down the cone
      for (let i = 0; i < ringRefs.current.length; i++) {
        const ring = ringRefs.current[i]
        if (!ring) continue
        const p = (t * 0.42 + i / ringRefs.current.length) % 1
        const r = 0.08 + p * (beam.radius - 0.08)
        ring.position.y = -(0.46 + p * beam.length)
        ring.scale.set(r, r, 1)
        ring.material.opacity = Math.sin(p * Math.PI) * 0.55
      }
    }
  })

  return (
    <group scale={scale}>
      <group ref={spinRef}>
        {/* Metallic hull */}
        <mesh geometry={hullGeo} material={hullMat} />

        {/* Glowing rim strip */}
        <mesh position={[0, 0.035, 0]} rotation={[Math.PI / 2, 0, 0]} material={rimMat}>
          <torusGeometry args={[1.655, 0.028, 10, 72]} />
        </mesh>

        {/* Hull panel seams */}
        <mesh position={[0, 0.162, 0]} rotation={[Math.PI / 2, 0, 0]} material={darkMat}>
          <torusGeometry args={[1.16, 0.016, 8, 72]} />
        </mesh>
        <mesh position={[0, 0.225, 0]} rotation={[Math.PI / 2, 0, 0]} material={darkMat}>
          <torusGeometry args={[0.66, 0.014, 8, 56]} />
        </mesh>

        {/* Blinking perimeter lights */}
        {lightMats.map((mat, i) => {
          const a = (i / lightMats.length) * Math.PI * 2
          return (
            <mesh key={i} position={[Math.cos(a) * 1.7, 0.045, Math.sin(a) * 1.7]} material={mat}>
              <sphereGeometry args={[0.07, 10, 10]} />
            </mesh>
          )
        })}

        {/* Cabin windows around the dome */}
        {windowMats.map((mat, i) => {
          const a = (i / windowMats.length) * Math.PI * 2 + Math.PI / 8
          return (
            <mesh key={i} position={[Math.cos(a) * 0.56, 0.262, Math.sin(a) * 0.56]} scale={[1, 0.62, 1]} material={mat}>
              <sphereGeometry args={[0.062, 10, 10]} />
            </mesh>
          )
        })}

        {/* Cockpit deck + little pilot */}
        <mesh position={[0, 0.372, 0]} rotation={[-Math.PI / 2, 0, 0]} material={darkMat}>
          <circleGeometry args={[0.43, 32]} />
        </mesh>
        <group ref={pilotRef} position={[0, 0.37, 0]}>
          <mesh position={[0, 0.11, 0]} scale={[0.9, 1.15, 0.85]} material={pilotSkinMat}>
            <sphereGeometry args={[0.11, 16, 16]} />
          </mesh>
          <mesh position={[-0.042, 0.125, 0.078]} rotation={[0, -0.2, 0.45]} scale={[0.8, 1.5, 0.45]} material={pilotEyeMat}>
            <sphereGeometry args={[0.038, 10, 10]} />
          </mesh>
          <mesh position={[0.042, 0.125, 0.078]} rotation={[0, 0.2, -0.45]} scale={[0.8, 1.5, 0.45]} material={pilotEyeMat}>
            <sphereGeometry args={[0.038, 10, 10]} />
          </mesh>
        </group>

        {/* Glass canopy */}
        <mesh position={[0, 0.372, 0]} rotation={[Math.PI / 2, 0, 0]} material={darkMat}>
          <torusGeometry args={[0.44, 0.028, 10, 40]} />
        </mesh>
        <mesh position={[0, 0.37, 0]} material={glassMat}>
          <sphereGeometry args={[0.44, 32, 16, 0, Math.PI * 2, 0, Math.PI / 2]} />
        </mesh>

        {/* Underside emitter glow */}
        <mesh position={[0, -0.368, 0]} rotation={[Math.PI / 2, 0, 0]} material={undersideMat}>
          <circleGeometry args={[0.46, 32]} />
        </mesh>
      </group>

      {/* Tractor beam: soft outer cone + bright additive core */}
      {beam && (
        <>
          <mesh ref={beamRef} position={[0, -(0.42 + beam.length / 2), 0]} renderOrder={3}>
            <coneGeometry args={[beam.radius, beam.length, 48, 1, true]} />
            <meshBasicMaterial
              color="#9dffc8"
              transparent
              opacity={0.17}
              side={THREE.DoubleSide}
              depthWrite={false}
              toneMapped={false}
            />
          </mesh>
          <mesh ref={beamCoreRef} position={[0, -(0.42 + beam.length / 2), 0]} renderOrder={4}>
            <coneGeometry args={[beam.radius * 0.5, beam.length, 40, 1, true]} />
            <meshBasicMaterial
              color="#e8fff0"
              transparent
              opacity={0.13}
              side={THREE.DoubleSide}
              blending={THREE.AdditiveBlending}
              depthWrite={false}
              toneMapped={false}
            />
          </mesh>
          {/* energy rings sliding down the beam */}
          {[0, 1, 2].map((i) => (
            <mesh
              key={i}
              ref={(el) => {
                ringRefs.current[i] = el
              }}
              rotation={[Math.PI / 2, 0, 0]}
              renderOrder={5}
            >
              <torusGeometry args={[1, 0.045, 8, 40]} />
              <meshBasicMaterial
                color="#d6ffe6"
                transparent
                opacity={0.4}
                blending={THREE.AdditiveBlending}
                depthWrite={false}
                toneMapped={false}
                side={THREE.DoubleSide}
              />
            </mesh>
          ))}
        </>
      )}
    </group>
  )
}

// -------------------------------------------------------------
// Alien standing on the surface
// -------------------------------------------------------------
function Alien({ position, quaternion, scale = 1, wave = false, phase = 0 }) {
  const bobRef = useRef()
  const armRef = useRef()

  const skinMat = useMemo(
    () =>
      new THREE.MeshStandardMaterial({
        color: '#9df0bd',
        roughness: 0.45,
        metalness: 0.04,
        emissive: '#1f7a52',
        emissiveIntensity: 0.5,
      }),
    [],
  )
  const eyeMat = useMemo(() => new THREE.MeshStandardMaterial({ color: '#07070b', roughness: 0.12, metalness: 0.4 }), [])

  useEffect(() => {
    return () => {
      skinMat.dispose()
      eyeMat.dispose()
    }
  }, [skinMat, eyeMat])

  useFrame(({ clock }) => {
    const t = clock.getElapsedTime()
    if (bobRef.current) {
      bobRef.current.position.y = Math.abs(Math.sin(t * 2.4 + phase)) * 0.035
      bobRef.current.rotation.y = Math.sin(t * 0.8 + phase) * 0.16
    }
    if (armRef.current) {
      armRef.current.rotation.z = wave ? 2.35 + Math.sin(t * 6 + phase) * 0.35 : 0.48 + Math.sin(t * 1.8 + phase) * 0.08
    }
  })

  return (
    <group position={position} quaternion={quaternion} scale={scale}>
      <group ref={bobRef}>
        {/* legs */}
        <mesh position={[-0.07, 0.13, 0]} material={skinMat}>
          <capsuleGeometry args={[0.05, 0.16, 4, 10]} />
        </mesh>
        <mesh position={[0.07, 0.13, 0]} material={skinMat}>
          <capsuleGeometry args={[0.05, 0.16, 4, 10]} />
        </mesh>

        {/* torso */}
        <mesh position={[0, 0.46, 0]} material={skinMat}>
          <capsuleGeometry args={[0.15, 0.26, 6, 14]} />
        </mesh>

        {/* neck */}
        <mesh position={[0, 0.7, 0]} material={skinMat}>
          <capsuleGeometry args={[0.065, 0.08, 4, 10]} />
        </mesh>

        {/* big elongated head */}
        <mesh position={[0, 0.93, 0]} scale={[0.86, 1.22, 0.86]} material={skinMat}>
          <sphereGeometry args={[0.235, 24, 24]} />
        </mesh>

        {/* big black almond eyes */}
        <mesh position={[-0.09, 0.94, 0.178]} rotation={[0, -0.2, 0.5]} scale={[0.82, 1.6, 0.5]} material={eyeMat}>
          <sphereGeometry args={[0.082, 16, 16]} />
        </mesh>
        <mesh position={[0.09, 0.94, 0.178]} rotation={[0, 0.2, -0.5]} scale={[0.82, 1.6, 0.5]} material={eyeMat}>
          <sphereGeometry args={[0.082, 16, 16]} />
        </mesh>

        {/* left arm */}
        <group position={[-0.155, 0.58, 0]} rotation={[0.1, 0, -0.5]}>
          <mesh position={[0, -0.17, 0]} material={skinMat}>
            <capsuleGeometry args={[0.04, 0.3, 4, 10]} />
          </mesh>
        </group>

        {/* right arm (waves hello) */}
        <group ref={armRef} position={[0.155, 0.58, 0]} rotation={[0.1, 0, 0.5]}>
          <mesh position={[0, -0.17, 0]} material={skinMat}>
            <capsuleGeometry args={[0.04, 0.3, 4, 10]} />
          </mesh>
        </group>
      </group>
    </group>
  )
}

// -------------------------------------------------------------
// Frame on the planet surface, facing the camera side
// -------------------------------------------------------------
function surfaceFrame(dir, radius) {
  const up = dir.clone().normalize()
  const fwd = E_F.clone()
    .sub(up.clone().multiplyScalar(E_F.dot(up)))
    .normalize()
  const right = new THREE.Vector3().crossVectors(up, fwd).normalize()
  const m = new THREE.Matrix4().makeBasis(right, up, fwd)
  return {
    position: up.clone().multiplyScalar(radius),
    quaternion: new THREE.Quaternion().setFromRotationMatrix(m),
  }
}

// -------------------------------------------------------------
// UFOs + aliens around Xenara
// -------------------------------------------------------------
function XenaraLife({ radius }) {
  const heroRef = useRef()
  const glowRef = useRef()
  const pivotsRef = useRef([])
  const holdersRef = useRef([])

  // Hero saucer: hovers in front of the planet's upper-right in screen
  // space, tilted so the camera sees the classic 3/4 saucer view while its
  // tractor beam still lands on the visible hemisphere (in front of the
  // planet disc) right next to the aliens.
  const layout = useMemo(() => {
    const heroBase = new THREE.Vector3()
      .addScaledVector(E_R, 1.2 * radius)
      .addScaledVector(E_U, 1.0 * radius)
      .addScaledVector(E_F, 1.15 * radius)
    const axis = new THREE.Vector3()
      .addScaledVector(E_R, 0.38)
      .addScaledVector(E_U, 0.58)
      .addScaledVector(E_F, 0.64)
      .normalize()

    // Distance from the saucer centre down to the sphere surface
    const b = heroBase.dot(axis)
    const c = heroBase.lengthSq() - radius * radius
    const drop = b - Math.sqrt(Math.max(0, b * b - c))
    const landing = heroBase.clone().addScaledVector(axis, -drop)
    const landingDir = landing.clone().normalize()

    const beam = {
      length: Math.max(0.5, drop - 0.42),
      radius: 1.15,
    }

    return {
      heroBase,
      axis,
      drop,
      landing,
      landingDir,
      beam,
      heroQuat: new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0, 1, 0), axis),
      groundQuat: new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0, 0, 1), landingDir),
    }
  }, [radius])

  const heroScale = 1.3
  const groundGlow = useMemo(() => {
    const p = layout.landingDir.clone().multiplyScalar(radius + 0.03)
    return { position: p }
  }, [layout, radius])

  const tmpQuat = useMemo(() => new THREE.Quaternion(), [])
  const tmpEuler = useMemo(() => new THREE.Euler(), [])

  const glowTex = useMemo(() => {
    const size = 128
    const canvas = document.createElement('canvas')
    canvas.width = canvas.height = size
    const ctx = canvas.getContext('2d')
    const g = ctx.createRadialGradient(size / 2, size / 2, 0, size / 2, size / 2, size / 2)
    g.addColorStop(0, 'rgba(190,255,215,0.95)')
    g.addColorStop(0.4, 'rgba(115,255,180,0.5)')
    g.addColorStop(1, 'rgba(80,255,160,0)')
    ctx.fillStyle = g
    ctx.fillRect(0, 0, size, size)
    const tex = new THREE.CanvasTexture(canvas)
    tex.colorSpace = THREE.SRGBColorSpace
    return tex
  }, [])
  useEffect(() => () => glowTex.dispose(), [glowTex])

  const aliens = useMemo(() => {
    // positions in screen-plane coordinates (planet radii)
    const specs = [
      { a: 0.56, b: 0.4, wave: true, phase: 0.6, scale: 1.6 },
      { a: 0.72, b: 0.12, wave: false, phase: 2.3, scale: 1.5 },
      { a: 0.38, b: 0.2, wave: true, phase: 4.0, scale: 1.4 },
    ]
    return specs.map((s) => {
      const frame = surfaceFrame(screenDir(s.a, s.b), radius + 0.02)
      return { ...s, ...frame }
    })
  }, [radius])

  useFrame(({ clock }) => {
    const t = clock.getElapsedTime()

    // Hero saucer hovers and sways a little around its beam axis
    if (heroRef.current) {
      heroRef.current.position.copy(layout.heroBase).addScaledVector(layout.axis, Math.sin(t * 1.25) * 0.16)
      tmpEuler.set(Math.sin(t * 1.05) * 0.035, Math.sin(t * 0.6) * 0.5, Math.cos(t * 0.85) * 0.035)
      tmpQuat.setFromEuler(tmpEuler)
      heroRef.current.quaternion.copy(layout.heroQuat).multiply(tmpQuat)
    }

    if (glowRef.current) glowRef.current.material.opacity = 0.5 + Math.sin(t * 3.1) * 0.08

    ORBITERS.forEach((o, i) => {
      const pivot = pivotsRef.current[i]
      const holder = holdersRef.current[i]
      if (pivot) pivot.rotation.y = o.phase + t * o.speed
      if (holder) holder.position.y = Math.sin(t * 1.6 + o.phase) * 0.3
    })
  })

  return (
    <group>
      {/* Hero saucer with tractor beam + green light */}
      <group ref={heroRef} position={layout.heroBase} quaternion={layout.heroQuat}>
        <Ufo scale={heroScale} phase={0} beam={layout.beam} />
        <pointLight
          position={[0, -(0.42 + layout.beam.length * 0.62), 0]}
          intensity={9}
          distance={10}
          decay={2}
          color="#7dffb8"
        />
      </group>

      {/* Glow where the beam touches the ground */}
      <mesh ref={glowRef} position={groundGlow.position} quaternion={layout.groundQuat}>
        <circleGeometry args={[1.35, 40]} />
        <meshBasicMaterial
          map={glowTex}
          color="#9dffc4"
          transparent
          opacity={0.5}
          blending={THREE.AdditiveBlending}
          depthWrite={false}
          side={THREE.DoubleSide}
          toneMapped={false}
        />
      </mesh>

      {/* Aliens standing on the surface */}
      {aliens.map((a, i) => (
        <Alien key={i} position={a.position} quaternion={a.quaternion} scale={a.scale} wave={a.wave} phase={a.phase} />
      ))}

      {/* Saucers cruising around Xenara */}
      {ORBITERS.map((o, i) => (
        <group key={i} rotation={[o.tiltX, 0, o.tiltZ]}>
          <group
            ref={(el) => {
              pivotsRef.current[i] = el
            }}
            rotation={[0, o.phase, 0]}
          >
            <group
              ref={(el) => {
                holdersRef.current[i] = el
              }}
              position={[o.radius, 0, 0]}
              rotation={[0, 0, -0.2 * Math.sign(o.speed)]}
            >
              <Ufo scale={o.scale} phase={o.phase} />
            </group>
          </group>
        </group>
      ))}
    </group>
  )
}

// -------------------------------------------------------------
// Fictional planet wrapper
// -------------------------------------------------------------
export default function AlienPlanet({ planet, selected, onSelect, planetRefs }) {
  const position = planet.position ?? [0, 0, 0]
  return (
    <group position={position}>
      <Planet planet={planet} selected={selected} onSelect={onSelect} planetRefs={planetRefs} />
      <XenaraLife radius={planet.radius} />
    </group>
  )
}
