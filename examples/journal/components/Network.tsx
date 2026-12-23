'use client'
import { useMemo, useRef, useState } from 'react'
import { Vector3, Euler, PerspectiveCamera } from 'three'
import {
  Minus,
  Plus,
  RotateCcw,
  ArrowUpLeft,
  ArrowUpRight,
  ChevronLeft,
  ChevronRight,
  Move3d,
} from 'lucide-react'
import type { Network, Lang } from '../../../contracts/model'
import { normalize, number } from '../reader'

type Node = Network['nodes'][number]
type Point = Node & { x: number; y: number; z: number; r: number }
const name = (n: Node, lang: Lang) => (lang === 'fa' ? (n.fa ?? n.n ?? n.en) : n.en)
function coordinates(data: Network) {
  // Start each community around its own center, then separate close neighbors in 3D.
  const groups = Object.keys(data.sections)
  const positions = data.nodes.map((n, i) => {
    const degree = data.edges.filter((e) => e.a === n.id || e.b === n.id).length
    const phi = i * 2.399963
    const group = groups.indexOf(n.sec)
    const theta = (group * 2 * Math.PI) / Math.max(1, groups.length - 1) + 0.44
    const r = group ? 1.66 : 0
    const offset =
      degree > 15 ? 0.1 : group ? 0.2 + (0.55 * (i % 9)) / 9 : Math.sqrt(i / data.nodes.length) * 1.72
    return new Vector3(
      r * Math.cos(theta) * 1.23 + offset * Math.cos(phi),
      r * Math.sin(theta) * 0.94 + offset * Math.sin(phi),
      0.83 * Math.sin(2 * phi),
    )
  })
  const delta = new Vector3()
  for (let k = 0; k < 45; k++) {
    for (let i = 0; i < positions.length; i++) {
      for (let j = 0; j < i; j++) {
        delta.subVectors(positions[i], positions[j])
        delta.z *= 0.13
        const len = delta.length(),
          min = 0.29 + (data.nodes[i].w + data.nodes[j].w) * 0.035
        if (len < min) {
          delta.multiplyScalar((0.29 * (min - len)) / (len || 1))
          positions[i].add(delta)
          positions[j].sub(delta)
        }
      }
    }
  }
  return positions
}
type Filter = { year?: number; kind?: string; section?: string; highlighted?: boolean }
function inYear(item: { y0?: number; y1?: number }, year?: number) {
  return !year || ((item.y0 ?? 0) <= year && (item.y1 ?? 9999) >= year)
}
function filterNetwork(data: Network, filter: Filter) {
  const nodes = data.nodes.filter((n) => inYear(n, filter.year))
  const ids = new Set(nodes.map((n) => n.id))
  const seeds = new Set(
    nodes
      .filter((n) => (!filter.section || n.sec === filter.section) && (!filter.highlighted || n.s))
      .map((n) => n.id),
  )
  const edges = data.edges.filter(
    (e) =>
      inYear(e, filter.year) &&
      (!filter.kind || e.k === filter.kind) &&
      ids.has(e.a) &&
      ids.has(e.b) &&
      (seeds.has(e.a) || seeds.has(e.b)),
  )
  const visible = new Set(edges.flatMap((e) => [e.a, e.b]))
  if (!filter.kind) seeds.forEach((id) => visible.add(id))
  return { edges, nodes: nodes.filter((n) => visible.has(n.id)), visible }
}
type GraphProps = {
  data: Network
  lang: Lang
  compact?: boolean
  highlight: string[]
  onSelect?: (id: string) => void
  filter?: Filter
}
export function Graph({ data, lang, compact = false, highlight, onSelect, filter = {} }: GraphProps) {
  const [angle, setAngle] = useState([0, 0]),
    [zoom, setZoom] = useState(1),
    [hover, setHover] = useState('')
  const drag = useRef<{ x: number; y: number; rotation: number[]; moved: boolean } | null>(null)
  const positions = useMemo(() => coordinates(data), [data])
  const filtered = filterNetwork(data, filter)
  const camera = new PerspectiveCamera(42, 1.42, 0.1, 100)
  camera.position.z = 6.85
  camera.updateMatrixWorld()
  const rotation = new Euler(angle[1], angle[0], 0, 'YXZ')
  const points: Point[] = data.nodes.map((node, i) => {
    const v = positions[i].clone().applyEuler(rotation)
    const r = (node.L === 0 ? 11 : 2.6 + node.w * 1.65) * (1 + v.z * 0.07)
    const z = v.z
    v.project(camera)
    return { ...node, x: 320 + v.x * 320 * zoom, y: 225 - v.y * 225 * zoom, z, r }
  })
  const byId = new Map(points.map((p) => [p.id, p]))
  const active = new Set(hover ? [hover] : highlight.filter((id) => filtered.visible.has(id)))
  const related = new Set(
    filtered.edges.filter((e) => active.has(e.a) || active.has(e.b)).flatMap((e) => [e.a, e.b]),
  )
  const visible = points.filter((p) => filtered.visible.has(p.id))
  const fa = lang === 'fa'
  const placed: { x: number; y: number; w: number }[] = []
  const labels = compact
    ? []
    : [...visible]
        .sort((a, b) => Number(active.has(b.id)) - Number(active.has(a.id)) || a.L - b.L || b.w - a.w)
        .map((p) => {
          const text = name(p, lang),
            w = Math.min(text.length * (fa ? 6.9 : 7.4) + 14, 292)
          const x = Math.max(w / 2 + 6, Math.min(p.x, 634 - w / 2)),
            y = p.y - p.r - 13
          if (
            placed.length > 8 ||
            p.y > 440 ||
            y < 12 ||
            p.x < 0 ||
            p.x > 640 ||
            placed.some((b) => Math.abs(x - b.x) < (w + b.w) / 2 + 8 && Math.abs(y - b.y) < 29) ||
            (active.size && !active.has(p.id) && !related.has(p.id))
          )
            return null
          placed.push({ x, y, w })
          return (
            <text
              key={p.id}
              x={x}
              y={y}
              textAnchor="middle"
              style={{ fill: active.has(p.id) ? 'var(--accent)' : 'var(--ink)' }}
            >
              {text}
            </text>
          )
        })
  const controls = [
    {
      label: fa ? 'بزرگ‌تر' : 'Zoom in',
      icon: <Plus />,
      run: () => setZoom((z) => Math.min(z * 1.25, 3)),
    },
    {
      label: fa ? 'کوچک‌تر' : 'Zoom out',
      icon: <Minus />,
      run: () => setZoom((z) => Math.max(z / 1.25, 0.6)),
    },
    {
      label: fa ? 'نمای اولیه' : 'Reset view',
      icon: <RotateCcw />,
      run: () => {
        setZoom(1)
        setAngle([0, 0])
      },
    },
  ]
  return (
    <div className={compact ? 'graph compact' : 'graph'}>
      <svg
        viewBox="0 0 640 450"
        aria-hidden={compact}
        aria-label={fa ? 'شبکه سه‌بعدی ارتباطات' : '3D relationship graph'}
        onPointerDown={(e) => {
          if (compact) return
          drag.current = { x: e.clientX, y: e.clientY, rotation: angle, moved: false }
          e.currentTarget.setPointerCapture(e.pointerId)
        }}
        onPointerMove={(e) => {
          if (compact || !drag.current) return
          const { x, y, rotation } = drag.current,
            dx = e.clientX - x,
            dy = e.clientY - y
          if (Math.hypot(dx, dy) > 3) drag.current.moved = true
          if (drag.current.moved) {
            setHover('')
            setAngle([rotation[0] + dx * 0.009, rotation[1] + dy * 0.009])
          }
        }}
        onPointerCancel={() => (drag.current = null)}
        onPointerUp={(e) => {
          if (compact || !drag.current) return
          if (!drag.current.moved) {
            const hit = document.elementFromPoint(e.clientX, e.clientY)?.closest('[data-node]')
            onSelect?.(hit?.getAttribute('data-node') || '')
          }
          drag.current = null
        }}
        onPointerLeave={() => setHover('')}
      >
        {filtered.edges.map((e, i) => {
          const a = byId.get(e.a)!,
            b = byId.get(e.b)!,
            hot = active.has(a.id) || active.has(b.id)
          return (
            <line
              key={i}
              x1={a.x}
              y1={a.y}
              x2={b.x}
              y2={b.y}
              stroke={hot ? 'var(--accent)' : 'var(--ink)'}
              strokeWidth={compact ? (hot ? 2.7 : 1.8) : hot ? 1.7 : 1}
              opacity={hot ? 0.68 : active.size ? 0.12 : 0.27}
            />
          )
        })}
        {visible
          .sort((a, b) => a.z - b.z)
          .map((p) => {
            const hot = active.has(p.id)
            const r = p.r * (compact ? 1.45 : 1) * (hot ? 1.25 : 1)
            return (
              <g
                key={p.id}
                data-node={p.id}
                style={{ cursor: compact ? 'pointer' : 'crosshair' }}
                role={compact ? undefined : 'button'}
                aria-label={name(p, lang)}
                tabIndex={compact ? undefined : 0}
                onPointerEnter={(e) => {
                  if (!compact && e.pointerType !== 'touch' && !drag.current) setHover(p.id)
                }}
                onPointerLeave={() => setHover('')}
                onFocus={() => setHover(p.id)}
                onBlur={() => setHover('')}
                onKeyDown={(e) => {
                  if (e.key === 'Enter' || e.key === ' ') {
                    e.preventDefault()
                    onSelect?.(p.id)
                  }
                }}
              >
                <circle cx={p.x} cy={p.y} r={Math.max(r + 6, 13)} fill="transparent" />
                {(hot || p.s === 1) && (
                  <circle
                    cx={p.x}
                    cy={p.y}
                    r={r + 5}
                    stroke="var(--accent)"
                    strokeDasharray={p.s ? '3 2' : undefined}
                    fill="none"
                  />
                )}
                <circle
                  cx={p.x}
                  cy={p.y}
                  r={r}
                  stroke="var(--paper)"
                  strokeWidth={1.5}
                  opacity={!active.size || hot || related.has(p.id) ? 1 : 0.38}
                  fill={
                    hot || p.L === 0
                      ? 'var(--accent)'
                      : p.id.startsWith('P_')
                        ? 'var(--muted)'
                        : 'var(--ink)'
                  }
                />
              </g>
            )
          })}
        <g className="nodeLabels">{labels}</g>
      </svg>
      {!compact && (
        <div className="zoom" dir="ltr">
          {controls.map((c) => (
            <button className="icon" key={c.label} title={c.label} aria-label={c.label} onClick={c.run}>
              {c.icon}
            </button>
          ))}
        </div>
      )}
    </div>
  )
}

