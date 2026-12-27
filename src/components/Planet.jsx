import { useRef, useMemo, useState } from 'react'
import { useFrame } from '@react-three/fiber'
import * as THREE from 'three'

function createPlanetTexture(baseColor, altColor) {
  const size = 256
  const canvas = document.createElement('canvas')
  canvas.width = size
  canvas.height = size
  const ctx = canvas.getContext('2d')
  ctx.fillStyle = baseColor
  ctx.fillRect(0, 0, size, size)

  // blotches
  for (let i = 0; i < 140; i++) {
    const x = Math.random() * size
    const y = Math.random() * size
    const r = 5 + Math.random() * 35
    const g = ctx.createRadialGradient(x, y, 0, x, y, r)
    g.addColorStop(0, altColor)
    g.addColorStop(1, 'rgba(0,0,0,0)')
    ctx.fillStyle = g
    ctx.fillRect(x - r, y - r, r * 2, r * 2)
  }
  // bands
  for (let i = 0; i < 20; i++) {
    const y = Math.random() * size
    const h = 2 + Math.random() * 10
    ctx.fillStyle = `rgba(255,255,255,${Math.random() * 0.06})`
    ctx.fillRect(0, y, size, h)
  }
  // noise
  const img = ctx.getImageData(0, 0, size, size)
  for (let i = 0; i < img.data.length; i += 4) {
    const n = (Math.random() - 0.5) * 18
    img.data[i] = Math.max(0, Math.min(255, img.data[i] + n))
    img.data[i + 1] = Math.max(0, Math.min(255, img.data[i + 1] + n))
    img.data[i + 2] = Math.max(0, Math.min(255, img.data[i + 2] + n))
  }
  ctx.putImageData(img, 0, 0)
  const tex = new THREE.CanvasTexture(canvas)
  tex.colorSpace = THREE.SRGBColorSpace
  return tex
}

function lighten(hex, amount) {
  const c = new THREE.Color(hex)
  c.lerp(new THREE.Color('#ffffff'), amount)
  return '#' + c.getHexString()
}

function SaturnRings({ radius }) {
  const texture = useMemo(() => {
    const canvas = document.createElement('canvas')
    canvas.width = 256
    canvas.height = 1
    const ctx = canvas.getContext('2d')
    const grad = ctx.createLinearGradient(0, 0, 256, 0)
    grad.addColorStop(0.0, 'rgba(0,0,0,0)')
    grad.addColorStop(0.1, 'rgba(210,190,150,0.15)')
    grad.addColorStop(0.3, 'rgba(230,210,170,0.75)')
    grad.addColorStop(0.5, 'rgba(190,170,130,0.25)')
    grad.addColorStop(0.65, 'rgba(235,220,185,0.8)')
    grad.addColorStop(0.85, 'rgba(210,190,150,0.45)')
    grad.addColorStop(1.0, 'rgba(0,0,0,0)')
    ctx.fillStyle = grad
    ctx.fillRect(0, 0, 256, 1)
    const tex = new THREE.CanvasTexture(canvas)
    tex.colorSpace = THREE.SRGBColorSpace
    return tex
  }, [])

  return (
    <mesh rotation={[Math.PI / 2.2, 0.15, 0]}>
      <ringGeometry args={[radius * 1.4, radius * 2.5, 96]} />
      <meshBasicMaterial map={texture} color="#fff2d4" transparent opacity={0.95} side={THREE.DoubleSide} depthWrite={false} />
    </mesh>
  )
}

function Moon({ planetRadius }) {
  const ref = useRef()
  const angleRef = useRef(Math.random() * Math.PI * 2)
  useFrame((_, delta) => {
    angleRef.current += delta * 0.8
    const a = angleRef.current
    const d = planetRadius + 0.9
    if (ref.current) {
      ref.current.position.set(Math.cos(a) * d, Math.sin(a * 0.5) * 0.15, Math.sin(a) * d)
    }
  })
  return (
    <mesh ref={ref}>
      <sphereGeometry args={[0.18, 24, 24]} />
      <meshStandardMaterial color="#cfcfcf" emissive="#222222" roughness={1} metalness={0} />
    </mesh>
  )
}

function SelectionRing({ radius }) {
  const ref = useRef()
  useFrame(({ clock }) => {
    if (ref.current) {
      ref.current.material.opacity = 0.5 + Math.sin(clock.getElapsedTime() * 3) * 0.2
      ref.current.rotation.z += 0.005
    }
  })
  return (
    <mesh ref={ref} rotation={[Math.PI / 2, 0, 0]}>
      <ringGeometry args={[radius * 1.45, radius * 1.65, 64]} />
      <meshBasicMaterial color="#7dd3fc" transparent opacity={0.8} side={THREE.DoubleSide} />
    </mesh>
  )
}

export default function Planet({ planet, selected, onSelect, planetRefs }) {
  const orbitRef = useRef()
  const meshRef = useRef()
  const [hovered, setHovered] = useState(false)

  const texture = useMemo(() => createPlanetTexture(planet.color, lighten(planet.color, 0.25)), [planet.color])

  // random initial orbit angle (stable per mount)
  const initialAngle = useMemo(() => Math.random() * Math.PI * 2, [])

  useFrame((_, delta) => {
    if (orbitRef.current) {
      orbitRef.current.rotation.y += delta * planet.orbitSpeed * 0.25
    }
    if (meshRef.current) {
      meshRef.current.rotation.y += delta * planet.rotationSpeed
    }
  })

  const scale = selected ? 1.12 : hovered ? 1.06 : 1

  return (
    <group ref={orbitRef} rotation={[0, initialAngle, 0]}>
      <group position={[planet.distance, 0, 0]}>
        <mesh
          ref={(el) => {
            meshRef.current = el
            if (el && planetRefs) {
              el.userData.radius = planet.radius
              planetRefs.current[planet.name] = el
            }
          }}
          rotation={[0, 0, planet.tilt || 0]}
          scale={scale}
          onClick={(e) => {
            e.stopPropagation()
            onSelect(planet.name)
          }}
          onPointerOver={(e) => {
            e.stopPropagation()
            setHovered(true)
            document.body.style.cursor = 'pointer'
          }}
          onPointerOut={() => {
            setHovered(false)
            document.body.style.cursor = 'auto'
          }}
        >
          <sphereGeometry args={[planet.radius, 40, 40]} />
          <meshStandardMaterial
            map={texture}
            color="#ffffff"
            emissive={new THREE.Color(planet.emissive)}
            emissiveIntensity={selected ? 0.9 : hovered ? 0.65 : 0.35}
            roughness={planet.roughness}
            metalness={planet.metalness}
          />
        </mesh>

        {/* Atmosphere */}
        <mesh scale={scale}>
          <sphereGeometry args={[planet.radius * 1.08, 32, 32]} />
          <meshBasicMaterial
            color={planet.color}
            transparent
            opacity={hovered || selected ? 0.16 : 0.08}
            blending={THREE.AdditiveBlending}
            side={THREE.BackSide}
            depthWrite={false}
          />
        </mesh>

        {planet.hasRings && <SaturnRings radius={planet.radius} />}
        {planet.name === 'Tierra' && <Moon planetRadius={planet.radius} />}
        {selected && <SelectionRing radius={planet.radius} />}
      </group>
    </group>
  )
}
