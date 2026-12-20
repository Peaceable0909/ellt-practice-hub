// The Library tab of the mentor area (/mentor/library): write, edit, publish and take down the articles that appear at /library.
// Saving and publishing are checked again on the server (api/library.js), which is the only place that can change the library.
import { useCallback, useEffect, useMemo, useState } from 'react'
import { Link, Route, Routes, useNavigate, useParams } from 'react-router-dom'
import { ArrowLeft, ExternalLink, FilePlus2, Pencil } from 'lucide-react'
import { callLibrary, libraryAdvice } from '../../lib/libraryApi'
import { CATEGORIES, articleProblems, categoryLabel, cleanArticle, dayLabel, LIMITS, readingMinutes, renderBody, slugify, wordCount } from '../../lib/library'
import { ORIGIN } from '../../lib/origin'
import { Banner, Btn, Chip, Empty, LinkBtn, Spinner, fieldStyle, quietCard } from './ui'
import '../library/library.css'

const SITE = ORIGIN.replace(/^https:\/\//, '')

export default function LibraryTab() {
  return (
    <Routes>
      <Route index element={<Articles />} />
      <Route path="new" element={<Editor />} />
      <Route path=":id" element={<Editor />} />
    </Routes>
  )
}

const StatusChip = ({ status }) => (status === 'published' ? <Chip tone="green">Published</Chip> : <Chip tone="amber">Draft</Chip>)

// ── the list ─────────────────────────────────────────────────────────────────────────────────────────────────────

function Articles() {
  const [state, setState] = useState({ status: 'loading' })
  const load = useCallback(async () => {
    setState({ status: 'loading' })
    const res = await callLibrary('list')
    setState(res.ok ? { status: 'ready', articles: res.articles } : { status: 'error', res })
  }, [])
  useEffect(() => { load() }, [load])

  const articles = state.articles || []
  const live = articles.filter(a => a.status === 'published').length

  return (
    <section aria-labelledby="lib-admin-h">
      <div style={{ display: 'flex', alignItems: 'center', gap: 10, flexWrap: 'wrap', marginBottom: 6 }}>
        <h2 id="lib-admin-h" style={{ flex: 1, minWidth: 180, margin: 0, fontSize: 18, fontWeight: 900, color: 'var(--text)' }}>Learning Library</h2>
        <Btn small href="/library"><ExternalLink size={14} aria-hidden="true" /> See the library</Btn>
        <LinkBtn small tone="green" to="/mentor/library/new"><FilePlus2 size={14} aria-hidden="true" /> New article</LinkBtn>
      </div>
      <p style={{ margin: '0 0 14px', fontSize: 13, fontWeight: 600, lineHeight: 1.55, color: 'var(--textM)' }}>
        Articles you publish here appear at <b>{SITE}/library</b> for everyone to read, and for Google to find. A draft is only visible to you.
      </p>

      {state.status === 'loading' && <Spinner label="Loading articles" />}
      {state.status === 'error' && (() => {
        const a = libraryAdvice(state.res)
        return <Banner tone={state.res.error === 'library_not_set_up' || state.res.error === 'needs_service_key' ? 'amber' : 'coral'} title={a.title} action={<Btn small onClick={load}>Try again</Btn>}>{a.text}</Banner>
      })()}
      {state.status === 'ready' && articles.length === 0 && (
        <Empty icon={Pencil} title="No articles yet">Write the first one: pick a topic you know well, give it a clear title, and explain it as you would to a student.</Empty>
      )}
      {state.status === 'ready' && articles.length > 0 && (
        <>
          <div style={{ fontSize: 12, fontWeight: 800, color: 'var(--textM)', margin: '0 0 8px' }}>{live} published · {articles.length - live} {articles.length - live === 1 ? 'draft' : 'drafts'}</div>
          <ul style={{ listStyle: 'none', margin: 0, padding: 0, display: 'grid', gap: 10 }}>
            {articles.map(a => (
              <li key={a.id} style={{ ...quietCard, padding: '12px 14px', display: 'flex', gap: 10, alignItems: 'center', flexWrap: 'wrap' }}>
                <div style={{ flex: 1, minWidth: 200 }}>
                  <div style={{ display: 'flex', gap: 6, flexWrap: 'wrap', marginBottom: 5 }}>
                    <StatusChip status={a.status} />
                    <Chip tone="purple">{categoryLabel(a.category)}</Chip>
                  </div>
                  <div style={{ fontSize: 15, fontWeight: 900, color: 'var(--text)', lineHeight: 1.35, overflowWrap: 'anywhere' }}>{a.title}</div>
                  <div style={{ fontSize: 12, fontWeight: 700, color: 'var(--textM)', marginTop: 3 }}>
                    {a.word_count} words · changed {dayLabel(a.updated_at)}
                  </div>
                </div>
                {a.status === 'published' && <Btn small href={`/library/${a.slug}`}>View</Btn>}
                <LinkBtn small to={`/mentor/library/${a.id}`}>Edit</LinkBtn>
              </li>
            ))}
          </ul>
        </>
      )}
    </section>
  )
}

// ── the editor ───────────────────────────────────────────────────────────────────────────────────────────────────

const EMPTY = { title: '', slug: '', description: '', category: '', body: '' }
const fromRow = a => ({ title: a.title, slug: a.slug, description: a.description, category: a.category, body: a.body })
const metaOf = a => ({ id: a.id, status: a.status, published_at: a.published_at, updated_at: a.updated_at })

const labelStyle = { display: 'block', margin: '0 0 5px', fontSize: 12, fontWeight: 900, letterSpacing: '.05em', textTransform: 'uppercase', color: 'var(--textM)' }
const hintStyle = { margin: '5px 0 0', fontSize: 12, fontWeight: 600, lineHeight: 1.5, color: 'var(--textM)' }

/** "42 of 70 characters", amber when outside the range an article needs. */
function Count({ id, value, range }) {
  const n = value.length
  const ok = n >= range[0] && n <= range[1]
  return <p id={id} style={{ ...hintStyle, color: ok || n === 0 ? 'var(--textM)' : 'var(--amberT)' }}>{n} characters (needs {range[0]} to {range[1]})</p>
}

function Editor() {
  const { id } = useParams()
  const navigate = useNavigate()
  const [loadState, setLoadState] = useState(id ? { status: 'loading' } : { status: 'ready' })
  const [meta, setMeta] = useState(null)
  const [draft, setDraft] = useState(EMPTY)
  const [slugTouched, setSlugTouched] = useState(false)
  const [dirty, setDirty] = useState(false)
  const [busy, setBusy] = useState('')
  const [note, setNote] = useState(null)
  const [tab, setTab] = useState('write')
  const [ask, setAsk] = useState('')                       // 'unpublish' | 'delete': waiting for the second click

  const live = meta?.status === 'published'

  const adopt = useCallback(article => { setMeta(metaOf(article)); setDraft(fromRow(article)); setSlugTouched(true); setDirty(false) }, [])

  // Open an article that already exists (not when this very editor has just saved it and moved to its address)
  useEffect(() => {
    if (!id || meta?.id === id) return undefined
    let alive = true
    setLoadState({ status: 'loading' })
    callLibrary('get', { id }).then(res => {
      if (!alive) return
      if (res.ok) { adopt(res.article); setLoadState({ status: 'ready' }) } else setLoadState({ status: 'error', res })
    })
    return () => { alive = false }
  }, [id]) // eslint-disable-line react-hooks/exhaustive-deps

  useEffect(() => {
    if (!dirty) return undefined
    const warn = e => { e.preventDefault(); e.returnValue = '' }
    window.addEventListener('beforeunload', warn)
    return () => window.removeEventListener('beforeunload', warn)
  }, [dirty])

  const change = patch => { setDraft(d => ({ ...d, ...patch })); setDirty(true); setNote(null); setAsk('') }
  const onTitle = title => change({ title, ...(slugTouched || meta ? {} : { slug: slugify(title) }) })

  const fields = useMemo(() => cleanArticle(draft), [draft])
  const words = useMemo(() => wordCount(fields.body), [fields.body])
  const toPublish = useMemo(() => articleProblems(draft, { publish: true }), [draft])
  const preview = useMemo(() => (tab === 'preview' ? renderBody(fields.body).html : ''), [tab, fields.body])

  function fail(res) {
    const a = libraryAdvice(res)
    setNote({ tone: res.problems?.length || res.error === 'slug_taken' || res.error === 'slug_locked' ? 'amber' : 'coral', title: a.title, text: a.text, list: res.problems?.map(p => p.message) })
  }

  async function save({ quiet = false } = {}) {
    const problems = articleProblems(draft, { publish: live })
    if (problems.length) { setNote({ tone: 'amber', title: 'Fix this before saving', list: problems.map(p => p.message) }); return null }
    setBusy('save'); setNote(null)
    const res = await callLibrary('save', { article: { ...(meta ? { id: meta.id } : {}), ...draft } })
    setBusy('')
    if (!res.ok) { fail(res); return null }
    adopt(res.article)
    if (!id) navigate(`/mentor/library/${res.article.id}`, { replace: true })
    if (!quiet) setNote({ tone: 'green', title: 'Saved', text: live ? 'The changes are on the site now.' : 'Your draft is saved. It is not on the site until you publish it.' })
    return res.article
  }

  async function publish() {
    if (toPublish.length) { setNote({ tone: 'amber', title: 'Not ready to publish yet', list: toPublish.map(p => p.message) }); return }
    const saved = dirty || !meta ? await save({ quiet: true }) : meta
    if (!saved) return
    setBusy('publish'); setNote(null)
    const res = await callLibrary('publish', { id: saved.id })
    setBusy('')
    if (!res.ok) { fail(res); return }
    adopt(res.article)
    setNote({ tone: 'green', title: 'Published', text: `It is live at ${SITE}/library/${res.article.slug}. Google finds new pages through the sitemap, which can take days.` })
  }

  async function unpublish() {
    setBusy('unpublish'); setNote(null); setAsk('')
    const res = await callLibrary('unpublish', { id: meta.id })
    setBusy('')
    if (!res.ok) { fail(res); return }
    adopt(res.article)
    setNote({ tone: 'green', title: 'Taken down', text: 'The article is a draft again and is no longer on the site.' })
  }

  async function remove() {
    setBusy('delete'); setNote(null); setAsk('')
    const res = await callLibrary('delete', { id: meta.id })
    setBusy('')
    if (!res.ok) { fail(res); return }
    navigate('/mentor/library', { replace: true })
  }

  if (loadState.status === 'loading') return <Spinner label="Opening the article" />
  if (loadState.status === 'error') {
    const a = libraryAdvice(loadState.res)
    return <Banner tone="coral" title={a.title} action={<LinkBtn small to="/mentor/library">Back to the list</LinkBtn>}>{a.text}</Banner>
  }

  const control = { ...fieldStyle, fontSize: 15 }
  const dis = !!busy

  return (
    <section aria-labelledby="lib-edit-h">
      <Link to="/mentor/library" style={{ display: 'inline-flex', alignItems: 'center', gap: 6, marginBottom: 10, fontSize: 13, fontWeight: 800, color: 'var(--blueT)', textDecoration: 'none' }}>
        <ArrowLeft size={15} aria-hidden="true" /> All articles
      </Link>
      <div style={{ display: 'flex', alignItems: 'center', gap: 8, flexWrap: 'wrap', marginBottom: 12 }}>
        <h2 id="lib-edit-h" style={{ margin: 0, fontSize: 18, fontWeight: 900, color: 'var(--text)' }}>{meta ? 'Edit article' : 'New article'}</h2>
        {meta && <StatusChip status={meta.status} />}
        {dirty && <Chip tone="blue">Unsaved changes</Chip>}
      </div>

      {note && (
        <Banner tone={note.tone} title={note.title}>
          {note.text}
          {note.list && <ul style={{ margin: '6px 0 0', paddingLeft: 18 }}>{note.list.map((m, i) => <li key={i}>{m}</li>)}</ul>}
        </Banner>
      )}

      <div style={{ display: 'grid', gap: 16 }}>
        <div>
          <label htmlFor="lib-title" style={labelStyle}>Title</label>
          <input id="lib-title" style={control} value={draft.title} onChange={e => onTitle(e.target.value)} aria-describedby="lib-title-n" autoComplete="off" />
          <Count id="lib-title-n" value={fields.title} range={LIMITS.title} />
        </div>

        <div>
          <label htmlFor="lib-slug" style={labelStyle}>Web address</label>
          <div style={{ display: 'flex', alignItems: 'center', gap: 6, flexWrap: 'wrap' }}>
            <span style={{ fontSize: 13, fontWeight: 700, color: 'var(--textM)' }}>{SITE}/library/</span>
            <input id="lib-slug" style={{ ...control, flex: 1, minWidth: 180, width: 'auto', opacity: live ? 0.65 : 1 }} value={draft.slug} readOnly={live}
              onChange={e => { setSlugTouched(true); change({ slug: e.target.value.toLowerCase() }) }} aria-describedby="lib-slug-n" autoComplete="off" spellCheck={false} />
          </div>
          <p id="lib-slug-n" style={hintStyle}>
            {live ? 'A published article keeps its address, so links to it never break. To change it, take the article down first.'
              : 'Small letters, numbers and hyphens. It follows the title until you change it. Pick it carefully: it should not change once the article is published.'}
          </p>
        </div>

        <div>
          <label htmlFor="lib-desc" style={labelStyle}>Summary</label>
          <textarea id="lib-desc" style={{ ...control, minHeight: 84, resize: 'vertical', lineHeight: 1.5 }} value={draft.description} onChange={e => change({ description: e.target.value })} aria-describedby="lib-desc-n" />
          <Count id="lib-desc-n" value={fields.description} range={LIMITS.description} />
          <p style={hintStyle}>One or two sentences that say what the reader will learn. It is what people read in Google, so write it for them.</p>
        </div>

        <div>
          <label htmlFor="lib-topic" style={labelStyle}>Topic</label>
          <select id="lib-topic" style={control} value={draft.category} onChange={e => change({ category: e.target.value })}>
            <option value="">Choose a topic…</option>
            {CATEGORIES.map(c => <option key={c.id} value={c.id}>{c.label}</option>)}
          </select>
        </div>

        <div>
          <div style={{ display: 'flex', alignItems: 'center', gap: 8, flexWrap: 'wrap', marginBottom: 6 }}>
            <label htmlFor="lib-body" style={{ ...labelStyle, margin: 0, flex: 1 }}>Article</label>
            {['write', 'preview'].map(t => (
              <button key={t} type="button" aria-pressed={tab === t} onClick={() => setTab(t)}
                style={{ padding: '6px 12px', borderRadius: 99, fontSize: 12, fontWeight: 800, fontFamily: 'Nunito, sans-serif', cursor: 'pointer',
                  border: `2px solid ${tab === t ? 'var(--blue)' : 'var(--border)'}`, background: tab === t ? 'var(--blueBg)' : 'var(--bg2)', color: tab === t ? 'var(--blueT)' : 'var(--textM)' }}>
                {t === 'write' ? 'Write' : 'Preview'}
              </button>
            ))}
          </div>
          {tab === 'write'
            ? <textarea id="lib-body" style={{ ...control, minHeight: 360, resize: 'vertical', lineHeight: 1.6, fontFamily: 'ui-monospace, SFMono-Regular, Menlo, Consolas, monospace', fontSize: 14 }}
                value={draft.body} onChange={e => change({ body: e.target.value })} aria-describedby="lib-body-n" spellCheck />
            : <div className="lib" style={{ ...quietCard, padding: '8px 16px 16px', minHeight: 200 }} aria-live="polite">
                {fields.body ? <div className="lib-body" dangerouslySetInnerHTML={{ __html: preview }} /> : <p style={hintStyle}>Nothing to preview yet.</p>}
              </div>}
          <p id="lib-body-n" style={hintStyle}>{words} words · about {readingMinutes(words)} min read · publishing needs at least {LIMITS.publishWords} words</p>
          <details style={{ marginTop: 8 }}>
            <summary style={{ cursor: 'pointer', fontSize: 13, fontWeight: 800, color: 'var(--blueT)' }}>How to format the article</summary>
            <div style={{ ...quietCard, marginTop: 8, padding: '12px 14px', fontSize: 13, fontWeight: 600, lineHeight: 1.7, color: 'var(--text)' }}>
              <p style={{ margin: '0 0 8px' }}>Type normally. Leave a blank line between paragraphs. These marks do the rest:</p>
              <pre style={{ margin: 0, whiteSpace: 'pre-wrap', fontFamily: 'ui-monospace, SFMono-Regular, Menlo, Consolas, monospace', fontSize: 12.5, lineHeight: 1.7 }}>{`## A heading for each part of the article
### A smaller heading inside a part

**bold**   *italic*   [a link to another page here](/english-grammar-practice)
[a link to another website](https://example.org)

- a bullet point
- another one

1. a numbered step
2. the next step

> a quotation or a tip

| Word | Meaning |
|------|---------|
| walk | go on foot |`}</pre>
              <p style={{ margin: '8px 0 0' }}>Start headings with <b>##</b> (the title is already the main heading). No pictures and no HTML. Use at least one heading, and link to a few of your other pages: it helps readers and search engines.</p>
            </div>
          </details>
        </div>
      </div>

      <div style={{ ...quietCard, margin: '18px 0', padding: '12px 14px' }}>
        <div style={{ fontSize: 13, fontWeight: 900, color: 'var(--text)', marginBottom: 4 }}>{toPublish.length === 0 ? 'Ready to publish' : 'Before you can publish'}</div>
        {toPublish.length === 0
          ? <p style={{ ...hintStyle, margin: 0 }}>Everything the library needs is there.</p>
          : <ul style={{ ...hintStyle, margin: 0, paddingLeft: 18 }}>{toPublish.map((p, i) => <li key={i}>{p.message}</li>)}</ul>}
      </div>

      <div style={{ display: 'flex', gap: 10, flexWrap: 'wrap', alignItems: 'center' }}>
        <Btn onClick={() => save()} disabled={dis || (!dirty && !!meta)}>{busy === 'save' ? 'Saving…' : live ? 'Save changes' : 'Save draft'}</Btn>
        {!live && <Btn tone="green" onClick={publish} disabled={dis}>{busy === 'publish' ? 'Publishing…' : 'Publish'}</Btn>}
        {live && <Btn href={`/library/${draft.slug}`}>View on the site</Btn>}
        {live && (ask === 'unpublish'
          ? <><span style={{ fontSize: 13, fontWeight: 800, color: 'var(--text)' }}>Take it off the site?</span><Btn small tone="blue" onClick={unpublish} disabled={dis}>Yes, take it down</Btn><Btn small tone="quiet" onClick={() => setAsk('')}>Keep it</Btn></>
          : <Btn tone="quiet" onClick={() => setAsk('unpublish')} disabled={dis}>Unpublish</Btn>)}
        {meta && !live && (ask === 'delete'
          ? <><span style={{ fontSize: 13, fontWeight: 800, color: 'var(--text)' }}>Delete this draft for good?</span><Btn small tone="blue" onClick={remove} disabled={dis}>Yes, delete it</Btn><Btn small tone="quiet" onClick={() => setAsk('')}>Keep it</Btn></>
          : <Btn tone="quiet" onClick={() => setAsk('delete')} disabled={dis}>Delete draft</Btn>)}
      </div>
    </section>
  )
}
