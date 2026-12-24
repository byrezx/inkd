import test from 'node:test'
import assert from 'node:assert/strict'
import { ingest } from 'inkd-cms/ingest'

test('keeps tutorial examples and expands grouped columns and rows', () => {
  const result = ingest(`<main><h1>Production</h1><aside><table>
    <tr><td rowspan="2"></td><th colspan="2">North</th></tr>
    <tr><th>Made</th><th>Sold</th></tr>
    <tr><th scope="rowgroup" rowspan="2">A</th><td>50</td><td>40</td></tr>
    <tr><td>70</td><td>60</td></tr></table></aside>
    <aside><pre><code class="language-html">&lt;th&gt;</code></pre></aside></main>`)
  assert.equal(result.title, 'Production')
  assert.deepEqual(result.blocks, [
    {
      type: 'table',
      columns: ['Column 1', 'North / Made', 'North / Sold'],
      rows: [
        ['A', '50', '40'],
        ['A', '70', '60'],
      ],
    },
    { type: 'code', code: '<th>', language: 'html' },
  ])
  assert.match(result.report.warnings.join(' '), /merged cells/)
})

test('filters hidden ancestors before extracting titles, links, captions, code and cells', () => {
  const result = ingest(
    `<div hidden><main><h1>Excluded</h1></main></div>
    <article><h1>Visible <i hidden>Excluded</i></h1><nav>Excluded</nav>
    <p><a href="/sample">Sample</a> <a href="javascript:void(0)">Plain</a></p>
    <pre>x<span style="display:none">Excluded</span><script>Excluded</script></pre>
    <figure><img src="./photo.jpg"><figcaption>Photo <b aria-hidden="true">Excluded</b></figcaption></figure>
    <table><tr hidden><td>Excluded</td></tr><tr><td>left</td><td>right</td></tr></table></article>`,
    undefined,
    'https://example.org/news/story',
  )
  assert.doesNotMatch(JSON.stringify(result), /Excluded|javascript:/)
  assert.equal(result.title, 'Visible')
  assert.equal(result.blocks[0].value, '[Sample](https://example.org/sample) Plain')
  assert.equal(result.blocks[1].code, 'x')
  assert.equal(result.blocks[2].src, 'https://example.org/news/photo.jpg')
  assert.equal(result.report.omitted['hidden elements'], 5)
})

test('preserves markup, relative references and nested Markdown lists', () => {
  const result = ingest(
    [
      '---',
      'title: Log',
      'author: Sam',
      '---',
      '# Log',
      '',
      '1. Main',
      '   - Sub',
      '',
      '> Quote',
      '',
      '[Source](./log)',
      '',
      '~~~js',
      'a < b',
      '~~~',
    ].join('\n'),
    undefined,
    'https://example.org/articles/',
  )
  assert.equal(result.author, 'Sam')
  assert.deepEqual(result.blocks[0].levels, [0, 1])
  assert.equal(result.blocks[1].type, 'quote')
  assert.equal(result.blocks[2].value, '[Source](https://example.org/articles/log)')
  assert.equal(result.blocks[3].code, 'a < b')
})

test('plain text supports short notes, multi-line bulletins and aligned columns', () => {
  assert.equal(ingest('Follow up tomorrow').blocks[0].value, 'Follow up tomorrow')
  const { title, blocks } = ingest(
    'Forecast\r\n\r\n.MARINE...\r\n- Warm\r\n  overnight\r\n- Fog\r\n\r\nSite     Wind\nEast     25\nWest     19',
  )
  assert.equal(title, 'Forecast')
  assert.deepEqual(blocks[1].items, ['Warm overnight', 'Fog'])
  assert.equal(blocks[2].type, 'code')
})

test('quoted fields, escaped quotes, embedded newlines, two-line TSV and missing cells', () => {
  const { blocks } = ingest('\ufeffa,b,c\r\n"X, Y","""42""","line 1\nline 2"\r\nZ,,0')
  assert.deepEqual(blocks[0].rows, [
    ['X, Y', '"42"', 'line 1\nline 2'],
    ['Z', '', '0'],
  ])
  assert.deepEqual(ingest('name\tvalue\nx\t4').blocks[0].columns, ['name', 'value'])
  assert.deepEqual(ingest('city;count\nLondon;1', 'csv').blocks[0].rows, [['London', '1']])
  assert.match(ingest('a,b\n1\n2,3', 'csv').report.warnings[0], /different lengths/)
  assert.throws(() => ingest('a,b\n1,"open', 'csv'), /Unclosed quote/)
})

test('counts discarded rows, columns and cell text without splitting emoji', () => {
  const keys = Array.from({ length: 26 }, (_, i) => 'column' + i)
  const rows = Array.from({ length: 501 }, (_, i) => ({ column0: i }))
  rows[0] = Object.fromEntries(keys.map((key) => [key, 1]))
  rows[0].column0 = 'z'.repeat(1999) + '🌊'
  const { blocks, report } = ingest(JSON.stringify(rows))
  assert.equal(blocks[0].rows.length, 500)
  assert.equal(blocks[0].columns.length, 24)
  assert.equal(blocks[0].rows[0][0].length, 1999)
  assert.deepEqual(report.omitted, { 'table rows': 1, 'table columns': 2, 'table cell characters': 2 })
})

test('sparse JSON records keep data keys, missing values and nested data distinct', () => {
  const { blocks, report } = ingest('[{"constructor": 1,"info":{"key":"x"}},{"enabled":false}]')
  assert.deepEqual(blocks[0].rows, [
    ['1', '{"key":"x"}', ''],
    ['', '', 'false'],
  ])
  assert.match(report.warnings[0], /Nested/)
  assert.throws(() => ingest('{', 'json'), /Invalid JSON/)
  assert.throws(() => ingest('{"x":1}'), /list of records/)
})

test('rejects empty, binary and oversized UTF-8 sources', () => {
  assert.throws(() => ingest('   '), /empty/)
  assert.throws(() => ingest('%PDF-1.7'), /binary/)
  assert.throws(() => ingest('س'.repeat(450001)), /900 KB/)
})
