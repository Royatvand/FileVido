import { useEffect, useMemo, useRef, useState } from 'react'

import { formatNumber, percentChange } from '../lib/analyticsFormat'

// Round the axis to clean numbers with at most four intervals.
function niceScale(max) {
  const steps = [1, 2, 5, 10, 20, 25, 50, 100, 200, 250, 500, 1000, 2000, 5000, 10000]
  const step = steps.find((item) => Math.ceil(max / item) <= 4) || steps[steps.length - 1]
  return { step, top: Math.max(1, Math.ceil(max / step)) * step }
}

export function TrendChart({ daily, previous, metric, metricLabel, showPrevious, formatDay, formatFullDay }) {
  const hostRef = useRef(null)
  const [width, setWidth] = useState(0)
  const [active, setActive] = useState(-1)

  useEffect(() => {
    const node = hostRef.current
    if (!node || typeof ResizeObserver === 'undefined') return undefined
    const observer = new ResizeObserver((entries) => setWidth(Math.round(entries[0].contentRect.width)))
    observer.observe(node)
    return () => observer.disconnect()
  }, [])

  const values = useMemo(() => daily.map((item) => Number(item[metric] || 0)), [daily, metric])
  const prevValues = useMemo(() => {
    if (!showPrevious || !previous || previous.length !== daily.length) return null
    const list = previous.map((item) => Number(item[metric] || 0))
    return list.some((value) => value > 0) ? list : null
  }, [daily.length, metric, previous, showPrevious])

  const n = values.length
  const W = Math.max(width, 280)
  const H = W < 520 ? 210 : 260
  const m = { l: 40, r: 60, t: 26, b: 30 }
  const pw = W - m.l - m.r
  const ph = H - m.t - m.b
  const max = Math.max(1, ...values, ...(prevValues || []))
  const scale = niceScale(max)
  const average = values.reduce((sum, value) => sum + value, 0) / Math.max(1, n)
  const xAt = (i) => m.l + (n <= 1 ? pw / 2 : (i * pw) / (n - 1))
  const yAt = (v) => m.t + ph - (v / scale.top) * ph
  const labelEvery = Math.max(1, Math.ceil(72 / (n <= 1 ? pw : pw / (n - 1))))
  const peakIndex = values.indexOf(Math.max(...values))
  const pointsOf = (list) => list.map((value, i) => xAt(i).toFixed(1) + ',' + yAt(value).toFixed(1))
  const ticks = []
  for (let v = 0; v <= scale.top; v += scale.step) ticks.push(v)

  function pick(clientX) {
    const rect = hostRef.current.getBoundingClientRect()
    const raw = n <= 1 ? 0 : Math.round(((clientX - rect.left - m.l) / pw) * (n - 1))
    setActive(Math.min(n - 1, Math.max(0, raw)))
  }

  function onKeyDown(event) {
    if (!['ArrowLeft', 'ArrowRight', 'Home', 'End', 'Escape'].includes(event.key)) return
    event.preventDefault()
    if (event.key === 'Escape') return setActive(-1)
    if (event.key === 'Home') return setActive(0)
    if (event.key === 'End') return setActive(n - 1)
    const step = event.key === 'ArrowRight' ? 1 : -1
    setActive((current) => (current < 0 ? (step > 0 ? 0 : n - 1) : Math.min(n - 1, Math.max(0, current + step))))
  }

  const tipLeft = active >= 0 ? (xAt(active) > W / 2 ? xAt(active) - 188 : xAt(active) + 14) : 0
  const delta = active >= 0 && prevValues ? percentChange(values[active], prevValues[active]) : 0

  return (
    <div
      ref={hostRef}
      className="analytics-trend"
      dir="ltr"
      tabIndex={0}
      role="group"
      aria-label={'نمودار ' + metricLabel + ' روزانه؛ با کلیدهای جهت‌دار روی روزها حرکت کنید'}
      onPointerMove={(event) => pick(event.clientX)}
      onPointerLeave={() => setActive(-1)}
      onBlur={() => setActive(-1)}
      onKeyDown={onKeyDown}
    >
      {width > 0 && (
        <svg viewBox={'0 0 ' + W + ' ' + H} width={W} height={H} aria-hidden="true">
          {ticks.map((tick) => (
            <g key={tick}>
              <line className={tick === 0 ? 'axis' : 'grid'} x1={m.l} x2={W - m.r} y1={yAt(tick)} y2={yAt(tick)} />
              <text className="tick" x={m.l - 8} y={yAt(tick) + 4} textAnchor="end">{formatNumber(tick)}</text>
            </g>
          ))}
          {daily.map((item, i) => i % labelEvery === 0 && (
            <text className="tick" key={item.date} x={xAt(i)} y={H - 8} textAnchor="middle">{formatDay(item.date)}</text>
          ))}
          <polygon className="area" points={pointsOf(values).join(' ') + ' ' + xAt(n - 1) + ',' + yAt(0) + ' ' + xAt(0) + ',' + yAt(0)} />
          {prevValues && <polyline className="prev" points={pointsOf(prevValues).join(' ')} />}
          <polyline className="line" points={pointsOf(values).join(' ')} />
          <line className="ref" x1={m.l} x2={W - m.r + 6} y1={yAt(average)} y2={yAt(average)} />
          <text className="ref-label" x={W - m.r + 10} y={yAt(average) - 2}>میانگین</text>
          <text className="ref-label strong" x={W - m.r + 10} y={yAt(average) + 12}>{formatNumber(average, average < 10 ? 1 : 0)}</text>
          {Math.max(...values) > 0 && <text className="peak" x={xAt(peakIndex)} y={yAt(values[peakIndex]) - 9} textAnchor="middle">{formatNumber(values[peakIndex])}</text>}
          <circle className="dot" cx={xAt(n - 1)} cy={yAt(values[n - 1])} r="4" />
          {active >= 0 && (
            <g>
              <line className="cross" x1={xAt(active)} x2={xAt(active)} y1={m.t} y2={yAt(0)} />
              <circle className="dot" cx={xAt(active)} cy={yAt(values[active])} r="5" />
            </g>
          )}
        </svg>
      )}
      {active >= 0 && width > 0 && (
        <div className="analytics-tip" role="status" dir="rtl" style={{ left: Math.max(0, tipLeft) + 'px', top: Math.max(0, yAt(values[active]) - 62) + 'px' }}>
          <span>{formatFullDay(daily[active].date)}</span>
          <div className="analytics-tip-row"><b>{formatNumber(values[active])}</b><span>{metricLabel}</span></div>
          {prevValues && (
            <div className="analytics-tip-prev">
              دورهٔ قبل: {formatNumber(prevValues[active])}
              {delta !== null && prevValues[active] > 0 && <em className={delta >= 0 ? 'up' : 'down'}>{(delta >= 0 ? '+' : '') + formatNumber(delta)}٪</em>}
            </div>
          )}
        </div>
      )}
    </div>
  )
}