export function Explorer({
  data,
  lang,
  initial = '',
  blockCount = 0,
  onJump,
}: {
  data: Network
  lang: Lang
  initial?: string
  blockCount?: number
  onJump?: (i: number) => void
}) {
  const fa = lang === 'fa',
    t = (a: string, b: string) => (fa ? a : b)
  const [id, setId] = useState(initial),
    [query, setQuery] = useState(''),
    [filter, setFilter] = useState<Filter>({})
  const choose = (next: string) => {
    setId(next)
    setQuery('')
  }
  function update(next: Filter) {
    setFilter(next)
    choose('')
  }
  const { nodes, edges } = filterNetwork(data, filter)
  const selected = nodes.find((n) => n.id === id)
  const connections = edges.filter((e) => e.a === id || e.b === id)
  const years = data.edges.flatMap((e) => [e.y0, e.y1]).filter((n): n is number => !!n && n < 9999)
  const min = Math.min(...years),
    max = Math.max(...years)
  const results = nodes.filter((n) =>
    normalize((n.fa ?? n.n ?? '') + (n.en ?? '')).includes(normalize(query)),
  )
  return (
    <div className="explorer">
      <div className="filters">
        <select
          aria-label={t('نوع ارتباط', 'Connection')}
          value={filter.kind || ''}
          onChange={(e) => update({ ...filter, kind: e.target.value })}
        >
          <option value="">{t('همه ارتباط‌ها', 'All links')}</option>
          {Object.entries(data.kinds).map(([k, v]) => (
            <option key={k} value={k}>
              {v[lang]}
            </option>
          ))}
        </select>
        <select
          aria-label={t('گروه', 'Group')}
          value={filter.section || ''}
          onChange={(e) => update({ ...filter, section: e.target.value })}
        >
          <option value="">{t('همه گروه‌ها', 'All groups')}</option>
          {Object.entries(data.sections).map(([k, v]) => (
            <option key={k} value={k}>
              {v[lang]}
            </option>
          ))}
        </select>
        <select
          aria-label={t('سال', 'Year')}
          value={filter.year || ''}
          onChange={(e) => update({ ...filter, year: Number(e.target.value) })}
        >
          <option value="">{t('همه سال‌ها', 'All years')}</option>
          {Number.isFinite(max) &&
            Array.from({ length: Math.min(max - min + 1, 250) }, (_, i) => (
              <option key={i} value={max - i}>
                {number(max - i, lang)}
              </option>
            ))}
        </select>
        <button
          aria-pressed={!!filter.highlighted}
          onClick={() => update({ ...filter, highlighted: !filter.highlighted })}
        >
          {t('برجسته‌ها', 'Highlights')}
        </button>
        <button onClick={() => update({})}>{t('نمای کامل', 'Clear filters')}</button>
      </div>
      <div className="exploreBody">
        <div className="plot">
          <Graph data={data} lang={lang} onSelect={choose} highlight={[id]} filter={filter} />
          <div className="graphInfo">
            <span>
              <Move3d size={17} /> {t('برای چرخاندن بکشید', 'Drag to rotate')}
            </span>
            <span>
              {number(nodes.length, lang)} {t('گره', 'nodes')} · {number(edges.length, lang)}{' '}
              {t('ارتباط', 'links')}
            </span>
          </div>
        </div>
        <div className="inspect">
          <input
            type="search"
            placeholder={t('جست‌وجوی شخص یا شرکت', 'Find a person or company')}
            value={query}
            onChange={(e) => {
              setQuery(e.target.value)
              setId('')
            }}
          />
          <div className="nodeList" key={id + query}>
            {selected ? (
              <>
                <button className="back" onClick={() => choose('')}>
                  {fa ? <ChevronRight /> : <ChevronLeft />}
                  {t('همه نام‌ها', 'All names')}
                </button>
                <h3>{name(selected, lang)}</h3>
                <p>{fa ? (selected.note ?? selected.noteEn) : selected.noteEn}</p>
                {onJump && selected.m.some((i) => i > 0 && i < blockCount) && (
                  <button
                    className="mention"
                    onClick={() => onJump(selected.m.find((i) => i > 0 && i < blockCount)!)}
                  >
                    {t('نمایش در نوشته', 'Find in report')}
                    {fa ? <ArrowUpLeft /> : <ArrowUpRight />}
                  </button>
                )}
                <h4>
                  {t('ارتباط‌ها', 'Connections')} ({number(connections.length, lang)})
                </h4>
                {connections.map((e, i) => {
                  const other = nodes.find((n) => n.id === (e.a === id ? e.b : e.a))!
                  return (
                    <button className="nodeRow" key={i} onClick={() => choose(other.id)}>
                      <b>{name(other, lang)}</b>
                      <small>
                        {data.kinds[e.k][lang]} · {fa ? (e.fa ?? e.l ?? e.en) : e.en}
                      </small>
                      {e.y0 && (
                        <small>
                          {number(e.y0, lang)}
                          {e.y1 && e.y1 !== 9999 && e.y1 !== e.y0 ? ' – ' + number(e.y1, lang) : ''}
                        </small>
                      )}
                    </button>
                  )
                })}
              </>
            ) : results.length ? (
              results.map((n) => (
                <button key={n.id} className="nodeRow" onClick={() => choose(n.id)}>
                  <b>{name(n, lang)}</b>
                  <small>{data.sections[n.sec][lang]}</small>
                </button>
              ))
            ) : (
              <p>{t('نتیجه‌ای پیدا نشد', 'No matches')}</p>
            )}
          </div>
        </div>
      </div>
    </div>
  )
}
