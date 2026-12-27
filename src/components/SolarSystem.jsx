import { useRef, useMemo, useEffect } from 'react'
import { useFrame, useThree } from '@react-three/fiber'
import * as THREE from 'three'
import Planet from './Planet'
import { createSunTexture, createHaloTexture } from '../utils/textures'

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

  useFrame(() => {
    if (!follow || !selected || !planetRefs.current[selected] || !controlsRef.current) return
    const obj = planetRefs.current[selected]
    obj.getWorldPosition(tmp.current)

    const planetRadius = obj.userData.radius || 1
    const d = Math.max(6, planetRadius * 6)
    desiredTarget.current.copy(tmp.current)
    desiredPos.current.set(tmp.current.x + d * 0.8, tmp.current.y + d * 0.55, tmp.current.z + d * 0.8)

    camera.position.lerp(desiredPos.current, 0.025)
    controlsRef.current.target.lerp(desiredTarget.current, 0.04)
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
      <Sun />

      {planets.map((p) => (
        <OrbitRing key={`orbit-${p.name}`} distance={p.distance} />
      ))}

      {planets.map((p) => (
        <Planet key={p.name} planet={p} selected={selected === p.name} onSelect={onSelect} planetRefs={planetRefs} />
      ))}

      <CameraFocus selected={selected} planetRefs={planetRefs} follow={follow} controlsRef={controlsRef} />
    </group>
  )
}
