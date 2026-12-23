import type { Frame } from './stage'
import { TAU, glow, noise, unit, fade } from './light'

let clouds: HTMLCanvasElement | undefined
// Build one translucent bank of mist from small, irregular billows.
function mist() {
  if (clouds) return clouds
  const image = document.createElement('canvas')
  image.width = 256
  image.height = 130
  const c = image.getContext('2d')!
  for (let i = 0; i < 270; i++) {
    const a = noise(i) * TAU,
      d = Math.sqrt(noise(i + 300))
    const x = 128 + Math.cos(a) * d * 101,
      y = 65 + Math.sin(a) * d * 36
    const r = 10 + noise(i + 600) * 21
    const g = c.createRadialGradient(x, y, 0, x, y, r)
    g.addColorStop(0, '#d2f8eb22')
    g.addColorStop(1, '#a3edd700')
    c.fillStyle = g
    c.fillRect(x - r, y - r, 2 * r, 2 * r)
  }
  clouds = image
  return image
}

function coach(c: CanvasRenderingContext2D, engine: boolean, last: boolean, axle: number) {
  const stroke = '#b6d9bd'
  c.lineWidth = 1.35
  c.strokeStyle = stroke
  c.fillStyle = '#051b19'
  c.fillRect(0, -9, 96, 5)
  // Each carriage includes its own frame, coupling and two rotating bogies.
  for (const offset of [13, 70]) {
    c.fillStyle = '#081b1b'
    c.fillRect(offset - 6, -8, 22, 5)
    for (const x of [offset, offset + 9]) {
      c.beginPath()
      c.arc(x, -3.6, 3.5, 0, TAU)
      c.fill()
      c.strokeStyle = '#749887'
      c.lineWidth = 0.8
      c.stroke()
      c.beginPath()
      c.moveTo(x, -3.6)
      c.lineTo(x + Math.cos(axle) * 2.5, -3.6 + Math.sin(axle) * 2.5)
      c.stroke()
    }
  }
  c.strokeStyle = stroke
  c.lineWidth = 1
  if (engine) {
    c.beginPath()
    c.moveTo(0, -7)
    c.lineTo(1, -21)
    c.lineTo(9, -36)
    c.lineTo(31, -36)
    c.lineTo(38, -31)
    c.lineTo(88, -30)
    c.lineTo(91, -6)
    c.closePath()
  } else {
    c.beginPath()
    c.roundRect(1, -29, 90, 22, 3)
  }
  const body = c.createLinearGradient(0, -32, 0, -6)
  body.addColorStop(0, '#436553')
  body.addColorStop(0.18, '#142b25')
  body.addColorStop(0.8, '#071c1a')
  body.addColorStop(1, '#233e33')
  c.fillStyle = body
  c.fill()
  c.stroke()
  c.fillStyle = '#cbd6ad'
  c.fillRect(2, -11, 88, 1)
  c.fillStyle = '#9db398'
  c.fillRect(engine ? 36 : 3, -29, engine ? 51 : 85, 1.4)
  c.fillStyle = '#081514'
  if (engine) {
    c.fillRect(41, -35, 10, 6)
    c.fillRect(63, -32, 19, 3)
    c.fillStyle = '#b2c7a1'
    c.fillRect(40, -36, 12, 1.5)
    c.fillStyle = '#edce85'
    c.fillRect(11, -30, 7, 8)
    c.fillRect(21, -30, 9, 8)
    for (let i = 0; i < 12; i++) {
      c.fillStyle = '#587261'
      c.fillRect(37 + i * 4, -24, 1.25, 11)
    }
    c.fillStyle = '#fddea1'
    c.fillRect(0, -17, 7, 4)
  } else {
    c.fillRect(4, -24, 84, 11)
    for (let i = 0; i < 10; i++) {
      c.fillStyle = noise(i + Number(last)) > 0.75 ? '#d8aa6b' : '#fff0b3'
      c.fillRect(6 + i * 8.3, -22, 5.8, 7.2)
    }
    glow(c, 'mint', 48, -19, 73, 0.34, 0.22)
    if (last) glow(c, 'gold', 91, -12, 12, 0.95)
  }
}

