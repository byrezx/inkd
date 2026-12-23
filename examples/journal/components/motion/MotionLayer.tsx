'use client'
import { readPreference } from '../preference'
import { Pause, Play } from 'lucide-react'
import { useEffect, useRef, useState } from 'react'
import type { Lang, Story } from '../../../../contracts/model'
import { mount } from './stage'

export type Motion = NonNullable<NonNullable<Story['artwork']>['motion']>
const preference = 'inkd.cover.paused'

export function MotionLayer({
  config,
  lang,
  blocked,
}: {
  config: Motion
  lang: Lang
  blocked: boolean
}) {
  const canvas = useRef<HTMLCanvasElement>(null)
  const stage = useRef<ReturnType<typeof mount>>(undefined)
  const [playing, setPlaying] = useState(false)
  const [ready, setReady] = useState(false)
  useEffect(() => {
    const node = canvas.current!
    const view = mount(node, config)
    if (!view) return
    stage.current = view
    const reduced = matchMedia('(prefers-reduced-motion: reduce)')
    function apply() {
      let paused = false
      try {
        paused = readPreference(preference) === 'yes'
      } catch {}
      setPlaying(!reduced.matches && !paused)
    }
    reduced.addEventListener('change', apply)
    apply()
    setReady(true)
    return () => {
      reduced.removeEventListener('change', apply)
      view.destroy()
      stage.current = undefined
    }
  }, [config])
  useEffect(() => {
    stage.current?.play(playing && !blocked)
  }, [playing, blocked, config])
  const label =
    lang === 'fa'
      ? playing
        ? 'توقف پویانمایی جلد'
        : 'پخش پویانمایی جلد'
      : playing
        ? 'Pause cover animation'
        : 'Play cover animation'
  const Icon = playing ? Pause : Play
  return (
    <>
      <canvas ref={canvas} className="motionLayer" data-scene={config.scene} aria-hidden="true" />
      {ready && (
        <button
          className="motionSwitch"
          title={label}
          aria-label={label}
          onClick={() => {
            try {
              localStorage.setItem(preference, playing ? 'yes' : 'no')
            } catch {}
            setPlaying(!playing)
          }}
        >
          <Icon size={15} fill="currentColor" strokeWidth={1.3} />
        </button>
      )}
    </>
  )
}
