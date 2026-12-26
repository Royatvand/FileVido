import { useEffect, useState } from 'react'
import { Link } from 'react-router-dom'
import { supabase } from '../lib/supabase'
import { setPageSeo } from '../lib/seo'
import './Magazine.css'
function renderInline(text) {
  const parts = String(text).split(/(\[[^\]]+\]\([^)\s]+\))/g)
  return parts.map((part, i) => {
    const m = part.match(/^\[([^\]]+)\]\(([^)\s]+)\)$/)
    if (!m) return part
    const [, label, href] = m
    if (href.startsWith('/')) return <Link key={i} to={href} className="article-inline-link">{label}</Link>
    return <a key={i} href={href} target="_blank" rel="noopener noreferrer" className="article-inline-link">{label}</a>
  })
}
function renderContent(content = '', illustrationUrl = '', illustrationAlt = '') {
  const nodes = []; let list = []; let illustrationInserted = false
  const flush = () => { if (list.length) { nodes.push(<ul key={'list-' + nodes.length}>{list}</ul>); list = [] } }
  String(content).split(/\r?\n/).forEach((line, index) => {
    const value = line.trim(); if (!value) return
    const imageMatch = value.match(/^!\[([^\]]*)\]\((\/images\/articles\/[a-z0-9-]+\.svg)\)$/)
    if (imageMatch) {
      flush()
      nodes.push(<figure className="article-inline-figure" key={index}><img src={imageMatch[2]} alt={imageMatch[1]} loading="lazy" /><figcaption>{imageMatch[1]}</figcaption></figure>)
      illustrationInserted = true
    } else if (/^[-*] /.test(value)) list.push(<li key={index}>{renderInline(value.slice(2))}</li>)
    else {
      flush()
      if (value.startsWith('### ')) nodes.push(<h3 key={index}>{renderInline(value.slice(4))}</h3>)
      else if (value.startsWith('## ') || value.startsWith('# ')) nodes.push(<h2 key={index}>{renderInline(value.replace(/^#{1,2} /, ''))}</h2>)
      else {
        nodes.push(<p key={index}>{renderInline(value)}</p>)
        if (illustrationUrl && !illustrationInserted) {
          nodes.push(<figure className="article-inline-figure" key={'illustration-' + index}><img src={illustrationUrl} alt={illustrationAlt || 'نمودار آموزشی'} loading="lazy" /><figcaption>نمودار آموزشی اختصاصی چارت مسترز</figcaption></figure>)
          illustrationInserted = true
        }
      }
    }
  })
  flush()
  if (illustrationUrl && !illustrationInserted) nodes.push(<figure className="article-inline-figure" key="article-illustration"><img src={illustrationUrl} alt={illustrationAlt || 'نمودار آموزشی'} loading="lazy" /><figcaption>نمودار آموزشی اختصاصی چارت مسترز</figcaption></figure>)
  return nodes
}
function ArticlePage({ slug }) {
  const [article, setArticle] = useState(null), [loading, setLoading] = useState(true), [error, setError] = useState('')
  useEffect(() => {
    let active = true
    supabase.select('articles', '&slug=eq.' + encodeURIComponent(slug) + '&status=eq.published&limit=1').then((rows) => {
      if (!active) return
      const item = rows?.[0] || null; setArticle(item)
      if (item) setPageSeo({ title: item.seo_title || item.title + ' | چارت مسترز', description: item.seo_description || item.excerpt, image: item.cover_url, path: '/article/' + item.slug })
    }).catch((err) => { if (active) setError(err.message || 'دریافت مقاله انجام نشد.') }).finally(() => { if (active) setLoading(false) })
    return () => { active = false }
  }, [slug])
  if (loading) return <main className="article-loading" dir="rtl">در حال دریافت مقاله...</main>
  if (!article) return <main className="article-loading" dir="rtl"><h1>مقاله پیدا نشد</h1><p>{error || 'ممکن است مقاله حذف شده یا هنوز منتشر نشده باشد.'}</p><Link to="/magazine">بازگشت به مجله</Link></main>
  return <main className="article-page" dir="rtl"><nav className="article-breadcrumb"><Link to="/">خانه</Link><span>/</span><Link to="/magazine">مجله</Link><span>/</span><span>{article.category}</span></nav>
    <header className="article-header"><span className="magazine-card-category">{article.category}</span><h1>{article.title}</h1><p>{article.excerpt}</p><div className="magazine-card-meta"><span>{article.author}</span><span>{new Date(article.published_at || article.created_at).toLocaleDateString('fa-IR')}</span><span>زمان مطالعه: {Math.max(1, Math.ceil(String(article.content || '').split(/\s+/).length / 220))} دقیقه</span></div></header>
    {article.cover_url && <div className="article-cover"><img src={article.cover_url} alt={article.title} /></div>}<article className="article-content">{renderContent(article.content, article.illustration_url, article.title)}</article>
    <footer className="article-footer"><div><strong>یادگیری در چارت مسترز ادامه دارد.</strong><p>برای دیدن آموزش‌های ویدیویی مرتبط، آرشیو دوره‌ها را ببین.</p></div><Link to="/videos">رفتن به آرشیو ویدیوها ←</Link></footer><Link className="article-back" to="/magazine">← بازگشت به مجله</Link>
  </main>
}
export default ArticlePage
