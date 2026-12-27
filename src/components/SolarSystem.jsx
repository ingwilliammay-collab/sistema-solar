import { useRef } from 'react'
import { useFrame, useThree } from '@react-three/fiber'
import * as THREE from 'three'
import Planet from './Planet'

function Sun() {
  const sunRef = useRef()
  const glowRef = useRef()

  useFrame(({ clock }) => {
    const t = clock.getElapsedTime()
    const pulse = 1 + Math.sin(t * 1.5) * 0.015
    if (sunRef.current) sunRef.current.scale.setScalar(pulse)
    if (glowRef.current) glowRef.current.material.opacity = 0.18 + Math.sin(t * 1.2) * 0.03
  })

  return (
    <group>
      <mesh ref={sunRef}>
        <sphereGeometry args={[4.5, 48, 48]} />
        <meshBasicMaterial color="#ffcc33" />
      </mesh>
      {/* Inner glow */}
      <mesh>
        <sphereGeometry args={[5.2, 32, 32]} />
        <meshBasicMaterial color="#ffaa33" transparent opacity={0.35} blending={THREE.AdditiveBlending} side={THREE.BackSide} depthWrite={false} />
      </mesh>
      {/* Mid glow */}
      <mesh ref={glowRef}>
        <sphereGeometry args={[6.4, 32, 32]} />
        <meshBasicMaterial color="#ff7722" transparent opacity={0.18} blending={THREE.AdditiveBlending} side={THREE.BackSide} depthWrite={false} />
      </mesh>
      {/* Outer glow */}
      <mesh>
        <sphereGeometry args={[8.8, 32, 32]} />
        <meshBasicMaterial color="#ff5500" transparent opacity={0.08} blending={THREE.AdditiveBlending} side={THREE.BackSide} depthWrite={false} />
      </mesh>
      {/* Point light source */}
      <pointLight position={[0, 0, 0]} intensity={2.5} distance={300} decay={1.2} color="#fff2cc" />
    </group>
  )
}

function OrbitRing({ distance }) {
  return (
    <mesh rotation={[-Math.PI / 2, 0, 0]}>
      <ringGeometry args={[distance - 0.035, distance + 0.035, 128]} />
      <meshBasicMaterial color="#8fb6ff" transparent opacity={0.13} side={THREE.DoubleSide} />
    </mesh>
  )
}

function CameraFocus({ selected, planetRefs, follow, controlsRef }) {
  const { camera } = useThree()
  const desiredPos = useRef(new THREE.Vector3())
  const desiredTarget = useRef(new THREE.Vector3())
  const tmp = useRef(new THREE.Vector3())

  useFrame(() => {
    if (!follow || !selected || !planetRefs.current[selected]) return
    const obj = planetRefs.current[selected]
    obj.getWorldPosition(tmp.current)

    const planetRadius = obj.userData.radius || 1
    const d = Math.max(6, planetRadius * 6)
    desiredTarget.current.copy(tmp.current)
    desiredPos.current.set(tmp.current.x + d * 0.8, tmp.current.y + d * 0.55, tmp.current.z + d * 0.8)

    // Smooth follow
    camera.position.lerp(desiredPos.current, 0.025)
    if (controlsRef.current) {
      controlsRef.current.target.lerp(desiredTarget.current, 0.04)
      controlsRef.current.update()
    }
  })

  return null
}

export default function SolarSystem({ planets, selected, onSelect, follow, onUserInteract }) {
  const planetRefs = useRef({})
  const controlsRef = useRef()
  const { controls } = useThree()

  // Keep a ref to orbit controls (from drei's makeDefault) so CameraFocus can drive it
  useFrame(() => {
    if (!controlsRef.current && controls) {
      controlsRef.current = controls
      // Listen for user start interaction to disable follow
      const handleStart = () => {
        onUserInteract()
      }
      controls.addEventListener('start', handleStart)
    }
  })

  return (
    <group>
      <Sun />

      {planets.map((p) => (
        <OrbitRing key={`orbit-${p.name}`} distance={p.distance} />
      ))}

      {planets.map((p) => (
        <Planet
          key={p.name}
          planet={p}
          selected={selected === p.name}
          onSelect={onSelect}
          planetRefs={planetRefs}
        />
      ))}

      <CameraFocus selected={selected} planetRefs={planetRefs} follow={follow} controlsRef={controlsRef} />
    </group>
  )
}
