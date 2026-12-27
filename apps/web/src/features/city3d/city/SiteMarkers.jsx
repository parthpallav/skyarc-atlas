/* eslint-disable */
// From github.com/maruakshay/rajkot (MIT, Akshay Maru). See ../NOTICE.md.
import { useMemo } from 'react'
import { fromLatLon } from './geometry.js'
import Hoarding from './Hoarding.jsx'
import { boardStyle } from '@/lib/hoarding'

// Skyarc's sites on the city, each drawn as a hoarding with its brand logo. All are highlighted until a
// plan is picked; then its sites are amber and numbered in plan order. The selected site is pink.
export default function SiteMarkers({ center, sites = [], highlightIds = [], activeId = null, onSelect, accent = '#6d28d9' }) {
  const order = useMemo(() => new Map(highlightIds.map((id, i) => [id, i + 1])), [highlightIds])
  const placed = useMemo(() => sites.map((s) => ({ ...s, p: fromLatLon(center, s.latitude, s.longitude) })), [sites, center])
  return placed.map((s) => {
    const n = order.get(s.id)
    const active = s.id === activeId
    return (
      <Hoarding
        key={s.id}
        pos={s.p}
        logos={s.logos}
        logoSeconds={s.logoSeconds}
        logoFit={s.logoFit}
        widthFt={s.widthFt}
        heightFt={s.heightFt}
        faces={s.faces}
        iconKind={s.iconKind}
        label={s.name}
        number={n ?? null}
        active={active}
        {...boardStyle({ active, inPlan: Boolean(n), planPicked: order.size > 0, accent, featured: s.featured })}
        labelClass={'site' + (n ? ' hi' : '') + (active ? ' active' : '')}
        onClick={() => onSelect?.(s.id)}
      />
    )
  })
}
