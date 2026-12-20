import { useCallback, useEffect, useMemo, useState } from 'react'
import {
  LuActivity,
  LuArrowDownRight,
  LuArrowUpRight,
  LuChartNoAxesCombined,
  LuEye,
  LuGlobe,
  LuMinus,
  LuPrinter,
  LuRefreshCw,
  LuUsers,
} from 'react-icons/lu'
import { supabase } from '../lib/supabase'
import { formatNumber, percentChange } from '../lib/analyticsFormat'
import { ShareBars, SegmentBar, TrendChart, WeekdayChart } from './AnalyticsCharts'
import './AdminAnalytics.css'

const RANGE_OPTIONS = [
  { value: 7, label: '۷ روز' },
  { value: 30, label: '۳۰ روز' },
  { value: 90, label: '۹۰ روز' },
]

const DEVICE_LABELS = {
  desktop: 'کامپیوتر',
  mobile: 'موبایل',
  tablet: 'تبلت',
  unknown: 'نامشخص',
}

function formatDay(value) {
  const date = new Date(String(value) + 'T12:00:00Z')
  return new Intl.DateTimeFormat('fa-IR', {
    month: 'short',
    day: 'numeric',
    timeZone: 'UTC',
  }).format(date)
}

function formatFullDay(value) {
  const date = new Date(String(value) + 'T12:00:00Z')
  return new Intl.DateTimeFormat('fa-IR', { weekday: 'long', year: 'numeric', month: 'long', day: 'numeric', timeZone: 'UTC' }).format(date)
}

function getRangeDates(days) {
  const to = new Date()
  to.setUTCHours(0, 0, 0, 0)
  to.setUTCDate(to.getUTCDate() + 1)
  const from = new Date(to)
  from.setUTCDate(from.getUTCDate() - days)
  const previousFrom = new Date(from)
  previousFrom.setUTCDate(previousFrom.getUTCDate() - days)
  return { from: from.toISOString(), to: to.toISOString(), previousFrom: previousFrom.toISOString() }
}

function Delta({ current, previous, label }) {
  const change = percentChange(current, previous)
  if (change === null) return <span className="analytics-delta is-new" title={'در ' + label + ' داده‌ای نبود'}>جدید</span>
  const rounded = Math.round(change)
  const Icon = rounded > 0 ? LuArrowUpRight : rounded < 0 ? LuArrowDownRight : LuMinus
  const tone = rounded > 0 ? 'is-up' : rounded < 0 ? 'is-down' : 'is-flat'
  return (
    <span className={'analytics-delta ' + tone} title={'نسبت به ' + label}>
      <Icon aria-hidden="true" />
      {(rounded > 0 ? '+' : '') + formatNumber(rounded)}٪
    </span>
  )
}

function MetricCard({ Icon, label, value, hint, tone = '', delta }) {
  return (
    <article className={'analytics-metric ' + tone}>
      <span className="analytics-metric-icon"><Icon aria-hidden="true" /></span>
      <div className="analytics-metric-copy">
        <span>{label}</span>
        <div className="analytics-metric-value"><strong>{formatNumber(value)}</strong>{delta}</div>
        {hint && <small>{hint}</small>}
      </div>
    </article>
  )
}

function BarList({ title, description, items, labelKey, icon: Icon, emptyText, total, ltrLabels = false }) {
  return (
    <section className="admin-panel analytics-list-panel">
      <div className="admin-panel-heading">
        <div><h2>{title}</h2>{description && <p>{description}</p>}</div>
        {Icon && <Icon aria-hidden="true" />}
      </div>
      {items.length === 0 ? <div className="analytics-empty">{emptyText}</div> : <ShareBars items={items} labelOf={(item) => item[labelKey]} total={total} ltrLabels={ltrLabels} />}
    </section>
  )
}

