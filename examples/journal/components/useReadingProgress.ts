import { useRef, useEffect, useState } from 'react'

// Each article has a keyed reader. Measure its headings once, then update at most once per frame.
export function useReadingProgress(immersive: boolean) {
  const [active, setActive] = useState(0)
  const [focus, setFocus] = useState<string[]>([])
  const progress = useRef<HTMLDivElement>(null)
  useEffect(() => {
    const anchors = Array.from(document.querySelectorAll<HTMLElement>('[data-heading]'))
    const mainText = document.querySelector('article')

    const links = Array.from(document.querySelectorAll<HTMLElement>('[data-focus]'))
    let frame: number | undefined
    function onScroll() {
      if (frame !== undefined) return
      frame = requestAnimationFrame(() => {
        frame = undefined
        if (progress.current) {
          const start = immersive && mainText ? mainText.getBoundingClientRect().top + scrollY - 125 : 0
          const end =
            immersive && mainText
              ? mainText.getBoundingClientRect().bottom + scrollY
              : document.documentElement.scrollHeight
          const percent = Math.max(
            0,
            Math.min(1, (scrollY - start) / Math.max(1, end - start - innerHeight)),
          )
          progress.current.style.transform = 'scaleX(' + percent + ')'
        }
        const index = anchors.findLastIndex((el) => el.getBoundingClientRect().top < innerHeight * 0.38)
        setActive(Math.max(0, index))
        const visible = links.find(
          (el) =>
            el.getBoundingClientRect().bottom > innerHeight * 0.24 &&
            el.getBoundingClientRect().top < innerHeight * 0.7,
        )
        const ids = visible?.dataset.focus || ''
        setFocus((old) => (old.join(',') === ids ? old : ids.split(',').filter(Boolean)))
      })
    }

    const observer = new ResizeObserver(onScroll)
    if (mainText) observer.observe(mainText)
    window.addEventListener('scroll', onScroll, { passive: true })
    window.addEventListener('resize', onScroll)
    onScroll()
    return () => {
      observer.disconnect()
      if (frame !== undefined) cancelAnimationFrame(frame)
      window.removeEventListener('scroll', onScroll)
      window.removeEventListener('resize', onScroll)
    }
  }, [immersive])
  useEffect(() => {
    const current = document.querySelector<HTMLElement>('.toc a[aria-current]')
    const parent = current?.parentElement
    if (!parent || !current || innerWidth < 820) return
    const offset = current.offsetTop - parent.scrollTop
    if (offset < 48 || offset + current.clientHeight > parent.clientHeight) {
      parent.scrollTop = current.offsetTop - parent.clientHeight / 3
    }
  }, [active])

  return { active, focus, progress }
}
