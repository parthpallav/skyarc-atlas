import { useMemo } from 'react'
import { Html } from '@react-three/drei'
import { fromLatLon } from './geometry.js'

// Named main places set up by an admin. Highlighted places get a tall beam, a large badge and
// their logo; the others are a smaller name tag so the city is readable.
export default function PlaceMarkers({ center, places = [], accent = '#6d28d9', activeId = null, onSelect }) {
  const placed = useMemo(() => places.map((p) => ({ ...p, pos: fromLatLon(center, p.latitude, p.longitude) })), [places, center])
  return placed.map((p) => {
    const on = p.highlight
    const active = p.id === activeId
    return (
      <group key={p.id} position={[p.pos[0], 0, p.pos[1]]}>
        {on && (
          <>
            <mesh position={[0, 55, 0]}>
              <cylinderGeometry args={[2.2, 2.2, 110, 12]} />
              <meshBasicMaterial color={accent} transparent opacity={0.55} />
            </mesh>
            <mesh rotation={[-Math.PI / 2, 0, 0]} position={[0, 1.4, 0]}>
              <ringGeometry args={[16, 24, 48]} />
              <meshBasicMaterial color={accent} transparent opacity={0.85} />
            </mesh>
          </>
        )}
        <Html center position={[0, on ? 128 : 24, 0]} zIndexRange={[19, 10]}>
          <div
            className={'place-tag' + (on ? ' hi' : '') + (active ? ' active' : '')}
            style={{ '--accent': accent }}
            onClick={() => onSelect?.(p.id)}
          >
            {on && (
              <span className="place-badge">
                {p.logo ? <img src={p.logo} alt="" draggable={false} /> : <b>{p.name.slice(0, 1)}</b>}
              </span>
            )}
            <span className="place-name">
              {p.name}
              {p.nameLocal ? <small>{p.nameLocal}</small> : null}
            </span>
          </div>
        </Html>
      </group>
    )
  })
}
