import './RichText.css'
import { ICON_TOKEN_RE, iconUrl } from '../lib/iconTokens'

const SAFE_URL = /^(https?:|mailto:)/i

function renderInline(source, keyPrefix = 'inline') {
  const tokens = []
  const pattern = new RegExp(
    `(${ICON_TOKEN_RE.source}|\\\\*\\\\*[^*]+?\\\\*\\\\*|~~[^~]+?~~|\\\\*[^*]+?\\\\*|_[^_]+_|\x60[^\x60]+\x60|\\\\[[^\\\\]]+\\\\]\\\\([^)]+\\\\))`,
    'g',
  )
  let last = 0
  let match
  while ((match = pattern.exec(source)) !== null) {
    if (match.index > last) tokens.push(source.slice(last, match.index))
    const token = match[0]
    const key = `${keyPrefix}-${match.index}`
    if (ICON_TOKEN_RE.test(token)) {
      const icon = token.match(ICON_TOKEN_RE)
      tokens.push(<img key={key} className="inline-icon" src={iconUrl(icon[1], icon[2])} alt="" loading="lazy" decoding="async" />)
      ICON_TOKEN_RE.lastIndex = 0
    } else if (token.startsWith('**')) {
      tokens.push(<strong key={key}>{token.slice(2, -2)}</strong>)
    } else if (token.startsWith('~~')) {
      tokens.push(<del key={key}>{token.slice(2, -2)}</del>)
    } else if (token.startsWith('`')) {
      tokens.push(<code key={key}>{token.slice(1, -1)}</code>)
    } else if (token.startsWith('[')) {
      const link = token.match(/^\\[([^\\]]+)\\]\\(([^)]+)\\)$/)
      if (link && SAFE_URL.test(link[2].trim())) {
        tokens.push(<a key={key} href={link[2].trim()} target="_blank" rel="noopener noreferrer">{link[1]}</a>)
      } else {
        tokens.push(link?.[1] || token)
      }
    } else {
      tokens.push(<em key={key}>{token.slice(1, -1)}</em>)
    }
    last = pattern.lastIndex
  }
  if (last < source.length) tokens.push(source.slice(last))
  return tokens
}

function renderBlocks(source, compact) {
  const lines = source.replace(/\\r\\n?/g, '\\n').split('\\n')
  const blocks = []
  let paragraph = []
  let list = []
  let listType = null

  const flushParagraph = () => {
    if (!paragraph.length) return
    const content = paragraph.join(' ').trim()
    if (content) blocks.push(compact
      ? <span key={`p-${blocks.length}`}>{renderInline(content, `p-${blocks.length}`)}</span>
      : <p key={`p-${blocks.length}`}>{renderInline(content, `p-${blocks.length}`)}</p>)
    paragraph = []
  }
  const flushList = () => {
    if (!list.length) return
    const Tag = listType === 'ol' ? 'ol' : 'ul'
    blocks.push(<Tag key={`list-${blocks.length}`}>{list.map((item, index) => <li key={index}>{renderInline(item, `li-${blocks.length}-${index}`)}</li>)}</Tag>)
    list = []
    listType = null
  }

  lines.forEach((line, index) => {
    const trimmed = line.trim()
    const heading = trimmed.match(/^(#{1,4})\\s+(.+)$/)
    const unordered = trimmed.match(/^[-*+]\\s+(.+)$/)
    const ordered = trimmed.match(/^\\d+[.)]\\s+(.+)$/)
    if (!trimmed) { flushParagraph(); flushList(); return }
    if (!compact && heading) {
      flushParagraph(); flushList()
      const Tag = `h${Math.min(heading[1].length + 1, 5)}`
      blocks.push(<Tag key={`h-${index}`}>{renderInline(heading[2], `h-${index}`)}</Tag>)
      return
    }
    if (!compact && /^---+$/.test(trimmed)) {
      flushParagraph(); flushList(); blocks.push(<hr key={`hr-${index}`} />); return
    }
    if (!compact && trimmed.startsWith('> ')) {
      flushParagraph(); flushList()
      blocks.push(<blockquote key={`q-${index}`}>{renderInline(trimmed.slice(2), `q-${index}`)}</blockquote>)
      return
    }
    if (!compact && (unordered || ordered)) {
      flushParagraph()
      const nextType = ordered ? 'ol' : 'ul'
      if (listType && listType !== nextType) flushList()
      listType = nextType
      list.push((unordered || ordered)[1])
      return
    }
    flushList()
    paragraph.push(trimmed)
  })
  flushParagraph()
  flushList()
  return blocks
}

function RichText({ text = '', compact = false }) {
  const source = String(text || '')
  return <div className={compact ? 'rich-text rich-text--compact' : 'rich-text'} dir="rtl">{renderBlocks(source, compact)}</div>
}

export default RichText
