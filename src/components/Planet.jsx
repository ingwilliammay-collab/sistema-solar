import { useRef, useMemo, useState, useEffect } from 'react'
import { useFrame } from '@react-three/fiber'
import * as THREE from 'three'
import { buildPlanetTextures, createRingTexture } from '../utils/textures'

const noRaycast = () => null

// -------------------------------------------------------------
// Fresnel atmosphere glow (lit only on the sun-facing side)
// -------------------------------------------------------------
function Atmosphere({ radius, color, intensity }) {
  const material = useMemo(
    () =>
      new THREE.ShaderMaterial({
        uniforms: {
          glowColor: { value: new THREE.Color(color) },
          intensity: { value: intensity },
        },
        vertexShader: /* glsl */ `
          varying vec3 vWorldNormal;
          varying vec3 vWorldPos;
          void main() {
            vec4 wp = modelMatrix * vec4(position, 1.0);
            vWorldPos = wp.xyz;
            vWorldNormal = normalize(mat3(modelMatrix) * normal);
            gl_Position = projectionMatrix * viewMatrix * wp;
          }
        `,
        fragmentShader: /* glsl */ `
          uniform vec3 glowColor;
          uniform float intensity;
          varying vec3 vWorldNormal;
          varying vec3 vWorldPos;
          void main() {
            vec3 viewDir = normalize(cameraPosition - vWorldPos);
            float rim = 1.0 - clamp(dot(normalize(vWorldNormal), viewDir), 0.0, 1.0);
            rim = pow(rim, 2.8);
            vec3 sunDir = normalize(-vWorldPos); // the Sun sits at the origin
            float lit = smoothstep(-0.35, 0.4, dot(normalize(vWorldNormal), sunDir));
            float glow = rim * intensity * (0.12 + 0.88 * lit);
            gl_FragColor = vec4(glowColor * glow, 1.0);
          }
        `,
        transparent: true,
        blending: THREE.AdditiveBlending,
        depthWrite: false,
        side: THREE.FrontSide,
      }),
    [color, intensity],
  )

  useEffect(() => () => material.dispose(), [material])

  return (
    <mesh raycast={noRaycast}>
      <sphereGeometry args={[radius * 1.035, 48, 48]} />
      <primitive object={material} attach="material" />
    </mesh>
  )
}

// -------------------------------------------------------------
// Saturn's rings (radial UVs so the texture maps from inner to outer)
// -------------------------------------------------------------
function SaturnRings({ radius }) {
  const texture = useMemo(() => createRingTexture(), [])

  const geometry = useMemo(() => {
    const inner = radius * 1.35
    const outer = radius * 2.5
    const geo = new THREE.RingGeometry(inner, outer, 160, 1)
    const pos = geo.attributes.position
    const uv = geo.attributes.uv
    const v = new THREE.Vector3()
    for (let i = 0; i < pos.count; i++) {
      v.fromBufferAttribute(pos, i)
      const d = v.length()
      uv.setXY(i, (d - inner) / (outer - inner), 0.5)
    }
    return geo
  }, [radius])

  useEffect(() => {
    return () => {
      geometry.dispose()
      texture.dispose()
    }
  }, [geometry, texture])

  return (
    <mesh geometry={geometry} rotation={[Math.PI / 2, 0, 0]} raycast={noRaycast}>
      <meshBasicMaterial
        map={texture}
        transparent
        opacity={0.96}
        side={THREE.DoubleSide}
        depthWrite={false}
        toneMapped={false}
      />
    </mesh>
  )
}

// -------------------------------------------------------------
// Moon orbiting Earth (tidally locked)
// -------------------------------------------------------------
function Moon({ radius, distance, texture }) {
  const orbitRef = useRef()
  const spinRef = useRef()
  const angleRef = useRef(Math.random() * Math.PI * 2)

  useFrame((_, delta) => {
    angleRef.current += delta * 0.45
    const a = angleRef.current
    if (orbitRef.current) {
      orbitRef.current.position.set(Math.cos(a) * distance, Math.sin(a * 0.6) * 0.12, Math.sin(a) * distance)
    }
    if (spinRef.current) spinRef.current.rotation.y = -a + Math.PI
  })

  return (
    <group ref={orbitRef}>
      <mesh ref={spinRef} raycast={noRaycast}>
        <sphereGeometry args={[radius, 40, 40]} />
        <meshStandardMaterial
          map={texture.map}
          bumpMap={texture.bumpMap}
          bumpScale={texture.bumpScale}
          roughness={1}
          metalness={0}
        />
      </mesh>
    </group>
  )
}

