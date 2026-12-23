import type { Frame } from './stage'
import { TAU, glow, noise, unit } from './light'

// An engine-turned rosette. The two pens turn in opposite directions.
let spiro: Path2D | undefined
function rosette(c: CanvasRenderingContext2D, x: number, y: number, r: number, t: number) {
  if (!spiro) {
    spiro = new Path2D()
    for (let i = 0; i <= 1800; i++) {
      const u = (i * TAU) / 1800
      const d = 0.8 + 0.2 * Math.cos(16 * u)
      spiro.lineTo(d * Math.cos(u), d * Math.sin(u))
    }
  }
  c.save()
  c.translate(x, y)
  c.scale(r, r)
  c.lineWidth = 1.05 / r
  for (let layer = 0; layer < 2; layer++) {
    c.save()
    c.rotate(layer === 0 ? t * 0.079 : -t * 0.054)
    for (let k = 0; k < 9; k++) {
      c.strokeStyle = k === 0 ? '#bfeaffad' : '#67bfff4f'
      c.stroke(spiro)
      c.rotate(0.014)
      c.scale(0.974, 0.974)
    }
    c.restore()
  }
  c.restore()
}

function ribbon(f: Frame, lower: boolean) {
  const { c, t, width: w, height: h, portrait: p, top, pointerX, pointerY } = f
  const baseline = lower ? h - (p ? 43 : 39) : top + (p ? 100 : 78)
  const amp = p ? 49 : 36
  const steps = p ? 92 : 160
  const lines = lower ? 25 : 16
  const phase = t * 0.86 + pointerX * 0.64
  const cycles = p ? 1.18 : 1.74
  // Project a twisting strip of parallel filaments. Its edges catch more light.
  for (let j = 0; j < lines; j++) {
    const q = j / (lines - 1),
      v = 2 * q - 1
    const sheen = 0.5 + 0.5 * Math.cos(q * 8 - t * 1.2)
    c.strokeStyle = lower && j === 0 ? '#ff674d' : j % 6 === 0 ? '#d7ffff' : '#53bfff'
    c.globalAlpha = j === 0 ? 0.9 : 0.16 + sheen * 0.47
    c.lineWidth = j === 0 ? 1.85 : 0.82 + sheen * 0.6
    c.beginPath()
    for (let i = 0; i <= steps; i++) {
      const u = i / steps
      const d = u * TAU * cycles
      const a = d * 0.98 + phase
      const z = Math.sin(a) * v
      const x = w * u + z * 17 * Math.sin(u * Math.PI)
      const y =
        baseline +
        amp *
          (Math.sin(d * 1.34 - phase * 0.76) * 0.76 +
            v * Math.cos(a) * 1.14 +
            Math.cos(d * 0.76 + t * 0.58) * 0.56) +
        pointerY * 18 +
        z * 4 +
        (lower ? 0 : Math.cos(u * TAU) * 57)
      c.lineTo(x, y)
    }
    c.stroke()
  }
  c.globalAlpha = 1
}
export function engraving(f: Frame) {
  const { c, t, portrait: p, width: w, height: h, top, pointerX } = f
  c.globalCompositeOperation = 'lighter'
  ribbon(f, false)
  ribbon(f, true)
  rosette(c, p ? 66 : 70, top + (p ? 69 : 90), p ? 243 : 351, t + pointerX * 1.7)
  rosette(c, p ? 853 : 1836, top + (p ? 164 : 232), p ? 194 : 236, -t)
  // A moving reflection crosses the vertical fins; the skyline itself stays fixed.
  const sweep = unit(t / 7 + 0.24)
  for (let i = 0; i < 24; i++) {
    const q = i / 23,
      strength = Math.exp(-(((sweep * 1.4 - 0.2 - q) * 5.5) ** 2))
    if (strength < 0.018) continue
    const bx = p ? 657 + q * 134 : 1303 + q * 323
    const by = p ? 1696 - q * 61 : 732 - 129 * q
    const tx = p ? 694 + q * 90 : 1370 + q * 256
    const ty = p ? 1556 - 70 * q : 464 - 228 * q
    const g = c.createLinearGradient(tx, ty, bx, by)
    g.addColorStop(0, '#b3f5ff10')
    g.addColorStop(0.55, '#a7e9ffab')
    g.addColorStop(1, '#5eadff00')
    c.globalAlpha = 0.48 * strength
    c.strokeStyle = g
    c.lineWidth = p ? 2 : 4
    c.beginPath()
    c.moveTo(bx, by)
    c.lineTo(tx, ty)
    c.stroke()
  }
  c.globalAlpha = 1
  const tx = p ? 119 : 188,
    ty = p ? 1560 : 490
  glow(c, 'ice', tx, ty, 19 + 5 * Math.sin(2 * t), 0.68 + 0.3 * Math.cos(t * 2.2))
  for (let i = 0; i < 66; i++) {
    const x = noise(i) * w
    if (x > w * 0.61) continue
    const y = h - (p ? 63 : 74) - noise(i * 9 + 14) * (p ? 50 : 92)
    glow(
      c,
      'ice',
      x,
      y,
      5 + noise(i + 8) * 7,
      0.18 + 0.6 * (0.5 + 0.5 * Math.sin(t * 1.48 + 55 * i)) ** 3,
    )
  }
  for (let k = 0; k < 34; k++) {
    const u = unit(noise(k * 3) + t * (0.014 + noise(k + 3) * 0.023))
    const upper = k % 2 === 0
    const y =
      (upper ? top + 74 : h - 48) +
      Math.sin(10 * u + t * 0.41 + 3.5 * k) * 43 +
      (upper ? 1 : -1) * noise(k + 47) * 60
    glow(c, 'ice', w * u, y, 9 + 12 * noise(k * 4), 0.48 + 0.32 * Math.cos(k + t * 1.6))
  }
}
