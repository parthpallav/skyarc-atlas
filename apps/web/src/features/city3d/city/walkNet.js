/* eslint-disable */
// Atlas: the walkable road network for walk through. Pure functions, no three.js.
// A road is { pts: [[x, z], ...], half: half width in metres, name }. People may stand on the
// carriageway or on the footpath beside it (half width + margin).

export function buildWalkIndex(roads, cell = 50) {
  const segs = []
  const grid = new Map()
  const key = (cx, cz) => cx * 100003 + cz
  for (const r of roads) {
    for (let i = 1; i < r.pts.length; i++) {
      const [ax, az] = r.pts[i - 1], [bx, bz] = r.pts[i]
      const id = segs.length
      segs.push({ ax, az, bx, bz, half: r.half, name: r.name || '', type: r.type || '' })
      const x0 = Math.floor(Math.min(ax, bx) / cell), x1 = Math.floor(Math.max(ax, bx) / cell)
      const z0 = Math.floor(Math.min(az, bz) / cell), z1 = Math.floor(Math.max(az, bz) / cell)
      for (let cx = x0; cx <= x1; cx++)
        for (let cz = z0; cz <= z1; cz++) {
          const k = key(cx, cz)
          let l = grid.get(k)
          if (!l) grid.set(k, (l = []))
          l.push(id)
        }
    }
  }
  return { segs, grid, cell, key }
}

function closest(s, x, z) {
  const dx = s.bx - s.ax, dz = s.bz - s.az
  const len2 = dx * dx + dz * dz || 1
  const t = Math.max(0, Math.min(1, ((x - s.ax) * dx + (z - s.az) * dz) / len2))
  const px = s.ax + dx * t, pz = s.az + dz * t
  const len = Math.sqrt(len2)
  return { x: px, z: pz, dist: Math.hypot(x - px, z - pz), dx: dx / len, dz: dz / len }
}

// Segment ids in the cells within `rings` cells of (x, z), each cell ring by ring.
function* candidates(idx, x, z, maxRings) {
  const cx = Math.floor(x / idx.cell), cz = Math.floor(z / idx.cell)
  for (let ring = 0; ring <= maxRings; ring++) {
    const out = []
    for (let i = -ring; i <= ring; i++)
      for (let j = -ring; j <= ring; j++) {
        if (Math.max(Math.abs(i), Math.abs(j)) !== ring) continue
        const l = idx.grid.get(idx.key(cx + i, cz + j))
        if (l) out.push(...l)
      }
    yield { ring, ids: out }
  }
}

/** Closest point on any road centre line within maxDist, or null. */
export function nearestOnNet(idx, x, z, maxDist = 200) {
  const maxRings = Math.ceil(maxDist / idx.cell) + 1
  let best = null
  for (const { ring, ids } of candidates(idx, x, z, maxRings)) {
    for (const id of ids) {
      const s = idx.segs[id]
      const c = closest(s, x, z)
      if (!best || c.dist < best.dist) best = { ...c, half: s.half, name: s.name, type: s.type }
    }
    if (best && best.dist <= ring * idx.cell) break
  }
  return best && best.dist <= maxDist ? best : null
}

/**
 * Keeps (x, z) on a road or its footpath. A point inside any road's corridor is unchanged;
 * otherwise it is pulled to the edge of the nearest corridor, so walking into a wall slides
 * along the road instead of stopping. Returns null when no road is within 60 m.
 */
export function clampToCorridor(idx, x, z, margin = 4) {
  const maxRings = Math.ceil(70 / idx.cell) + 1
  let best = null
  for (const { ring, ids } of candidates(idx, x, z, maxRings)) {
    for (const id of ids) {
      const s = idx.segs[id]
      const c = closest(s, x, z)
      const limit = s.half + margin
      const excess = c.dist - limit
      if (!best || excess < best.excess) best = { ...c, limit, excess, name: s.name }
    }
    if (best && best.excess <= 0) break
  }
  if (!best || best.dist > 60 + best.limit) return null
  if (best.excess <= 0) return { x, z, name: best.name, dx: best.dx, dz: best.dz }
  const ux = (x - best.x) / best.dist, uz = (z - best.z) / best.dist
  return { x: best.x + ux * best.limit, z: best.z + uz * best.limit, name: best.name, dx: best.dx, dz: best.dz }
}

const TYPE_LABEL = { motorway: 'Main road', trunk: 'Main road', primary: 'Main road', secondary: 'Road', tertiary: 'Road', unclassified: 'Street', residential: 'Street', living_street: 'Street', service: 'Service lane' }

/** What to show for where you stand: its name, a named road close by, or the kind of road. */
export function roadLabel(here, nearNamed) {
  if (!here) return ''
  if (here.name) return here.name
  if (nearNamed?.name) return 'Near ' + nearNamed.name
  return TYPE_LABEL[here.type] || 'Street'
}