// The cut at either edge of the railway is concealed by foreground trees.
function treeline(c: CanvasRenderingContext2D, x: number, y: number, scale: number, direction: number) {
  c.save()
  c.translate(x, y)
  c.scale(scale * direction, scale)
  for (let k = 0; k < 14; k++) {
    const pos = k < 4 ? k * 7 - 10 : 20 + noise(k + 54) * 61
    const height = k < 4 ? 57 + noise(k + 44) * 22 : 20 + noise(k + 43) * 42
    const base = 8 - Math.max(0, pos) * 0.19 + noise(k + 26) * 5
    const width = height * (0.13 + noise(k + 32) * 0.09)
    c.beginPath()
    for (const side of [-1, 1]) {
      for (let j = 0; j <= 20; j++) {
        const i = side === -1 ? j : 20 - j
        const u = i / 20
        const spread = (0.55 + noise(i + side + 59 * k) * 0.45) * Math.sin(Math.pow(u, 1.4) * 2.7)
        c.lineTo(pos + side * width * spread, base - height * (1 - u))
      }
    }
    c.closePath()
    c.fillStyle = k % 3 === 0 ? '#0a2b23' : '#03221c'
    c.fill()
    c.strokeStyle = k % 3 === 0 ? '#71a990a0' : '#578c7599'
    c.lineWidth = 0.92
    c.stroke()
  }
  c.restore()
}

