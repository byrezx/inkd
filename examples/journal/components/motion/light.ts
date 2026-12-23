export const TAU = Math.PI * 2
export const unit = (v: number) => v - Math.floor(v)
export const clamp = (v: number) => Math.min(1, Math.max(0, v))
export const fade = (v: number) => {
  const p = clamp(v)
  return p * p * (3 - 2 * p)
}
export const noise = (v: number) => unit(Math.sin(47.88 * v + 143.51) * 12345.67)

const cores = {
  ice: ['#ffffff', '#d8fcff', '#41b9ff', '#236fff'],
  gold: ['#fffde5', '#fff4ad', '#ff942b', '#ff3b09'],
  mint: ['#feffe0', '#fffbab', '#ffcf68', '#b9f4bb'],
}
type Hue = keyof typeof cores
const stamps = new Map<Hue, HTMLCanvasElement>()
function light(hue: Hue) {
  const existing = stamps.get(hue)
  if (existing) return existing
  const sprite = document.createElement('canvas')
  sprite.width = sprite.height = 128
  const c = sprite.getContext('2d')!,
    colors = cores[hue]
  const g = c.createRadialGradient(64, 64, 0, 64, 64, 64)
  g.addColorStop(0, colors[0])
  g.addColorStop(0.065, colors[1])
  g.addColorStop(0.18, colors[2] + '94')
  g.addColorStop(0.45, colors[3] + '39')
  g.addColorStop(1, colors[3] + '00')
  c.fillStyle = g
  c.fillRect(0, 0, 128, 128)
  stamps.set(hue, sprite)
  return sprite
}
export function glow(
  c: CanvasRenderingContext2D,
  hue: Hue,
  x: number,
  y: number,
  r: number,
  a = 1,
  aspect = 1,
) {
  c.globalAlpha = clamp(a)
  c.drawImage(light(hue), x - r, y - r * aspect, 2 * r, 2 * r * aspect)
  c.globalAlpha = 1
}
