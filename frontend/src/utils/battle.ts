import type { PeriodDataSlice } from "@/types"

const dayMs = 86400000
const day = (date: string) => Math.floor(Date.parse(date) / dayMs)
const hash = (id: string) =>
  Array.from(id).reduce((n, c) => (Math.imul(n, 31) + c.charCodeAt(0)) >>> 0, 71)
const fract = (v: number) => v - Math.floor(v)
export const createBattle = (slice: PeriodDataSlice, me: string, width = 360, height = 480) => {
  const events = new Map<number, Array<[string, number]>>()
  let start = Infinity,
    end = -Infinity
  for (const [id, points] of Object.entries(slice.dailyByUser)) {
    for (const p of points) {
      const d = day(p.date)
      if (!Number.isFinite(d)) continue
      start = Math.min(start, d)
      end = Math.max(end, d)
      const entries = events.get(d) ?? []
      entries.push([id, p.count])
      events.set(d, entries)
    }
  }
  if (!events.size) start = end = 0
  const spawn = (id: string) => {
    const seed = hash(id)
    const angle = seed * 2.39996
    return {
      id,
      name: slice.users[id]?.first_name || id,
      color: ["#72f4d3", "#ffa2c7", "#ac9aff", "#ffb66b", "#73dfff", "#ffec68"][seed % 6],
      squeeze: 0,
      spring: 0,
      axis: 0,
      rest: 0,
      eatenBy: "",
      x: (width * (1 + 4 * fract(seed * 0.618034))) / 6,
      y: (height * (1 + 4 * fract(seed * 0.3712))) / 6,
      vx: Math.cos(angle) * 0.7,
      vy: Math.sin(angle) * 0.7,
      r: 4,
      target: 0,
      count: 0,
      pulse: 0
    }
  }
  let tick = 0,
    last = start - 1
  const frames = 3000
  const totals = new Map<string, number>()
  const actors = new Map<string, ReturnType<typeof spawn>>()
  let leaders: Array<[string, number]> = []
  const update = (d: number) => {
    for (let i = last + 1; i <= d; i++) {
      for (const [id, n] of events.get(i - 14) ?? []) {
        const v = (totals.get(id) || 0) - n
        if (v <= 0) totals.delete(id)
        else totals.set(id, v)
      }
      for (const [id, n] of events.get(i) ?? []) totals.set(id, (totals.get(id) || 0) + n)
    }
    last = d
    leaders = [...totals].sort((a, b) => b[1] - a[1]).slice(0, 22)
    if (totals.has(me) && !leaders.some(([id]) => id === me))
      leaders.push([me, totals.get(me) || 0])
    const sum = leaders.reduce((s, [, n]) => s + n, 0)
    for (const a of actors.values()) a.target = 0
    for (const [id, n] of leaders) {
      const a = actors.get(id) || spawn(id)
      if (id === leaders[0]?.[0]) a.rest = 0
      a.target = Math.min(78, 9 + 111 * Math.sqrt(n / sum))
      if (n > a.count) a.pulse = 1
      a.count = n
      actors.set(id, a)
    }
  }
  const advance = (target: number) => {
    if (target < tick - 1) {
      tick = 0
      last = start - 1
      actors.clear()
      totals.clear()
    }
    while (tick <= target) {
      const d = start + Math.floor(((end - start) * tick) / frames)
      if (d !== last) update(d)
      for (const a of actors.values()) {
        a.spring = (a.spring - a.squeeze * 0.115) * 0.78
        a.squeeze += a.spring
        a.pulse *= 0.95
        if (a.rest > 0) {
          a.rest--
          const eater = actors.get(a.eatenBy)
          if (a.rest > 24) {
            if (eater) {
              a.x += (eater.x - a.x) * 0.16
              a.y += (eater.y - a.y) * 0.16
            }
            a.r *= 0.84
          } else a.r = 0
          if (!a.rest) {
            a.x = a.vx > 0 ? 0 : width
            a.y = 40 + (height - 80) * fract(hash(a.id) * 0.374 + tick * 0.003)
          }
          continue
        }
        a.r += (a.target - a.r) * 0.05
        const angle = tick * 0.018 + hash(a.id) * 0.01 + a.y * 0.012
        a.vx += Math.sin(angle) * 0.003
        a.vy += Math.cos(angle) * 0.003
        const speed = Math.hypot(a.vx, a.vy) || 1
        const drag = Math.min(1.65 / speed, 1 + 0.025 * ((0.94 - a.r * 0.006) / speed - 1))
        a.vx *= drag
        a.vy *= drag

        if (a.r < 1 && !a.target) {
          actors.delete(a.id)
          continue
        }
        a.x += a.vx
        a.y += a.vy
      }
      const all = [...actors.values()].filter((a) => !a.rest)
      for (let i = 0; i < all.length; i++) {
        const a = all[i]
        for (let j = i + 1; j < all.length && !a.rest; j++) {
          const b = all[j]
          if (b.rest) continue
          const dx = b.x - a.x,
            dy = b.y - a.y,
            d = Math.hypot(dx, dy)
          const gap = d - a.r - b.r
          if (gap > 12) continue
          const nx = d ? dx / d : 1,
            ny = d ? dy / d : 0
          const [big, small] = a.r > b.r ? [a, b] : [b, a]
          if (
            small.id !== leaders[0]?.[0] &&
            big.r > 1.65 * small.r &&
            small.r > 9 &&
            small.r > small.target * 0.8 &&
            big.target > 0
          ) {
            const sign = big === a ? 1 : -1
            small.vx -= sign * nx * 0.08
            small.vy -= sign * ny * 0.08
            if (gap < -small.r * 0.42) {
              small.rest = 44
              small.eatenBy = big.id
              big.r = Math.sqrt(big.r ** 2 + small.r ** 2 * 0.8)
              big.pulse = 1
              const transfer = (0.65 * small.r ** 2) / (big.r ** 2 + small.r ** 2)
              big.vx += (small.vx - big.vx) * transfer
              big.vy += (small.vy - big.vy) * transfer
              big.squeeze = 0.12
              big.spring = 0
              big.axis = Math.atan2(dy, dx)
            }
            continue
          }
          if (gap >= 0) continue
          const weight = b.r ** 2 / (a.r ** 2 + b.r ** 2)
          const impact = Math.max(0, (a.vx - b.vx) * nx + (a.vy - b.vy) * ny)
          if (impact > 0.25) {
            a.spring = b.spring = 0
            a.squeeze = b.squeeze = Math.min(0.18, impact * 0.115)
            a.axis = b.axis = Math.atan2(dy, dx)
          }
          a.x += nx * gap * weight
          a.y += ny * gap * weight
          b.x -= nx * gap * (1 - weight)
          b.y -= ny * gap * (1 - weight)
          a.vx -= nx * impact * 1.85 * weight
          a.vy -= ny * impact * 1.85 * weight
          b.vx += nx * impact * 1.85 * (1 - weight)
          b.vy += ny * impact * 1.85 * (1 - weight)
        }
        for (const axis of ["x", "y"] as const) {
          const limit = axis === "x" ? width : height
          const v = axis === "x" ? "vx" : "vy"
          if (a[axis] < a.r || a[axis] > limit - a.r) {
            const sign = a[axis] < a.r ? 1 : -1
            if (a[v] * sign < 0) {
              a.spring = 0
              a.squeeze = Math.min(0.14, Math.abs(a[v]) * 0.15)
              a.axis = axis === "x" ? 0 : Math.PI / 2
            }
            a[v] = sign * Math.abs(a[v]) * 0.96
            a[axis] = sign > 0 ? a.r : limit - a.r
          }
        }
      }
      tick++
    }
    return {
      winners:
        target === frames
          ? [...totals]
              .filter(([, n]) => n === leaders[0]?.[1])
              .map(([id]) => ({ id, name: slice.users[id]?.first_name || id }))
          : [],
      date: new Date(last * dayMs).toISOString().slice(0, 10),
      actors: [...actors.values()],
      leaders: leaders
        .slice(0, 3)
        .map(([id]) => actors.get(id)!)
        .filter(Boolean)
    }
  }
  return { advance, frames }
}
