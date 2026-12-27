import { useRef, useMemo, useEffect } from 'react'
import { useFrame, useThree } from '@react-three/fiber'
import * as THREE from 'three'
import Planet from './Planet'
import AlienPlanet from './AlienPlanet'
import { XENARA } from '../data/xenara'
import { createSunTexture, createHaloTexture } from '../utils/textures'

// -------------------------------------------------------------
// Procedural space environment map (for realistic metal reflections)
// -------------------------------------------------------------
function SpaceEnvironment() {
  const { gl, scene } = useThree()

  useEffect(() => {
    const canvas = document.createElement('canvas')
    canvas.width = 256
    canvas.height = 128
    const ctx = canvas.getContext('2d')
    const sky = ctx.createLinearGradient(0, 0, 0, 128)
    sky.addColorStop(0, '#c2cfdf')
    sky.addColorStop(0.2, '#94a8c6')
    sky.addColorStop(0.38, '#63799f')
    sky.addColorStop(0.5, '#cfd8e4')
    sky.addColorStop(0.56, '#8b9cba')
    sky.addColorStop(0.78, '#5f7192')
    sky.addColorStop(1, '#3d4d6e')
    ctx.fillStyle = sky
    ctx.fillRect(0, 0, 256, 128)
    // warm sun reflection
    const sun = ctx.createRadialGradient(190, 44, 0, 190, 44, 70)
    sun.addColorStop(0, 'rgba(255,248,226,1)')
    sun.addColorStop(0.18, 'rgba(255,218,150,0.95)')
    sun.addColorStop(0.5, 'rgba(255,160,70,0.45)')
    sun.addColorStop(1, 'rgba(255,120,40,0)')
    ctx.fillStyle = sun
    ctx.fillRect(0, 0, 256, 128)
    // cool rim light
    const rim = ctx.createRadialGradient(40, 90, 0, 40, 90, 80)
    rim.addColorStop(0, 'rgba(150,195,255,0.8)')
    rim.addColorStop(1, 'rgba(60,100,220,0)')
    ctx.fillStyle = rim
    ctx.fillRect(0, 0, 256, 128)
    // soft studio highlights on the lower hemisphere so polished metal picks up sheen
    const sheen = ctx.createRadialGradient(110, 108, 0, 110, 108, 54)
    sheen.addColorStop(0, 'rgba(235,240,250,0.85)')
    sheen.addColorStop(1, 'rgba(150,175,215,0)')
    ctx.fillStyle = sheen
    ctx.fillRect(0, 0, 256, 128)
    const sheen2 = ctx.createRadialGradient(232, 100, 0, 232, 100, 40)
    sheen2.addColorStop(0, 'rgba(190,245,240,0.6)')
    sheen2.addColorStop(1, 'rgba(100,190,200,0)')
    ctx.fillStyle = sheen2
    ctx.fillRect(0, 0, 256, 128)

    const tex = new THREE.CanvasTexture(canvas)
    tex.mapping = THREE.EquirectangularReflectionMapping
    tex.colorSpace = THREE.SRGBColorSpace

    const pmrem = new THREE.PMREMGenerator(gl)
    const envRT = pmrem.fromEquirectangular(tex)
    scene.environment = envRT.texture
    scene.environmentIntensity = 0.6
    tex.dispose()
    pmrem.dispose()

    return () => {
      scene.environment = null
      envRT.dispose()
    }
  }, [gl, scene])

  return null
}

