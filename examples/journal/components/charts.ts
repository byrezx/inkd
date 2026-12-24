import { init, use } from 'echarts/core'
import { BarChart, LineChart, PieChart } from 'echarts/charts'
import { GridComponent, TooltipComponent, AriaComponent } from 'echarts/components'
import { SVGRenderer } from 'echarts/renderers'
import type { Chart, Lang } from '../../../contracts/model'
import { textIn, number } from '../reader'
use([BarChart, LineChart, PieChart, GridComponent, TooltipComponent, AriaComponent, SVGRenderer])
export function draw(
  container: HTMLDivElement,
  chart: Chart,
  lang: Lang,
  select: (index: number) => void,
) {
  const instance = init(container, undefined, { renderer: 'svg' })
  const fontFamily = lang === 'fa' ? 'Vazirmatn Variable' : 'Manrope Variable'
  const series = chart.columns
  const circle = chart.type === 'pie'
  const motion = !matchMedia('(prefers-reduced-motion: reduce)').matches
  function render() {
    instance.resize()
    const style = getComputedStyle(container)
    const accent = style.getPropertyValue('--accent').trim(),
      ink = style.color,
      paper = style.getPropertyValue('--paper').trim()
    const colors = [accent, ink]
    const palette = [
      accent,
      '#517fab',
      '#7aa9c9',
      '#9eb2ca',
      '#bfd4d9',
      '#d3a144',
      '#232826',
      '#4e5858',
      '#6c7775',
      '#899995',
      '#acc2b9',
      '#7d6550',
      '#a99486',
      '#bcb4ad',
      '#d4d3ce',
    ]
    const compact = container.clientWidth < 420
    // Tilt the names when the longest one is wider than its share of the axis.
    const labelSize = compact ? 10 : 11
    const longest = Math.min(130, Math.max(...chart.rows.map((r) => textIn(r.name, lang).length)) * labelSize * 0.58)
    const crowded = longest + 6 > (container.clientWidth - 54) / chart.rows.length
    const format = (v: number) => number(v, lang) + (circle ? (lang === 'fa' ? '٪' : '%') : '')
    const common = {
      animation: motion,
      animationDuration: 400,
      textStyle: { fontFamily, color: ink },
      aria: { enabled: true },
      color: colors,
      tooltip: {
        trigger: 'item',
        confine: true,
        renderMode: 'richText',
        textStyle: { fontFamily, fontSize: 12 },
        valueFormatter: format,
      },
    }
    instance.setOption(
      circle
        ? {
            ...common,
            series: [
              {
                type: 'pie',
                radius: ['59%', '94%'],
                startAngle: 90,
                avoidLabelOverlap: true,
                emphasis: { scaleSize: 4 },
                label: { show: false },
                data: chart.rows.map((r, i) => ({
                  name: textIn(r.name, lang),
                  value: r.values[0],
                  itemStyle: {
                    color: palette[i % palette.length],
                    borderColor: paper,
                    borderWidth: 1.6,
                  },
                })),
              },
            ],
          }
        : {
            ...common,
            grid: { left: 38, right: 16, bottom: crowded ? 34 + longest * 0.55 : 46, top: 32 },
            xAxis: {
              type: 'category',
              data: chart.rows.map((r) => textIn(r.name, lang)),
              axisLabel: {
                interval: 0,
                rotate: crowded ? 33 : 0,
                width: crowded ? 130 : undefined,
                overflow: 'truncate',
                fontSize: labelSize,
                color: ink,
              },
              axisLine: { lineStyle: { color: ink, opacity: 0.3 } },
              axisTick: { show: false },
            },
            yAxis: {
              type: 'value',
              axisLabel: { formatter: (value: number) => number(value, lang), color: ink },
              splitLine: { lineStyle: { color: ink, opacity: 0.09 } },
              min: ({ min }: { min: number }) => Math.min(min, 0),
              max: chart.maximum,
              minInterval: chart.maximum === 7 ? 1 : undefined,
            },
            series: series.map((label, j) => ({
              type: chart.type,
              name: textIn(label, lang),
              data: chart.rows.map((r) => r.values[j]),
              barMaxWidth: 34,
              symbol: 'circle',
              symbolSize: 11,
              lineStyle: { width: 3 },
              itemStyle: { borderRadius: [4, 4, 0, 0] },
              label: {
                show: true,
                position: 'top',
                formatter: ({ value }: { value: number }) => format(value),
                color: ink,
                fontWeight: 'bold',
              },
            })),
          },
      true,
    )
  }
  instance.on('click', (p) => select(p.dataIndex))
  render()
  const ro = new ResizeObserver(render)
  ro.observe(container)
  const observer = new MutationObserver(render)
  observer.observe(container.closest('.edition')!, { attributeFilter: ['class', 'style'] })
  return () => {
    observer.disconnect()
    ro.disconnect()
    instance.dispose()
  }
}
