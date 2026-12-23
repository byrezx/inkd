import type { Frame } from './stage'
import { glow, unit, noise, fade } from './light'

type Curve = [number, number, number, number, number, number, number, number]
const sky: Curve[] = [
  [-16, 331, 135, -100, 745, -10, 1018, 136],
  [-24, 157, 209, 466, 332, -138, 810, -35],
  [216, 0, 360, 131, 774, -19, 1215, 148],
  [874, -26, 1115, 69, 1223, 215, 1890, 144],
  [1030, -35, 1170, 54, 1422, 441, 1889, 151],
  [1245, -55, 1399, 176, 1812, 284, 1890, 502],
  [1485, -39, 1650, 62, 1699, 292, 1885, 321],
  [194, -23, 107, 105, 183, 153, -18, 431],
]
const lower: Curve[] = [
  [383, 890, 897, 624, 815, 1033, 1706, 671],
  [721, 862, 1272, 788, 1307, 815, 1900, 634],
  [1075, 872, 1386, 800, 1496, 606, 1900, 829],
  [1106, 846, 1474, 869, 1740, 682, 1890, 670],
]
const phoneSky: Curve[] = [
  [-11, 255, 161, -67, 211, 68, 615, 135],
  [-6, 109, 339, 341, 414, -127, 929, 123],
  [119, -16, 242, 44, 511, 154, 928, 83],
  [337, -17, 532, 153, 601, 266, 941, 129],
  [686, -29, 705, 156, 764, 191, 945, 280],
  [51, -15, 174, 119, 46, 192, -22, 248],
]
const phoneGround: Curve[] = [
  [80, 1804, 247, 1644, 581, 1846, 943, 1691],
  [272, 1830, 622, 1694, 603, 1785, 958, 1657],
  [429, 1815, 683, 1712, 764, 1769, 929, 1715],
]
function position(a: number, b: number, c: number, d: number, t: number) {
  const s = 1 - t
  return s * s * s * a + 3 * s * t * (s * b + t * c) + t * t * t * d
}
function filament(c: CanvasRenderingContext2D, curve: Curve, index: number, time: number) {
  const [x0, y0, x1, y1, x2, y2, x3, y3] = curve
  c.strokeStyle = '#ff622850'
  c.lineWidth = 1.1
  c.beginPath()
  c.moveTo(x0, y0)
  c.bezierCurveTo(x1, y1, x2, y2, x3, y3)
  c.stroke()
  const dir = index % 3 === 0 ? -1 : 1
  for (let j = 0; j < 2; j++) {
    let q = unit(noise(5 + index) + j * 0.49 + time * (0.154 + noise(8 * index) * 0.128))
    const intensity = fade(q * 10) * fade((1 - q) * 10)
    if (dir < 0) q = 1 - q
    const x = position(x0, x1, x2, x3, q),
      y = position(y0, y1, y2, y3, q)
    const back = q - dir * 0.097
    const tail = c.createLinearGradient(
      position(x0, x1, x2, x3, back),
      position(y0, y1, y2, y3, back),
      x,
      y,
    )
    tail.addColorStop(0, '#fc350000')
    tail.addColorStop(0.64, '#ff5920c0')
    tail.addColorStop(1, '#ffdf96')
    c.beginPath()
    for (let k = 0; k <= 12; k++) {
      const t = back + ((q - back) * k) / 12
      c.lineTo(position(x0, x1, x2, x3, t), position(y0, y1, y2, y3, t))
    }
    c.globalAlpha = intensity
    c.lineWidth = j ? 1.4 : 2.6
    c.strokeStyle = tail
    c.stroke()
    glow(c, 'gold', x, y, j ? 15 : 30, intensity * 0.92)
  }
}
export function signal(f: Frame) {
  const { c, t, top, portrait: p, pointerX, pointerY } = f
  c.globalCompositeOperation = 'lighter'
  c.save()
  c.translate(0, top)
  ;(p ? phoneSky : sky).forEach((curve, i) => filament(c, curve, i, t))
  c.restore()
  ;(p ? phoneGround : lower).forEach((curve, i) => filament(c, curve, 20 + i, t))
  const tx = p ? 175 : 369,
    ty = p ? 1496 : 360
  const axis = -1.16 + pointerX * 0.07
  // Successive wave fronts share their origin with the receiver feed.
  c.save()
  c.translate(tx, ty)
  c.rotate(axis)
  for (let i = 0; i < 6; i++) {
    const u = unit(t * 0.23 + i / 6)
    const radius = 20 + (p ? 256 : 326) * u
    const strength = fade(u * 8) * (1 - fade((u - 0.24) / 0.76))
    const angle = 0.61 + pointerY * 0.08
    const g = c.createLinearGradient(0, -radius * 0.59, 0, radius * 0.59)
    g.addColorStop(0, '#ff743100')
    g.addColorStop(0.5, '#ffb268')
    g.addColorStop(1, '#ff743100')
    c.beginPath()
    c.arc(0, 0, radius, -angle, angle)
    c.strokeStyle = g
    c.globalAlpha = strength * 0.76
    c.lineWidth = 1.55
    c.stroke()
    c.globalAlpha = strength * 0.18
    c.lineWidth = 5
    c.stroke()
  }
  c.restore()
  const flash = Math.pow(0.5 + 0.5 * Math.cos(t * 8.67), 3)
  glow(c, 'gold', tx, ty, 43 + 9 * flash, 0.7 + 0.27 * flash)
  glow(c, 'gold', tx, ty, 82, 0.43 + 0.35 * flash, 0.13)
  const towers = p
    ? [
        [272, 1662],
        [579, 1601],
        [639, 1627],
        [751, 1632],
      ]
    : [
        [578, 738],
        [1149, 646],
        [1257, 685],
        [1461, 681],
      ]
  towers.forEach(([x, y], i) => {
    const a = (0.5 + 0.5 * Math.cos(3 * t - i * 1.6)) ** 4
    glow(c, 'gold', x, y, 10 + 20 * a, 0.24 + 0.74 * a)
  })
}