// -------------------------------------------------------------
// Sun: textured photosphere + pulsing additive corona + halo + light
// -------------------------------------------------------------
function Sun() {
  const meshRef = useRef()
  const glowRef = useRef()
  const outerRef = useRef()
  const sunTex = useMemo(() => createSunTexture(), [])
  const haloTex = useMemo(() => createHaloTexture(), [])

  useEffect(() => {
    return () => {
      sunTex.dispose()
      haloTex.dispose()
    }
  }, [sunTex, haloTex])

  useFrame(({ clock }, delta) => {
    const t = clock.getElapsedTime()
    if (meshRef.current) {
      meshRef.current.rotation.y += delta * 0.04
      meshRef.current.scale.setScalar(1 + Math.sin(t * 1.3) * 0.012)
    }
    if (glowRef.current) glowRef.current.material.opacity = 0.26 + Math.sin(t * 1.7) * 0.04
    if (outerRef.current) outerRef.current.material.opacity = 0.09 + Math.sin(t * 1.1 + 1) * 0.02
  })

  return (
    <group>
      <mesh ref={meshRef}>
        <sphereGeometry args={[4.4, 64, 64]} />
        <meshBasicMaterial map={sunTex} toneMapped={false} />
      </mesh>

      {/* Corona shells (back-side additive spheres) */}
      <mesh scale={1.1}>
        <sphereGeometry args={[4.4, 48, 48]} />
        <meshBasicMaterial
          color="#ffb347"
          transparent
          opacity={0.45}
          blending={THREE.AdditiveBlending}
          side={THREE.BackSide}
          depthWrite={false}
          toneMapped={false}
        />
      </mesh>
      <mesh ref={glowRef} scale={1.28}>
        <sphereGeometry args={[4.4, 48, 48]} />
        <meshBasicMaterial
          color="#ff8a1f"
          transparent
          opacity={0.28}
          blending={THREE.AdditiveBlending}
          side={THREE.BackSide}
          depthWrite={false}
          toneMapped={false}
        />
      </mesh>
      <mesh ref={outerRef} scale={1.8}>
        <sphereGeometry args={[4.4, 32, 32]} />
        <meshBasicMaterial
          color="#ff6210"
          transparent
          opacity={0.1}
          blending={THREE.AdditiveBlending}
          side={THREE.BackSide}
          depthWrite={false}
          toneMapped={false}
        />
      </mesh>

      {/* Big soft halo sprite */}
      <sprite scale={[32, 32, 1]}>
        <spriteMaterial
          map={haloTex}
          color="#ffb347"
          transparent
          opacity={0.5}
          blending={THREE.AdditiveBlending}
          depthWrite={false}
          toneMapped={false}
        />
      </sprite>

      {/* Decay = 0 so outer planets receive as much light as inner ones */}
      <pointLight intensity={2.5} decay={0} color="#fff3df" />
    </group>
  )
}

function OrbitRing({ distance }) {
  return (
    <mesh rotation={[-Math.PI / 2, 0, 0]}>
      <ringGeometry args={[distance - 0.035, distance + 0.035, 160]} />
      <meshBasicMaterial color="#8fb6ff" transparent opacity={0.12} side={THREE.DoubleSide} />
    </mesh>
  )
}

function CameraFocus({ selected, planetRefs, follow, controlsRef }) {
  const { camera } = useThree()
  const desiredPos = useRef(new THREE.Vector3())
  const desiredTarget = useRef(new THREE.Vector3())
  const tmp = useRef(new THREE.Vector3())

  useFrame((_, delta) => {
    if (!follow || !selected || !planetRefs.current[selected] || !controlsRef.current) return
    const obj = planetRefs.current[selected]
    obj.getWorldPosition(tmp.current)

    const planetRadius = obj.userData.radius || 1
    const d = Math.max(6, planetRadius * 5.2)
    desiredTarget.current.copy(tmp.current)
    desiredPos.current.set(tmp.current.x + d * 0.8, tmp.current.y + d * 0.55, tmp.current.z + d * 0.8)

    // Frame-rate independent smoothing
    const dt = Math.min(delta, 0.5)
    camera.position.lerp(desiredPos.current, 1 - Math.exp(-dt * 2.8))
    controlsRef.current.target.lerp(desiredTarget.current, 1 - Math.exp(-dt * 4.0))
    controlsRef.current.update()
  })

  return null
}

export default function SolarSystem({ planets, selected, onSelect, follow, onUserInteract }) {
  const planetRefs = useRef({})
  const controlsRef = useRef()
  const listenerAttached = useRef(false)
  const { controls } = useThree()

  if (controls && !controlsRef.current) {
    controlsRef.current = controls
  }

  useEffect(() => {
    if (!controlsRef.current || listenerAttached.current) return
    listenerAttached.current = true
    const handleStart = () => onUserInteract()
    controlsRef.current.addEventListener('start', handleStart)
    return () => {
      controlsRef.current?.removeEventListener('start', handleStart)
      listenerAttached.current = false
    }
  }, [controls, onUserInteract])

  return (
    <group>
      <SpaceEnvironment />
      <Sun />

      {planets.map((p) => (
        <OrbitRing key={`orbit-${p.name}`} distance={p.distance} />
      ))}

      {planets.map((p) => (
        <Planet key={p.name} planet={p} selected={selected === p.name} onSelect={onSelect} planetRefs={planetRefs} />
      ))}

      <AlienPlanet
        planet={XENARA}
        selected={selected === XENARA.name}
        onSelect={onSelect}
        planetRefs={planetRefs}
      />

      <CameraFocus selected={selected} planetRefs={planetRefs} follow={follow} controlsRef={controlsRef} />
    </group>
  )
}
