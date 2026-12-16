/* eslint-disable */
// From github.com/maruakshay/rajkot (MIT, Akshay Maru). See ../NOTICE.md.
import { useMemo } from 'react'
import { fromLatLon } from './geometry.js'
import { Pin } from './Sights.jsx'

// Skyarc's own sites on the city. Violet pins are our inventory. Sites in the plan being looked at
// are larger, amber and numbered in plan order. The selected site is pink.
export default function SiteMarkers({ center, sites = [], highlightIds = [], activeId = null, onSelect, accent = '#6d28d9' }) {
  const order = useMemo(() => new Map(highlightIds.map((id, i) => [id, i + 1])), [highlightIds])
  const placed = useMemo(() => sites.map((s) => ({ ...s, p: fromLatLon(center, s.latitude, s.longitude) })), [sites, center])
  return placed.map((s, i) => {
    const n = order.get(s.id)
    return (
      <Pin
        key={s.id}
        pos={s.p}
        label={s.name}
        number={n ?? null}
        seed={i}
        active={s.id === activeId}
        color={n ? '#ffb020' : accent}
        activeColor="#ff3d71"
        scale={n ? 1.45 : 1.1}
        labelClass={'site' + (n ? ' hi' : '') + (s.id === activeId ? ' active' : '')}
        onClick={() => onSelect?.(s.id)}
      />
    )
  })
}