// -------------------------------------------------------------
// Pulsing ring around the selected planet
// -------------------------------------------------------------
function SelectionRing({ radius }) {
  const ref = useRef()
  useFrame(({ clock }) => {
    const t = clock.getElapsedTime()
    if (!ref.current) return
    const s = radius * (1.65 + Math.sin(t * 2.2) * 0.06)
    ref.current.scale.set(s, s, s)
    ref.current.material.opacity = 0.55 + Math.sin(t * 2.6) * 0.2
  })
  return (
    <mesh ref={ref} rotation={[-Math.PI / 2, 0, 0]} raycast={noRaycast}>
      <ringGeometry args={[0.93, 1, 72]} />
      <meshBasicMaterial
        color="#7dd3fc"
        transparent
        opacity={0.7}
        side={THREE.DoubleSide}
        depthWrite={false}
        blending={THREE.AdditiveBlending}
        toneMapped={false}
      />
    </mesh>
  )
}

// -------------------------------------------------------------
// Planet
// -------------------------------------------------------------
export default function Planet({ planet, selected, onSelect, planetRefs }) {
  const orbitRef = useRef()
  const spinRef = useRef()
  const cloudRef = useRef()
  const [hovered, setHovered] = useState(false)

  const textures = useMemo(() => buildPlanetTextures(planet.name), [planet.name])
  const moonTextures = useMemo(() => (planet.name === 'Tierra' ? buildPlanetTextures('Luna') : null), [planet.name])

  const initialAngle = useMemo(() => Math.random() * Math.PI * 2, [])

  useEffect(() => {
    return () => {
      document.body.style.cursor = 'auto'
    }
  }, [])

  useFrame((_, delta) => {
    if (orbitRef.current) {
      orbitRef.current.rotation.y += delta * planet.orbitSpeed * 0.32
    }
    if (spinRef.current) {
      spinRef.current.rotation.y += delta * planet.rotationSpeed * 0.55
    }
    if (cloudRef.current) {
      cloudRef.current.rotation.y += delta * planet.rotationSpeed * 0.64
    }
  })

  const scale = selected ? 1.08 : hovered ? 1.04 : 1

  return (
    <group ref={orbitRef} rotation={[0, initialAngle, 0]}>
      <group position={[planet.distance, 0, 0]}>
        {/* Axial tilt frame (planet + rings + clouds) */}
        <group rotation={[0, 0, planet.tilt || 0]}>
          <mesh
            ref={(el) => {
              spinRef.current = el
              if (el) {
                el.userData.radius = planet.radius
                if (planetRefs) planetRefs.current[planet.name] = el
              }
            }}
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
            <sphereGeometry args={[planet.radius, 64, 64]} />
            <meshStandardMaterial
              map={textures.map}
              bumpMap={textures.bumpMap}
              bumpScale={textures.bumpScale}
              roughness={textures.roughness}
              metalness={0}
              emissiveMap={textures.emissiveMap ?? null}
              emissive={textures.emissiveMap ? '#ffffff' : planet.color}
              emissiveIntensity={
                textures.emissiveMap
                  ? (textures.emissiveIntensity ?? 0.7) + (selected ? 0.2 : hovered ? 0.1 : 0)
                  : selected
                    ? 0.2
                    : hovered
                      ? 0.1
                      : 0
              }
            />
          </mesh>

          {/* Cloud layer */}
          {textures.clouds && (
            <mesh ref={cloudRef} scale={[scale * 1.018, scale * 1.018, scale * 1.018]} raycast={noRaycast}>
              <sphereGeometry args={[planet.radius, 64, 64]} />
              <meshStandardMaterial
                map={textures.clouds}
                color={textures.cloudColor || '#ffffff'}
                transparent
                opacity={textures.cloudOpacity ?? 0.92}
                depthWrite={false}
                roughness={1}
                metalness={0}
              />
            </mesh>
          )}

          {/* Saturn's rings */}
          {planet.hasRings && <SaturnRings radius={planet.radius} />}
        </group>

        {/* Atmosphere rim glow */}
        {textures.atmosphere && (
          <Atmosphere
            radius={planet.radius}
            color={textures.atmosphere.color}
            intensity={textures.atmosphere.intensity}
          />
        )}

        {/* Moon */}
        {planet.name === 'Tierra' && moonTextures && (
          <Moon radius={0.27} distance={2.45} texture={moonTextures} />
        )}

        {selected && <SelectionRing radius={planet.radius} />}
      </group>
    </group>
  )
}
