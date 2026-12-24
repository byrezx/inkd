'use client'
import { useEffect, useRef, useState } from 'react'
import {
  ArrowDownUp,
  ChevronDown,
  Download,
  FileScan,
  Maximize2,
  Minus,
  Plus,
  RotateCcw,
  Waypoints,
} from 'lucide-react'
import { textIn, normalize, number } from '../reader'
import type { Chart, Figure, Lang } from '../../../contracts/model'

function ChartView({
  chart,
  lang,
  onSelect,
}: {
  chart: Chart
  lang: Lang
  onSelect: (s: string) => void
}) {
  const container = useRef<HTMLDivElement>(null)
  const [selected, select] = useState(0)
  const circle = chart.type === 'pie',
    row = chart.rows[selected],
    fa = lang === 'fa'
  useEffect(() => {
    const node = container.current!
    let done = false,
      dispose: (() => void) | undefined
    const io = new IntersectionObserver(
      ([entry]) => {
        if (!entry.isIntersecting) return
        io.disconnect()
        import('./charts').then(({ draw }) => {
          if (!done) dispose = draw(node, chart, lang, select)
        })
      },
      { rootMargin: '500px' },
    )
    io.observe(node)
    return () => {
      done = true
      io.disconnect()
      dispose?.()
    }
  }, [chart, lang])
  const value = (n: number | null) =>
    n === null ? '—' : number(n, lang) + (circle ? (fa ? '٪' : '%') : '')
  return (
    <div className={circle ? 'donut' : 'numeric'}>
      {!circle && (
        <div className="keys">
          {chart.columns.map((c, i) => (
            <span key={i}>{textIn(c, lang)}</span>
          ))}
          <small>{textIn(chart.unit, lang)}</small>
        </div>
      )}
      <div className="chartWrap">
        <div className="chart" ref={container} dir="ltr" />
        {circle && (
          <div className="centerLabel">
            <b>{value(row.values[0])}</b>
            <span>{textIn(row.name, lang)}</span>
          </div>
        )}
      </div>
      {circle && (
        <div className="barList">
          {chart.rows.map((r, i) => (
            <button key={i} aria-pressed={selected === i} onClick={() => select(i)}>
              <span>{textIn(r.name, lang)}</span>
              <b>{value(r.values[0])}</b>
            </button>
          ))}
        </div>
      )}
      <div className="reading" aria-live="polite">
        <div>
          <b>{textIn(row.name, lang)}</b> · {row.values.map(value).join(' / ')}
          {row.detail && <small>{textIn(row.detail, lang)}</small>}
        </div>
        {row.entity && (
          <button className="jump" onClick={() => onSelect(row.entity!)}>
            <Waypoints />
            {fa ? 'در شبکه' : 'View in network'}
          </button>
        )}
      </div>
    </div>
  )
}
function Connections({
  chart,
  lang,
  onSelect,
}: {
  chart: Chart
  lang: Lang
  onSelect: (s: string) => void
}) {
  const links = chart.links!
  const [index, setIndex] = useState(() =>
    chart.rows
      .map((_, i) => links.filter((e) => e.start === i || e.end === i).length)
      .reduce((best, count, i, lengths) => (count > lengths[best] ? i : best), 0),
  )
  const node = chart.rows[index]
  const fa = lang === 'fa'
  const inbound = links.filter((e) => e.end === index)
  const outbound = links.filter((e) => e.start === index)
  const branch = (edges: typeof links, before: boolean) =>
    edges.length > 0 && (
      <div className={'branch ' + (before ? 'before' : 'after')}>
        {edges.map((e, i) => {
          const other = before ? e.start : e.end
          return (
            <button key={i} onClick={() => setIndex(other)}>
              <b>{textIn(chart.rows[other].name, lang)}</b>
              <small>{textIn(e.label, lang)}</small>
            </button>
          )
        })}
      </div>
    )
  return (
    <div className="flow">
      <select
        aria-label={fa ? 'انتخاب گره' : 'Select node'}
        value={index}
        onChange={(e) => setIndex(Number(e.target.value))}
      >
        {chart.rows.map((r, i) => (
          <option key={i} value={i}>
            {textIn(r.name, lang)}
          </option>
        ))}
      </select>
      {branch(inbound, true)}
      <div className="flowCore" aria-live="polite">
        <b>{textIn(node.name, lang)}</b>
        {node.detail && <small>{textIn(node.detail, lang)}</small>}
        {node.entity && (
          <button className="jump" onClick={() => onSelect(node.entity!)}>
            <Waypoints />
            {fa ? 'نمایش در شبکه' : 'View in network'}
          </button>
        )}
      </div>
      {branch(outbound, false)}
    </div>
  )
}
function Profiles({
  chart,
  lang,
  onSelect,
}: {
  chart: Chart
  lang: Lang
  onSelect: (s: string) => void
}) {
  const [open, setOpen] = useState(0)
  return (
    <div className="profiles">
      {chart.rows.map((r, i) => (
        <div key={i}>
          <button
            className="profile"
            aria-expanded={open === i}
            onClick={() => setOpen(open === i ? -1 : i)}
          >
            <span>{number(i + 1, lang, 2)}</span>
            {textIn(r.name, lang)}
            <ChevronDown size={18} />
          </button>
          {open === i && (
            <div className="detail">
              {r.detail?.[lang]}
              {r.entity && (
                <button className="jump" onClick={() => onSelect(r.entity!)}>
                  <Waypoints />
                  {lang === 'fa' ? 'نمایش در شبکه' : 'View in network'}
                </button>
              )}
            </div>
          )}
        </div>
      ))}
    </div>
  )
}
function Table({ chart, lang }: { chart: Chart; lang: Lang }) {
  const [q, search] = useState(''),
    [sort, setSort] = useState<{ i: number; sign: number }>()
  const profiles = chart.type === 'profiles',
    fa = lang === 'fa'
  const data = chart.links
    ? chart.rows.map((r, i) => {
        function linked(language: Lang) {
          const entries = chart
            .links!.filter((e) => e.start === i)
            .map((e) => textIn(chart.rows[e.end].name, language) + ' (' + textIn(e.label, language) + ')')
          return [r.detail?.[language], ...entries].filter(Boolean).join(' · ')
        }
        return { ...r, detail: { fa: linked('fa'), en: linked('en') } }
      })
    : chart.rows
  const rows = data.filter((r) =>
    normalize(textIn(r.name, lang) + (r.detail?.[lang] || '')).includes(normalize(q)),
  )
  if (sort)
    rows.sort(
      (a, b) =>
        sort.sign *
        (sort.i < 0
          ? textIn(a.name, lang).localeCompare(textIn(b.name, lang), lang)
          : (a.values[sort.i] ?? 0) - (b.values[sort.i] ?? 0)),
    )
  const download = () => {
    const csvCell = (input: string | number | null) => {
      const s = String(input ?? '')
      const safe = typeof input === 'string' && /^[\s]*[=@+\-]/.test(s) ? "'" + s : s
      return '"' + safe.replaceAll('"', '""') + '"'
    }
    const cells = [
      [
        fa ? 'عنوان' : 'Name',
        ...(profiles ? [] : chart.columns.map((c) => textIn(c, lang))),
        fa ? 'توضیحات' : 'Details',
      ],
      ...rows.map((r) => [textIn(r.name, lang), ...(profiles ? [] : r.values), r.detail?.[lang] || '']),
    ]
    const blob = new Blob(['\ufeff' + cells.map((r) => r.map(csvCell).join(',')).join('\r\n')], {
      type: 'text/csv;charset=utf-8',
    })
    const link = document.createElement('a')
    link.href = URL.createObjectURL(blob)
    link.download = 'data-' + lang + '.csv'
    link.click()
    setTimeout(() => URL.revokeObjectURL(link.href), 5000)
  }
  function heading(i: number, label: string) {
    return (
      <th key={i} aria-sort={sort?.i === i ? (sort.sign === 1 ? 'ascending' : 'descending') : 'none'}>
        <button onClick={() => setSort({ i, sign: sort?.i === i ? -sort.sign : i === -1 ? 1 : -1 })}>
          {label} <ArrowDownUp size={14} />
        </button>
      </th>
    )
  }
  return (
    <div className="table">
      <div>
        <input
          type="search"
          placeholder={fa ? 'جست‌وجو در جدول' : 'Search table'}
          value={q}
          onChange={(e) => search(e.target.value)}
        />
        <button className="jump" onClick={download}>
          <Download />
          CSV
        </button>
      </div>
      <div className="scrollTable">
        <table>
          <thead>
            <tr>
              {heading(-1, fa ? 'عنوان' : 'Name')}
              {profiles ? (
                <th>{fa ? 'توضیحات' : 'Details'}</th>
              ) : (
                chart.columns.map((c, i) => heading(i, textIn(c, lang)))
              )}
            </tr>
          </thead>
          <tbody>
            {rows.map((r, i) => (
              <tr key={i}>
                <td>
                  {textIn(r.name, lang)}
                  {!profiles && r.detail && <small>{textIn(r.detail, lang)}</small>}
                </td>
                {profiles ? (
                  <td>{r.detail?.[lang]}</td>
                ) : (
                  r.values.map((v, j) => <td key={j}>{v === null ? '—' : number(v, lang)}</td>)
                )}
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      {!rows.length && <p>{fa ? 'موردی یافت نشد' : 'No matches'}</p>}
    </div>
  )
}
export function Evidence({
  id,
  index,
  fig,
  lang,
  onOpen,
  onSelect,
}: {
  id: string
  index: number
  fig: Figure
  lang: Lang
  onOpen: (f: Figure) => void
  onSelect: (entity: string) => void
}) {
  const [table, setTable] = useState(fig.chart?.type === 'table')
  const fa = lang === 'fa',
    c = fig.chart
  return (
    <figure id={id}>
      <div className="figureHead">
        <span>
          {c ? (fa ? 'داده تعاملی' : 'Interactive') : fa ? 'سند' : 'Document'} {number(index, lang, 2)}
        </span>
        {fig.src && (
          <button onClick={() => onOpen(fig)}>
            <FileScan size={16} />
            {fa ? 'مشاهده اصل' : 'View original'}
          </button>
        )}
      </div>
      <figcaption>{textIn(fig.caption, lang)}</figcaption>
      {c ? (
        <>
          {c.type !== 'table' && (
            <div className="switcher">
              <button aria-pressed={!table} onClick={() => setTable(false)}>
                {c.type === 'profiles' ? (fa ? 'کاوش' : 'Explore') : fa ? 'نمودار' : 'Chart'}
              </button>
              <button aria-pressed={!!table} onClick={() => setTable(true)}>
                {fa ? 'جدول داده‌ها' : 'Data table'}
              </button>
            </div>
          )}
          {table ? (
            <Table chart={c} lang={lang} />
          ) : c.links ? (
            <Connections chart={c} lang={lang} onSelect={onSelect} />
          ) : c.type === 'profiles' ? (
            <Profiles chart={c} lang={lang} onSelect={onSelect} />
          ) : (
            <ChartView chart={c} lang={lang} onSelect={onSelect} />
          )}
        </>
      ) : (
        <button className="scan" onClick={() => onOpen(fig)}>
          <img alt={textIn(fig.caption, lang)} src={fig.src} loading="lazy" />
          <span>
            <Maximize2 />
          </span>
        </button>
      )}
      {fig.description && <p className="annotation">{textIn(fig.description, lang)}</p>}
    </figure>
  )
}
export function Lightbox({ fig, lang }: { fig: Figure; lang: Lang }) {
  const [zoom, setZoom] = useState(1)
  const fa = lang === 'fa',
    viewport = useRef<HTMLDivElement>(null)
  const drag = useRef<number[] | null>(null)
  function resize(scale: number) {
    const el = viewport.current!
    const x = (el.scrollLeft + el.clientWidth / 2) / el.scrollWidth
    const y = (el.scrollTop + el.clientHeight / 2) / el.scrollHeight
    setZoom(scale)
    requestAnimationFrame(() => {
      el.scrollTop = el.scrollHeight * y - el.clientHeight / 2
      el.scrollLeft = el.scrollWidth * x - el.clientWidth / 2
    })
  }
  return (
    <div className="lightbox">
      <div className="viewerTools">
        <span>{textIn(fig.caption, lang)}</span>
        <div dir="ltr">
          <button
            className="icon"
            disabled={zoom <= 1}
            onClick={() => resize(zoom - 0.5)}
            aria-label="Zoom out"
          >
            <Minus />
          </button>
          <span>{number(zoom * 100, lang)}%</span>
          <button
            className="icon"
            disabled={zoom >= 5}
            onClick={() => resize(zoom + 0.5)}
            aria-label="Zoom in"
          >
            <Plus />
          </button>
          <button className="icon" onClick={() => resize(1)} aria-label="Reset">
            <RotateCcw />
          </button>
          <a className="icon" href={fig.src} download title={fa ? 'دریافت' : 'Download'}>
            <Download />
          </a>
        </div>
      </div>
      <div
        className="lens"
        dir="ltr"
        ref={viewport}
        onPointerDown={(e) => {
          if (e.pointerType === 'mouse') {
            e.currentTarget.setPointerCapture(e.pointerId)
            drag.current = [e.clientX, e.clientY, e.currentTarget.scrollLeft, e.currentTarget.scrollTop]
          }
        }}
        onPointerMove={(e) => {
          if (drag.current) {
            const [x, y, left, top] = drag.current
            e.currentTarget.scrollLeft = left + x - e.clientX
            e.currentTarget.scrollTop = top + y - e.clientY
          }
        }}
        onPointerCancel={() => (drag.current = null)}
        onPointerUp={() => (drag.current = null)}
        onDoubleClick={() => resize(zoom === 1 ? 2 : 1)}
      >
        <img
          src={fig.src}
          alt={textIn(fig.caption, lang)}
          style={{ width: zoom * 100 + '%' }}
          draggable={false}
        />
      </div>
    </div>
  )
}