function AdminAnalytics() {
  const [range, setRange] = useState(30)
  const [data, setData] = useState(null)
  const [previous, setPrevious] = useState(null)
  const [metric, setMetric] = useState('views')
  const [compare, setCompare] = useState(true)
  const [loading, setLoading] = useState(true)
  const [refreshing, setRefreshing] = useState(false)
  const [error, setError] = useState('')

  const loadAnalytics = useCallback(async (isRefresh = false) => {
    if (isRefresh) setRefreshing(true)
    else setLoading(true)
    setError('')
    try {
      const dates = getRangeDates(range)
      const [result, previousResult] = await Promise.all([
        supabase.getSiteAnalytics(dates.from, dates.to),
        // The comparison is optional: a failure here must not hide the current period.
        supabase.getSiteAnalytics(dates.previousFrom, dates.from).catch(() => null),
      ])
      setData(result)
      setPrevious(previousResult)
    } catch (err) {
      setError(err?.message || 'دریافت آمار سایت انجام نشد.')
    } finally {
      setLoading(false)
      setRefreshing(false)
    }
  }, [range])

  useEffect(() => { Promise.resolve().then(loadAnalytics) }, [loadAnalytics])

  const daily = useMemo(() => data?.daily || [], [data])
  const totals = data?.summary || {}
  const prevTotals = previous?.summary || null
  const prevDaily = previous?.daily || null
  const compareLabel = formatNumber(range) + ' روز قبل'
  const averageViews = useMemo(() => {
    if (!daily.length) return 0
    return Math.round(daily.reduce((sum, day) => sum + Number(day.views || 0), 0) / daily.length)
  }, [daily])
  const pagesPerVisitor = Number(totals.unique_visitors) ? Number(totals.page_views) / Number(totals.unique_visitors) : 0
  const pagesPerSession = Number(totals.sessions) ? Number(totals.page_views) / Number(totals.sessions) : 0
  const periodLabel = daily.length ? formatFullDay(daily[0].date) + ' تا ' + formatFullDay(daily[daily.length - 1].date) : ''
  const deviceParts = useMemo(() => (data?.devices || [])
    .map((item) => ({ label: DEVICE_LABELS[item.device] || DEVICE_LABELS.unknown, value: Number(item.views || 0) }))
    .filter((item) => item.value > 0)
    .sort((a, b) => b.value - a.value), [data])

  return (
    <div className="admin-analytics">
      <div className="analytics-toolbar">
        <div>
          <span className="analytics-eyebrow">CHARTMASTERS / INSIGHTS</span>
          <p>نمای کلی عملکرد و رفتار بازدیدکنندگان سایت</p>
        </div>
        <div className="analytics-toolbar-actions">
          <div className="analytics-range" aria-label="بازه زمانی آمار">
            {RANGE_OPTIONS.map((option) => (
              <button
                key={option.value}
                type="button"
                className={range === option.value ? 'active' : ''}
                aria-pressed={range === option.value}
                onClick={() => setRange(option.value)}
              >
                {option.label}
              </button>
            ))}
          </div>
          <button type="button" className="admin-secondary-button analytics-refresh" onClick={() => loadAnalytics(true)} disabled={loading || refreshing}>
            <LuRefreshCw className={refreshing ? 'is-spinning' : ''} aria-hidden="true" />
            بروزرسانی
          </button>
          <button type="button" className="admin-secondary-button analytics-refresh" onClick={() => window.print()} disabled={loading || !data}>
            <LuPrinter aria-hidden="true" />
            گزارش چاپی
          </button>
        </div>
      </div>

      {error && <div className="admin-alert error">{error}</div>}
      {data && (
        <div className="analytics-print-head">
          <strong>گزارش آمار سایت چارت مسترز</strong>
          <span>{periodLabel}</span>
        </div>
      )}

      {loading ? <div className="admin-panel analytics-loading">در حال دریافت آمار واقعی سایت...</div> : !data ? <div className="admin-panel analytics-loading">آمار هنوز قابل دریافت نیست. خطای بالا را بررسی کنید.</div> : (
        <>
          <div className="analytics-metrics-grid">
            <MetricCard Icon={LuEye} label="بازدید صفحات" value={totals.page_views} hint="تعداد کل صفحات مشاهده‌شده" delta={prevTotals && <Delta current={totals.page_views} previous={prevTotals.page_views} label={compareLabel} />} />
            <MetricCard Icon={LuUsers} label="بازدیدکننده یکتا" value={totals.unique_visitors} hint="شناسه‌های مرورگر در بازه انتخابی" tone="is-green" delta={prevTotals && <Delta current={totals.unique_visitors} previous={prevTotals.unique_visitors} label={compareLabel} />} />
            <MetricCard Icon={LuActivity} label="نشست‌ها" value={totals.sessions} hint="نشست‌های مرورگر در بازه انتخابی" delta={prevTotals && <Delta current={totals.sessions} previous={prevTotals.sessions} label={compareLabel} />} />
            <MetricCard Icon={LuGlobe} label="کاربران ثبت‌نام‌شده" value={totals.registered_users} hint={formatNumber(totals.new_users) + ' ثبت‌نام در این بازه'} delta={prevTotals && <Delta current={totals.new_users} previous={prevTotals.new_users} label={compareLabel} />} />
          </div>

          <div className="analytics-secondary-metrics">
            <div><span>بازدیدکنندگان فعال در ۵ دقیقه اخیر</span><strong>{formatNumber(totals.active_visitors)}</strong></div>
            <div><span>میانگین بازدید روزانه</span><strong>{formatNumber(averageViews)}</strong></div>
            <div><span>صفحه به‌ازای هر بازدیدکننده</span><strong>{formatNumber(pagesPerVisitor, 1)}</strong></div>
            <div><span>صفحه به‌ازای هر نشست</span><strong>{formatNumber(pagesPerSession, 1)}</strong></div>
          </div>

          <section className="admin-panel analytics-chart-panel">
            <div className="admin-panel-heading">
              <div><h2>روند روزانه</h2><p>{metric === 'views' ? 'تعداد بازدید صفحات در هر روز' : 'تعداد بازدیدکنندهٔ یکتا در هر روز'}؛ محور عمودی از صفر شروع می‌شود</p></div>
              <LuChartNoAxesCombined aria-hidden="true" />
            </div>
            {daily.length === 0 ? <div className="analytics-empty">هنوز داده‌ای برای نمایش وجود ندارد.</div> : (
              <>
                <div className="analytics-chart-controls">
                  <div className="analytics-range" role="group" aria-label="معیار نمودار">
                    <button type="button" className={metric === 'views' ? 'active' : ''} aria-pressed={metric === 'views'} onClick={() => setMetric('views')}>بازدید صفحات</button>
                    <button type="button" className={metric === 'visitors' ? 'active' : ''} aria-pressed={metric === 'visitors'} onClick={() => setMetric('visitors')}>بازدیدکننده</button>
                  </div>
                  <div className="analytics-chart-key">
                    <span className="key-line">این دوره</span>
                    {prevDaily && <label className="key-prev"><input type="checkbox" checked={compare} onChange={(event) => setCompare(event.target.checked)} /> {compareLabel}</label>}
                    <span className="key-ref">میانگین</span>
                  </div>
                </div>
                <TrendChart
                  daily={daily}
                  previous={prevDaily}
                  metric={metric}
                  metricLabel={metric === 'views' ? 'بازدید' : 'بازدیدکننده'}
                  showPrevious={compare}
                  formatDay={formatDay}
                  formatFullDay={formatFullDay}
                />
                <details className="analytics-table-view">
                  <summary>نمایش جدول داده‌ها</summary>
                  <div className="analytics-table-scroll">
                    <table>
                      <thead><tr><th>تاریخ</th><th>بازدید صفحات</th><th>بازدیدکننده</th></tr></thead>
                      <tbody>{daily.map((item) => <tr key={item.date}><td>{formatFullDay(item.date)}</td><td>{formatNumber(item.views)}</td><td>{formatNumber(item.visitors)}</td></tr>)}</tbody>
                    </table>
                  </div>
                </details>
              </>
            )}
          </section>

          <div className="analytics-detail-grid">
            <section className="admin-panel">
              <div className="admin-panel-heading"><div><h2>روزهای هفته</h2><p>میانگین بازدید صفحات در هر روز هفته؛ پرترددترین روز پررنگ است</p></div></div>
              <WeekdayChart daily={daily} />
            </section>
            <section className="admin-panel analytics-devices-panel">
              <div className="admin-panel-heading"><div><h2>دستگاه بازدیدکنندگان</h2><p>سهم هر نوع دستگاه از بازدیدها</p></div></div>
              {deviceParts.length === 0 ? <div className="analytics-empty">هنوز داده‌ای برای نمایش وجود ندارد.</div> : <SegmentBar parts={deviceParts} />}
            </section>
          </div>

          <div className="analytics-detail-grid">
            <BarList title="صفحات پربازدید" description="سهم هر صفحه از کل بازدیدها" items={data?.top_pages || []} labelKey="path" icon={LuEye} total={Number(totals.page_views)} ltrLabels emptyText="هنوز بازدیدی ثبت نشده است." />
            <BarList title="منابع ورودی" description="بازدیدکنندگان از چه سایت‌هایی آمده‌اند؟" items={data?.referrers || []} labelKey="source" icon={LuGlobe} total={Number(totals.page_views)} emptyText="هنوز منبع ورودی ثبت نشده است." />
          </div>

          <p className="analytics-privacy-note">
            آمار بازدید از زمان فعال‌شدن این قابلیت جمع‌آوری می‌شود و بازدیدهای گذشته قابل بازیابی نیستند.
            «بازدیدکننده یکتا» بر اساس شناسه ناشناس مرورگر محاسبه می‌شود و الزاماً معادل یک انسان نیست.
            مقایسه با دورهٔ قبل برای بازهٔ هم‌اندازه است و روز جاری هنوز کامل نشده است.
          </p>
        </>
      )}
    </div>
  )
}

export default AdminAnalytics