export function WeekdayChart({ daily, metric = 'views' }) {
  const names = ['یکشنبه', 'دوشنبه', 'سه‌شنبه', 'چهارشنبه', 'پنجشنبه', 'جمعه', 'شنبه']
  const order = [6, 0, 1, 2, 3, 4, 5]
  const stats = useMemo(() => {
    const sums = Array(7).fill(0)
    const counts = Array(7).fill(0)
    daily.forEach((item) => {
      const day = new Date(String(item.date) + 'T12:00:00Z').getUTCDay()
      sums[day] += Number(item[metric] || 0)
      counts[day] += 1
    })
    return order.map((day) => ({ name: names[day], value: counts[day] ? sums[day] / counts[day] : 0 }))
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [daily, metric])
  const max = Math.max(...stats.map((item) => item.value))
  if (max <= 0) return <div className="analytics-empty">هنوز داده‌ای برای نمایش وجود ندارد.</div>
  return (
    <div className="analytics-weekdays" role="list">
      {stats.map((item) => (
        <div className="analytics-weekday" role="listitem" key={item.name} title={item.name + ': میانگین ' + formatNumber(item.value, 1)}>
          <strong>{formatNumber(item.value, item.value < 10 ? 1 : 0)}</strong>
          <span className={'analytics-weekday-bar' + (item.value === max ? ' is-top' : '')} style={{ height: Math.max(3, (item.value / max) * 100) + '%' }} />
          <small>{item.name}</small>
        </div>
      ))}
    </div>
  )
}

export function ShareBars({ items, labelOf, total, valueKey = 'views', ltrLabels = false }) {
  const max = Math.max(1, ...items.map((item) => Number(item[valueKey] || 0)))
  return (
    <div className="analytics-bar-list">
      {items.map((item) => {
        const value = Number(item[valueKey] || 0)
        const label = labelOf(item)
        return (
          <div className="analytics-bar-row" key={label}>
            <div className="analytics-bar-meta">
              <span title={label} className={ltrLabels ? 'is-ltr' : ''}>{label}</span>
              <strong>{formatNumber(value)}<em>{total ? formatNumber((value / total) * 100) + '٪' : ''}</em></strong>
            </div>
            <div className="analytics-bar-track"><span style={{ width: Math.max(3, (value / max) * 100) + '%' }} /></div>
          </div>
        )
      })}
    </div>
  )
}

export function SegmentBar({ parts }) {
  const total = parts.reduce((sum, part) => sum + part.value, 0)
  if (!total) return null
  return (
    <div>
      <div className="analytics-segments" role="img" aria-label={parts.map((part) => part.label + ' ' + formatNumber((part.value / total) * 100) + ' درصد').join('، ')}>
        {parts.map((part, i) => <i key={part.label} style={{ width: (part.value / total) * 100 + '%', opacity: Math.max(0.3, 1 - i * 0.28) }} />)}
      </div>
      <div className="analytics-segment-legend">
        {parts.map((part, i) => (
          <div key={part.label}>
            <i style={{ opacity: Math.max(0.3, 1 - i * 0.28) }} />
            <span>{part.label}</span>
            <strong>{formatNumber((part.value / total) * 100)}٪</strong>
            <small>{formatNumber(part.value)} بازدید</small>
          </div>
        ))}
      </div>
    </div>
  )
}
