import type { Motion } from './MotionLayer'
import { engraving } from './engraving'
import { signal } from './signal'
import { rail } from './rail'

export interface Frame {
  c: CanvasRenderingContext2D
  portrait: boolean
  t: number
  width: number
  height: number
  top: number
  pointerX: number
  pointerY: number
}

const painters = { engraving, signal, rail }
export function mount(canvas: HTMLCanvasElement, config: Motion) {
  const c = canvas.getContext('2d')
  const root = canvas.parentElement!
  const img = root.querySelector('picture img')
  if (!c || !img) return
  const portrait = matchMedia('(max-aspect-ratio: 1/1)')
  const frame: Frame = {
    c,
    portrait: false,
    t: 0,
    width: 0,
    height: 0,
    top: 0,
    pointerX: 0,
    pointerY: 0,
  }
  let x = 0,
    y = 0,
    sx = 1,
    sy = 1,
    px = 0,
    py = 0
  let active = false,
    visible = false,
    raf = 0,
    last = 0,
    disposed = false
  const paint = painters[config.scene]
  function draw() {
    c!.setTransform(1, 0, 0, 1, 0, 0)
    c!.clearRect(0, 0, canvas.width, canvas.height)
    c!.save()
    c!.setTransform(sx, 0, 0, sy, x, y)
    paint(frame)
    c!.restore()
  }
  // Match the exact crop of the static artwork, including the two tablet layers.
  function resize() {
    const { width: w, height: h } = canvas.getBoundingClientRect()
    if (!w || !h) return
    const dpr = Math.min(devicePixelRatio, 2, Math.sqrt(2350000 / (w * h)))
    canvas.width = Math.round(w * dpr)
    canvas.height = Math.round(h * dpr)
    const vertical = portrait.matches
    const style = getComputedStyle(img!)
    const [ax, ay] = style.objectPosition.split(' ').map((v) => parseFloat(v) * 0.01)
    const W = vertical ? 900 : 1860,
      H = vertical ? 1800 : 846
    const fill = style.objectFit === 'fill'
    const zoom = Math.max(w / W, h / H)
    sx = fill ? canvas.width / W : zoom * dpr
    sy = fill ? canvas.height / H : zoom * dpr
    x = (canvas.width - W * sx) * ax
    y = (canvas.height - H * sy) * ay
    frame.portrait = vertical
    frame.width = W
    frame.height = H
    frame.top = vertical ? -y / sy : 0
    draw()
  }
  function animate(now: number) {
    raf = requestAnimationFrame(animate)
    if (!last) {
      last = now
      return
    }
    if (now - last < 1000 / 30 - 1) return
    const dt = Math.min(0.08, (now - last) / 1000)
    last = now
    frame.t += dt * config.speed
    const damping = 1 - Math.exp(-dt * 3)
    frame.pointerX += (px - frame.pointerX) * damping
    frame.pointerY += (py - frame.pointerY) * damping
    draw()
  }
  function sync() {
    const running = active && visible && !document.hidden && !disposed
    if (running && !raf) {
      last = 0
      raf = requestAnimationFrame(animate)
    }
    if (!running && raf) {
      cancelAnimationFrame(raf)
      raf = 0
    }
  }
  function track(event: PointerEvent) {
    if (event.pointerType !== 'mouse' || !raf) return
    const box = canvas.getBoundingClientRect()
    px = (2 * (event.clientX - box.left)) / box.width - 1
    py = (2 * (event.clientY - box.top)) / box.height - 1
  }
  function leave() {
    px = 0
    py = 0
  }
  const observer = new IntersectionObserver(([entry]) => {
    visible = entry.isIntersecting
    sync()
  })
  observer.observe(canvas)
  const sizes = new ResizeObserver(resize)
  sizes.observe(canvas)
  root.addEventListener('pointermove', track, { passive: true })
  root.addEventListener('pointerleave', leave)
  document.addEventListener('visibilitychange', sync)
  window.addEventListener('resize', resize)
  resize()
  return {
    play(enable: boolean) {
      active = enable
      sync()
    },
    destroy() {
      disposed = true
      sync()
      observer.disconnect()
      sizes.disconnect()
      window.removeEventListener('resize', resize)
      root.removeEventListener('pointermove', track)
      root.removeEventListener('pointerleave', leave)
      document.removeEventListener('visibilitychange', sync)
    },
  }
}
