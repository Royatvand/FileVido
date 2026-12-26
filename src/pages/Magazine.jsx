import { useEffect, useMemo, useState } from 'react'
import { Link } from 'react-router-dom'
import { supabase } from '../lib/supabase'
import { setPageSeo } from '../lib/seo'
import './Magazine.css'
const CATEGORIES = ['همه', 'ICT', 'اسمارت مانی', 'پرایس اکشن', 'مدیریت ریسک', 'روان‌شناسی ترید', 'استراتژی معاملاتی']
function Magazine() {
  const [articles, setArticles] = useState([]), [category, setCategory] = useState('همه'), [search, setSearch] = useState(''), [loading, setLoading] = useState(true), [error, setError] = useState('')
  useEffect(() => {
    setPageSeo({ title: 'مجله ترید و آموزش بازارهای مالی | چارت مسترز', description: 'مقاله‌های تخصصی و کاربردی درباره ICT، اسمارت مانی، پرایس اکشن، مدیریت ریسک و روان‌شناسی معامله‌گری.', path: '/magazine' })
    let active = true
    supabase.select('articles', '&status=eq.published&order=published_at.desc.nullslast&limit=60').then((rows) => { if (active) setArticles(rows || []) }).catch((err) => { if (active) setError(err.message || 'دریافت مقاله‌ها انجام نشد.') }).finally(() => { if (active) setLoading(false) })
    return () => { active = false }
  }, [])
  const filtered = useMemo(() => {
    const term = search.trim().toLocaleLowerCase('fa')
    return articles.filter((item) => (category === 'همه' || item.category === category) && (!term || [item.title, item.excerpt, ...(item.tags || [])].join(' ').toLocaleLowerCase('fa').includes(term)))
  }, [articles, category, search])
  const featured = filtered.find((item) => item.is_featured) || filtered[0]
  return <section className="magazine-page" dir="rtl">
    <div className="magazine-hero"><span className="magazine-eyebrow">CHARTMASTERS JOURNAL</span><h1>دانش بازار، <span>یک قدم جلوتر.</span></h1><p>مقاله‌های کاربردی و تحلیل‌های آموزشی برای درک بهتر بازارهای مالی؛ بدون حاشیه، با مثال و نگاه عملی.</p><div className="magazine-search"><span>⌕</span><input value={search} onChange={(e) => setSearch(e.target.value)} placeholder="دنبال چه موضوعی هستی؟" aria-label="جست‌وجو در مقاله‌ها" /></div></div>
    <div className="magazine-categories">{CATEGORIES.map((item) => <button key={item} className={category === item ? 'active' : ''} onClick={() => setCategory(item)}>{item}</button>)}</div>
    {loading ? <div className="magazine-state">در حال بارگذاری مقاله‌ها...</div> : error ? <div className="magazine-state is-error">{error}<small>ابتدا فایل supabase/articles.sql را در Supabase اجرا کنید.</small></div> : !filtered.length ? <div className="magazine-state">هنوز مقاله‌ای برای نمایش وجود ندارد.</div> : <>
      {featured && <Link className="magazine-featured" to={'/article/' + encodeURIComponent(featured.slug)}><div className="magazine-featured-image">{featured.cover_url ? <img src={featured.cover_url} alt="" /> : <div className="magazine-cover-placeholder">CM<span>✦</span></div>}<span className="magazine-featured-label">پیشنهاد سردبیر</span></div><div className="magazine-featured-copy"><span className="magazine-card-category">{featured.category}</span><h2>{featured.title}</h2><p>{featured.excerpt}</p><div className="magazine-card-meta"><span>{featured.author}</span><span>{new Date(featured.published_at || featured.created_at).toLocaleDateString('fa-IR')}</span></div><strong>مطالعه مقاله ←</strong></div></Link>}
      <div className="magazine-section-heading"><div><span>مطالب تازه</span><h2>آخرین مقاله‌ها</h2></div><small>{filtered.length} مقاله</small></div>
      <div className="magazine-grid">{filtered.filter((item) => item.id !== featured?.id).map((item) => <Link className="magazine-card" key={item.id} to={'/article/' + encodeURIComponent(item.slug)}><div className="magazine-card-image">{item.cover_url ? <img src={item.cover_url} alt="" loading="lazy" /> : <div className="magazine-cover-placeholder">CM<span>✦</span></div>}</div><div className="magazine-card-body"><span className="magazine-card-category">{item.category}</span><h3>{item.title}</h3><p>{item.excerpt}</p><div className="magazine-card-meta"><span>{item.author}</span><span>{new Date(item.published_at || item.created_at).toLocaleDateString('fa-IR')}</span></div></div></Link>)}</div>
    </>}
    <div className="magazine-bottom-cta"><div><span>یادگیری را ادامه بده</span><h2>مقاله را بخوان، بعد در بازار تمرین کن.</h2><p>برای یادگیری عمیق‌تر، سراغ ویدیوها و دوره‌های آموزشی چارت مسترز برو.</p></div><Link to="/videos">مشاهده آموزش‌ها ←</Link></div>
  </section>
}
export default Magazine
