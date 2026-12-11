const DB_NAME = 'chartmasters-ad-preview'
const DB_VERSION = 1
const STORE_NAME = 'campaigns'

function openDatabase() {
  if (typeof indexedDB === 'undefined') {
    return Promise.reject(new Error('ذخیره‌سازی محلی این مرورگر در دسترس نیست.'))
  }

  return new Promise((resolve, reject) => {
    const request = indexedDB.open(DB_NAME, DB_VERSION)
    request.onupgradeneeded = () => {
      const database = request.result
      if (!database.objectStoreNames.contains(STORE_NAME)) {
        database.createObjectStore(STORE_NAME, { keyPath: 'id' })
      }
    }
    request.onsuccess = () => resolve(request.result)
    request.onerror = () => reject(request.error || new Error('بازکردن فضای ذخیره‌سازی تبلیغات انجام نشد.'))
  })
}

async function withStore(mode, operation) {
  const database = await openDatabase()
  return new Promise((resolve, reject) => {
    const transaction = database.transaction(STORE_NAME, mode)
    const store = transaction.objectStore(STORE_NAME)
    let request

    try {
      request = operation(store)
    } catch (error) {
      database.close()
      reject(error)
      return
    }

    transaction.oncomplete = () => {
      database.close()
      resolve(request?.result ?? null)
    }
    transaction.onerror = () => {
      database.close()
      reject(transaction.error || request?.error || new Error('ذخیره‌سازی اطلاعات تبلیغ انجام نشد.'))
    }
    transaction.onabort = () => {
      database.close()
      reject(transaction.error || new Error('تراکنش ذخیره‌سازی تبلیغ لغو شد.'))
    }
  })
}

export async function listPreviewAdCampaigns() {
  const records = await withStore('readonly', (store) => store.getAll())
  return (records || []).sort((a, b) => String(b.createdAt || '').localeCompare(String(a.createdAt || '')))
}

export async function savePreviewAdCampaign(campaign) {
  if (!campaign?.id || !(campaign.videoBlob instanceof Blob)) {
    throw new Error('فایل ویدیویی کمپین معتبر نیست. دوباره فایل را انتخاب کن.')
  }
  await withStore('readwrite', (store) => store.put(campaign))
  return campaign
}

export async function updatePreviewAdCampaignStatus(id, status) {
  if (!['active', 'draft'].includes(status)) throw new Error('وضعیت کمپین معتبر نیست.')
  return withStore('readwrite', (store) => {
    const request = store.get(id)
    request.onsuccess = () => {
      if (!request.result) return
      store.put({ ...request.result, status, updatedAt: new Date().toISOString() })
    }
    return request
  })
}

export async function removePreviewAdCampaign(id) {
  return withStore('readwrite', (store) => store.delete(id))
}

export async function getActivePreviewAdCampaign() {
  const campaigns = await listPreviewAdCampaigns()
  return campaigns
    .filter((campaign) => campaign.status === 'active' && campaign.placement === 'all' && campaign.videoBlob instanceof Blob)
    .sort((a, b) => {
      const impressionsDifference = Number(a.metrics?.impressions || 0) - Number(b.metrics?.impressions || 0)
      if (impressionsDifference !== 0) return impressionsDifference
      return String(a.updatedAt || a.createdAt || '').localeCompare(String(b.updatedAt || b.createdAt || ''))
    })[0] || null
}

const ALLOWED_METRICS = ['impressions', 'completed', 'skipped', 'clicks']

export async function recordPreviewAdMetric(id, metric) {
  if (!ALLOWED_METRICS.includes(metric)) return
  return withStore('readwrite', (store) => {
    const request = store.get(id)
    request.onsuccess = () => {
      if (!request.result) return
      const currentMetrics = request.result.metrics || {}
      store.put({
        ...request.result,
        metrics: {
          impressions: Number(currentMetrics.impressions || 0) + (metric === 'impressions' ? 1 : 0),
          completed: Number(currentMetrics.completed || 0) + (metric === 'completed' ? 1 : 0),
          skipped: Number(currentMetrics.skipped || 0) + (metric === 'skipped' ? 1 : 0),
          clicks: Number(currentMetrics.clicks || 0) + (metric === 'clicks' ? 1 : 0),
        },
      })
    }
    return request
  })
}
