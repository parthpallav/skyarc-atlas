import { useMemo } from 'react'
import ScreenLabel from './ScreenLabel.jsx'
import Hoarding from './Hoarding.jsx'
import { placeTagSpec } from '@/lib/screen-label'
import { visiblePlaces } from '@/lib/hoarding'
import { fromLatLon } from './geometry.js'

// Main places set up by an admin. Highlighted places are a hoarding with their logo, named on hover.
// Others stay off the map unless picked.
export default function PlaceMarkers({ center, places = [], accent = '#6d28d9', activeId = null, onSelect }) {
  const placed = useMemo(() => visiblePlaces(places, activeId).map((p) => ({ ...p, pos: fromLatLon(center, p.latitude, p.longitude) })), [places, activeId, center])
  return placed.map((p) => {
    const active = p.id === activeId
    if (p.highlight) {
      return (
        <Hoarding
          key={p.id}
          pos={p.pos}
          logos={p.logo ? [p.logo] : []}
          label={p.nameLocal ? `${p.name} · ${p.nameLocal}` : p.name}
          active={active}
          frame={active ? '#0d9488' : accent}
          highlight
          onClick={() => onSelect?.(p.id)}
        />
      )
    }
    return (
      <group key={p.id} position={[p.pos[0], 0, p.pos[1]]}>
        <ScreenLabel
          position={[0, 24, 0]}
          zIndexRange={[19, 10]}
          spec={placeTagSpec({ place: p, accent, active })}
          onClick={() => onSelect?.(p.id)}
        />
      </group>
    )
  })
}
