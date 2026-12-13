import type { PeriodDataSlice } from "@/types"

const dayMs = 86400000
const day = (date: string) => Math.floor(Date.parse(date) / dayMs)
const hash = (id: string) =>
  Array.from(id).reduce((n, c) => (Math.imul(n, 31) + c.charCodeAt(0)) >>> 0, 71)
const fract = (v: number) => v - Math.floor(v)
export const createBattle = (slice: PeriodDataSlice, me: string) => {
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
      color: "hsl(" + ((seed * 137.508) % 360) + " 88% 60%)",
      x: 60 + 240 * fract(seed * 0.618034),
      y: 80 + 320 * fract(seed * 0.3712),
      vx: Math.cos(angle) * 1.3,
      vy: Math.sin(angle) * 1.3,
      r: 4,
      target: 0,
      count: 0,
      pulse: 0
    }
  }
  let tick = 0,
    last = start - 1
  const frames = 1500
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
        a.r += (a.target - a.r) * 0.085
        a.pulse *= 0.91
        if (a.r < 1 && !a.target) {
          actors.delete(a.id)
          continue
        }
        a.x += a.vx
        a.y += a.vy
        if (a.x < a.r || a.x > 360 - a.r) a.vx *= -1
        if (a.y < a.r || a.y > 480 - a.r) a.vy *= -1
        a.x = Math.max(a.r, Math.min(360 - a.r, a.x))
        a.y = Math.max(a.r, Math.min(480 - a.r, a.y))
      }
      const all = [...actors.values()]
      for (let i = 0; i < all.length; i++)
        for (const b of all.slice(i + 1)) {
          const a = all[i],
            dx = b.x - a.x,
            dy = b.y - a.y,
            dist = Math.hypot(dx, dy) || 0.01
          if (dist > a.r + b.r) continue
          const [big, small] = a.r > b.r ? [a, b] : [b, a]
          if (big.r > 1.45 * small.r && dist < big.r) {
            big.r = Math.sqrt(big.r ** 2 + small.r ** 2 * 0.6)
            small.r *= 0.32
            small.pulse = 1
            small.x = 360 - small.x
            small.y = 480 - small.y
            big.pulse = 1
          } else if (big.r <= 1.45 * small.r) {
            const push = (a.r + b.r - dist) * 0.5
            a.x -= (dx / dist) * push
            b.x += (dx / dist) * push
            a.y -= (dy / dist) * push
            b.y += (dy / dist) * push
            const v = ((a.vx - b.vx) * dx + (a.vy - b.vy) * dy) / dist
            if (v > 0) {
              a.vx -= (v * dx) / dist
              b.vx += (v * dx) / dist
              a.vy -= (v * dy) / dist
              b.vy += (v * dy) / dist
            }
          }
        }
      tick++
    }
    return {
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
