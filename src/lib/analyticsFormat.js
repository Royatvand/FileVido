export function formatNumber(value, digits = 0) {
  return Number(value || 0).toLocaleString('fa-IR', { minimumFractionDigits: digits, maximumFractionDigits: digits })
}

// null means the previous period had no data, so a percentage would be meaningless.
export function percentChange(current, previous) {
  const cur = Number(current || 0)
  const prev = Number(previous || 0)
  if (!prev) return cur > 0 ? null : 0
  return ((cur - prev) / prev) * 100
}
