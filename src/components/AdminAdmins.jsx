import { useCallback, useEffect, useState } from 'react'
import { supabase } from '../lib/supabase'

const SQL_HINT = 'ابتدا فایل supabase/admin-management.sql را در Supabase (SQL Editor) اجرا کن.'

function friendlyError(error) {
  const text = String(error?.message || '')
  if (/admin_list_admins|admin_set_admin|schema cache|PGRST202|404/i.test(text) || error?.status === 404) return SQL_HINT
  return text || 'درخواست انجام نشد.'
}

function AdminAdmins({ onNotice }) {
  const [currentUserId, setCurrentUserId] = useState(null)
  const [admins, setAdmins] = useState([])
  const [loading, setLoading] = useState(true)
  const [email, setEmail] = useState('')
  const [saving, setSaving] = useState(false)
  const [busyId, setBusyId] = useState(null)

  const loadAdmins = useCallback(async () => {
    setLoading(true)
    try {
      setAdmins((await supabase.listAdmins()) || [])
    } catch (error) {
      onNotice?.({ type: 'error', text: friendlyError(error) })
    } finally {
      setLoading(false)
    }
  }, [onNotice])

  useEffect(() => { Promise.resolve().then(loadAdmins) }, [loadAdmins])
  useEffect(() => {
    let active = true
    supabase.getUser().then((user) => { if (active) setCurrentUserId(user?.id || null) }).catch(() => {})
    return () => { active = false }
  }, [])

  async function addAdmin(event) {
    event.preventDefault()
    const value = email.trim()
    if (!value) return
    setSaving(true)
    try {
      const result = await supabase.setAdminByEmail(value, true)
      onNotice?.({ type: 'success', text: `${result?.email || value} حالا ادمین است. برای فعال شدن دسترسی باید یک‌بار از حسابش خارج و دوباره وارد شود.` })
      setEmail('')
      await loadAdmins()
    } catch (error) {
      onNotice?.({ type: 'error', text: friendlyError(error) })
    } finally {
      setSaving(false)
    }
  }

  async function removeAdmin(admin) {
    if (!window.confirm(`دسترسی ادمین ${admin.email} حذف شود؟`)) return
    setBusyId(admin.id)
    try {
      await supabase.setAdminByEmail(admin.email, false)
      onNotice?.({ type: 'success', text: `دسترسی ${admin.email} حذف شد. با اولین تازه‌سازی نشست، ادمین بودنش تمام می‌شود.` })
      await loadAdmins()
    } catch (error) {
      onNotice?.({ type: 'error', text: friendlyError(error) })
    } finally {
      setBusyId(null)
    }
  }

  const formatDate = (value) => (value ? new Date(value).toLocaleDateString('fa-IR') : '—')

  return (
    <div className="admin-panel">
      <div className="admin-panel-heading">
        <div>
          <h2>ادمین‌ها</h2>
          <p>فقط کسی که قبلاً در سایت ثبت‌نام کرده را می‌شود ادمین کرد.</p>
        </div>
      </div>

      <form className="admin-category-form" onSubmit={addAdmin}>
        <input
          type="email"
          dir="ltr"
          value={email}
          onChange={(event) => setEmail(event.target.value)}
          placeholder="ایمیل کاربر، مثلاً name@example.com"
          aria-label="ایمیل کاربر"
          required
        />
        <button type="submit" className="admin-primary-button" style={{ whiteSpace: 'nowrap' }} disabled={saving}>
          {saving ? 'در حال افزودن...' : 'افزودن ادمین'}
        </button>
      </form>

      <div className="admin-table-wrap" style={{ marginTop: 22 }}>
        <table className="admin-table">
          <thead><tr><th>ایمیل</th><th>تاریخ ساخت حساب</th><th>آخرین ورود</th><th>عملیات</th></tr></thead>
          <tbody>
            {loading && <tr><td colSpan="4">در حال بارگذاری...</td></tr>}
            {!loading && admins.length === 0 && <tr><td colSpan="4">ادمینی پیدا نشد.</td></tr>}
            {admins.map((admin) => (
              <tr key={admin.id}>
                <td dir="ltr" style={{ textAlign: 'right' }}>{admin.email}{admin.id === currentUserId ? ' (تو)' : ''}</td>
                <td>{formatDate(admin.created_at)}</td>
                <td>{formatDate(admin.last_sign_in_at)}</td>
                <td>
                  <div className="admin-row-actions">
                    {admin.id === currentUserId
                      ? <span>—</span>
                      : <button type="button" className="danger" disabled={busyId === admin.id} onClick={() => removeAdmin(admin)}>حذف دسترسی</button>}
                  </div>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </div>
  )
}

export default AdminAdmins
