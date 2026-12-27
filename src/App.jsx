import { useState, useMemo } from 'react'
import { Canvas } from '@react-three/fiber'
import { OrbitControls, Stars } from '@react-three/drei'
import './App.css'
import { PLANETS } from './data/planets'
import { XENARA } from './data/xenara'
import SolarSystem from './components/SolarSystem'

export default function App() {
  const [selected, setSelected] = useState('Tierra')
  const [follow, setFollow] = useState(true)

  const allBodies = useMemo(() => [...PLANETS, XENARA], [])
  const selectedPlanet = useMemo(
    () => allBodies.find((p) => p.name === selected) || PLANETS[2],
    [selected, allBodies],
  )

  const handleSelect = (name) => {
    setSelected(name)
    setFollow(true)
  }

  const handleClose = () => {
    setSelected(null)
    setFollow(false)
  }

  return (
    <div className="app">
      <div className="canvas-wrap">
        <Canvas
          camera={{ position: [0, 26, 62], fov: 55, near: 0.1, far: 2000 }}
          dpr={[1, 2]}
          gl={{ antialias: true, toneMappingExposure: 1.1 }}
        >
          <color attach="background" args={['#04070f']} />
          <ambientLight intensity={0.2} color="#6476a8" />

          <Stars radius={220} depth={80} count={5000} factor={4} saturation={0.2} fade speed={0.6} />

          <SolarSystem
            planets={PLANETS}
            selected={selected}
            onSelect={handleSelect}
            follow={follow}
            onUserInteract={() => setFollow(false)}
          />

          <OrbitControls
            enableDamping
            dampingFactor={0.06}
            minDistance={12}
            maxDistance={160}
            maxPolarAngle={Math.PI * 0.88}
            makeDefault
          />
        </Canvas>
      </div>

      <header className="hud">
        <div className="brand">
          <div className="eyebrow">Exploración interactiva</div>
          <h1>
            SISTEMA <span>SOLAR</span>
          </h1>
          <p>Un viaje en 3D por nuestro vecindario cósmico. Haz clic en un planeta para descubrir su historia.</p>
        </div>
        <div className="hint">
          <strong>Cómo explorar:</strong> arrastra para girar, usa la rueda para acercar y haz clic en un planeta para ver
          su información. No te pierdas <strong>Xenara</strong>: el planeta ficticio de los ovnis.
        </div>
      </header>

      <nav className="planet-nav" aria-label="Planetas">
        <div className="planet-nav-label">Planetas</div>
        {PLANETS.map((p) => (
          <button
            key={p.name}
            className={`nav-btn ${selected === p.name ? 'active' : ''}`}
            onClick={() => handleSelect(p.name)}
          >
            <span className="nav-dot" style={{ background: p.color, boxShadow: `0 0 8px ${p.color}` }} />
            <span className="nav-name">{p.name}</span>
          </button>
        ))}

        <div className="planet-nav-sep" />
        <button
          className={`nav-btn nav-btn-alien ${selected === XENARA.name ? 'active' : ''}`}
          onClick={() => handleSelect(XENARA.name)}
          title="Viajar a Xenara, el planeta ficticio de los ovnis"
        >
          <span className="nav-dot" style={{ background: XENARA.color, boxShadow: `0 0 10px ${XENARA.color}` }} />
          <span className="nav-name">🛸 Xenara · OVNIs</span>
        </button>
      </nav>

      <aside className={`info-panel ${selectedPlanet && selected ? 'visible' : ''}`} aria-live="polite">
        {selectedPlanet && (
          <>
            <div className="panel-header">
              <div className="planet-badge">
                <div
                  className="planet-dot"
                  style={{ background: selectedPlanet.color, boxShadow: `0 0 14px ${selectedPlanet.color}` }}
                />
                <div>
                  <div className="panel-kicker">{selectedPlanet.fictional ? 'Planeta ficticio · Zona OVNI' : 'Planeta seleccionado'}</div>
                  <h2>{selectedPlanet.name}</h2>
                </div>
              </div>
              <button className="close-btn" onClick={handleClose} aria-label="Cerrar panel" title="Cerrar">
                &times;
              </button>
            </div>

            <div className="stat-row">
              <span className="stat-label">Gravedad superficial</span>
              <span className="stat-value">
                {selectedPlanet.gravity.toString().replace('.', ',')}
                <span className="stat-unit">m/s²</span>
              </span>
            </div>

            <span className="section-label">Un poco de historia</span>
            <p className="history-text">{selectedPlanet.history}</p>

            <div className="panel-footer">
              <span className="dot" />
              <span>{selectedPlanet.fact}</span>
            </div>
          </>
        )}
      </aside>
    </div>
  )
}