function crossing(f: Frame) {
  const { c, t, portrait: p } = f
  const start = p ? 184 : 411,
    end = p ? 716 : 1482
  const low = p ? 1722 : 699,
    high = p ? 1682 : 623
  const scale = p ? 0.604 : 1
  const slope = (high - low) / (end - start)
  const railY = (x: number) => low + (x - start) * slope
  // Constant speed in track space. A perspective divisor foreshortens
  // consecutive carriages towards the distant end of the bridge.
  const length = (end - start) / scale
  const phase = unit(0.245 + t / 18.6)
  const travel = (length + 470) * phase
  const perspective = (s: number) => end - (scale * s * 1.14) / (1 + (0.14 * s) / length)
  const lead = perspective(travel)
  const base = railY(lead)
  const visible = fade((lead - start) / 60 / scale) * fade((end - lead) / 45 / scale)
  const plume = mist()
  c.save()
  c.beginPath()
  c.moveTo(start, low + 6)
  c.lineTo(start - 30 * scale, low - 70 * scale)
  c.lineTo(end + 40 * scale, high - 70 * scale)
  c.lineTo(end, high + 5)
  c.closePath()
  c.clip()
  for (let j = 3; j >= 0; j--) {
    const front = perspective(travel - 95 * j),
      rear = perspective(travel - 95 * (j + 1))
    const size = (rear - front) / 95
    if (front > end + 20 || rear < start - 20) continue
    c.save()
    c.translate(front, railY(front))
    c.rotate(Math.atan(slope))
    c.scale(size, size)
    coach(c, j === 0, j === 3, -travel / 3.5)
    c.restore()
  }
  if (visible > 0) {
    c.save()
    c.translate(lead, base)
    c.rotate(Math.atan(slope))
    c.scale(scale, scale)
    const beam = c.createRadialGradient(0, -16, 2, 0, -16, 147)
    beam.addColorStop(0, '#ffe59994')
    beam.addColorStop(1, '#fed67700')
    c.globalAlpha = visible
    c.beginPath()
    c.moveTo(0, -19)
    c.lineTo(-152, -41)
    c.lineTo(-152, 4)
    c.lineTo(0, -13)
    c.fillStyle = beam
    c.fill()
    c.restore()
  }
  c.restore()
  if (visible > 0) {
    const headSize = (perspective(travel - 95) - lead) / 95
    glow(c, 'mint', lead + 1, base - 15 * headSize, 52 * scale, visible)
    glow(c, 'mint', lead, base - 15 * headSize, 83 * scale, visible * 0.83, 0.14)
  }
  // Exhaust remains in world space after the locomotive has passed.
  for (let j = 0; j < 24; j++) {
    const age = unit(t / 3.2 + j / 24)
    const emission = travel - (age * (length + 470) * 3.2) / 18.6
    const x = perspective(emission - 45)
    if (x < start || x > end) continue
    const size = (18 + age * 140) * scale
    c.globalAlpha = 0.48 * (1 - age) ** 2 * fade((end - x) / 35)
    const posX = x + scale * (age * 56 + Math.sin(2 * t + age * 7) * 11)
    const posY = railY(x) - scale * (34 + age * 93 + age * Math.sin(age * 19 + t) * 14)
    c.drawImage(plume, posX - size / 2, posY - size * 0.28, size, size * 0.56)
  }
  c.globalAlpha = 1
  treeline(c, start, low, scale, -1)
  treeline(c, end, high, scale, 1)
}
export function rail(f: Frame) {
  const { c, t, portrait: p, width: w, height: h, top, pointerX } = f
  const vapor = mist()
  for (let j = 0; j < 9; j++) {
    const u = unit(noise(11 + j) + t * (0.015 + noise(j) * 0.009))
    const size = w * (0.22 + 0.26 * noise(70 + j))
    const y =
      j < 3 ? top + (p ? 78 : 43) + noise(j + 40) * 58 : h - (p ? 190 : 290) + noise(j + 54) * 125
    c.globalAlpha = 0.086 + 0.12 * noise(j + 78)
    c.drawImage(
      vapor,
      u * (w + size) - size + pointerX * 13,
      y + Math.sin(u * 16 + j) * 30 - size * 0.095,
      size,
      size * 0.19,
    )
  }
  c.globalAlpha = 1
  crossing(f)
  for (let i = 0; i < 4; i++) {
    const u = unit(t * 0.028 + noise(25 + i))
    const size = w * 0.25
    c.globalAlpha = 0.26
    c.drawImage(vapor, u * (w + size) - size, h - size * 0.15 + i * 14, size, size * 0.21)
  }
  c.globalAlpha = 1
  // A small flock banks along the valley at dusk.
  for (let j = 0; j < 7; j++) {
    const u = unit(t * 0.041 + noise(j + 10) * 0.087 + 0.098)
    const x = u * w
    const y = top + (p ? 360 : 145) + Math.sin(u * TAU + 1.7) * 56 + noise(80 + j) * 47
    const beat = t * (5.5 + noise(37 + j)) + j * 7.9
    const wing = Math.sin(beat) * 0.78 - 0.12
    c.save()
    c.translate(x, y)
    const size = (p ? 8 : 6) + noise(j + 53) * 6
    c.scale(size, size)
    c.globalAlpha =
      (0.4 + noise(14 + j) * 0.45) *
      fade(u * 10) *
      fade((1 - u) * 10) *
      (p ? 1 : 0.28 + 0.72 * fade((Math.abs(u - 0.5) - 0.12) * 8))
    c.fillStyle = '#b6e2cc'
    c.beginPath()
    c.moveTo(-1, wing)
    c.quadraticCurveTo(-0.62, wing * 0.32 - 0.22, 0, 0)
    c.quadraticCurveTo(0.36, wing * 0.35 - 0.25, 1, wing)
    c.quadraticCurveTo(0.35, wing * 0.22 - 0.08, 0, 0.23)
    c.quadraticCurveTo(-0.56, wing * 0.28 - 0.08, -1, wing)
    c.fill()
    c.restore()
  }
}
