// Serves a site under test on this machine with made-up data, so Safari can use it without any real account.
import { createServer } from 'node:http'; import { appendFileSync, readFileSync, writeFileSync } from 'node:fs'
const SITE = process.env.SITE, KEY = new URL(SITE).hostname.split('.')[1] + '-session', DB = process.env.DB, clip = readFileSync('clip.mp4'), report = []; const id = (n) => `00000000-0000-4000-a000-0000000000${n}`
const org = { id: id('a1'), name: 'Example client' }, now = '2026-12-25T10:00:00Z'
const ver = { id: id('d1'), video_id: id('c1'), version_number: 1, file_name: 'example.mp4', size_bytes: clip.length, duration_seconds: 12, width: 540, height: 960, uploaded_by_name: 'Tester', media_state: 'available', created_at: now }
const project = { id: id('b1'), organization_id: org.id, name: 'January', description: '', period: '2027-01-01', publication_date: null, retention_days: null, status: 'active', organization: org }
const video = { id: id('c1'), organization_id: org.id, project_id: project.id, number: 1, position: 1, title: 'Example video', description: 'Some words', platform: 'instagram', category: '', status: 'in_review', current_version_id: ver.id, planned_publish_date: null, published_at: null, cleanup_hold: false, created_at: now, updated_at: now, current: ver, project }
const comments = [1, 2, 3].map((n) => ({ id: id('e' + n), video_id: video.id, version_id: ver.id, parent_id: null, timestamp_seconds: n * 2, body: 'Example comment ' + n, author_id: id('f1'), author_name: 'Tester', author_role: 'client', resolved_at: null, resolved_by_name: null, created_at: now, attachments: [] }))
const tables = { videos: [video], video_versions: [ver], projects: [project], comments, organizations: [org] }
const session = JSON.stringify({ access_token: 'x.eyJleHAiOjQxMDI0NDQ4MDB9.x', refresh_token: 'x', expires_at: 4102444800, expires_in: 999999, token_type: 'bearer', user: { id: id('f1'), email: 'a@example.com', aud: 'authenticated', role: 'authenticated', app_metadata: {}, user_metadata: {}, created_at: now } })
const PROBE = "setTimeout(async()=>{const v=document.querySelector('video');if(v&&/selfplay/.test(location.search)){v.muted=true;try{await v.play()}catch(e){window.__p=String(e)}await new Promise(r=>setTimeout(r,2000))}fetch('/self',{method:'POST',body:JSON.stringify({at:location.pathname+location.search,ua:navigator.userAgent.slice(0,90),play:window.__p,errors:window.__e,over:document.documentElement.scrollWidth-innerWidth,scale:visualViewport.scale,text:document.body.innerText.length,video:v&&{ready:v.readyState,err:v.error&&v.error.code,w:v.videoWidth,t:v.currentTime,poster:!!v.poster}})})},5000)"
const plain = (v) => `<!doctype html><script>window.__e=[];${PROBE}</script><meta name=viewport content="width=device-width"><body style="margin:0;background:#333"><video id=v src="/clip.mp4?sig=1${v === 'hash' ? '#t=0.001' : ''}" playsinline preload=metadata ${v === 'seek' ? 'onloadedmetadata="this.currentTime=0.001"' : ''} style="width:100%;height:60vh"></video><select style="background:#111;color:#eee"><option>1x</select>`
const page = (html) => html.replace(/<meta http-equiv="Content-Security-Policy"[^>]*>/, '').replace('<head>', `<head><script>${/* signed-out pages stay signed out */''}if(!/login|accept/.test(location.pathname))localStorage.setItem('${KEY}',${JSON.stringify(session)});else localStorage.clear();window.__e=[];addEventListener('error',e=>__e.push(String(e.message)));addEventListener('unhandledrejection',e=>__e.push('promise '+e.reason));${PROBE}</script>`)
process.on('uncaughtException', (e) => console.log('ERR', e.stack)); process.on('unhandledRejection', (e) => console.log('REJ', e?.stack ?? e))
createServer(async (q, r) => { console.log(q.method, q.url.slice(0, 80))
  const u = new URL(q.url, 'http://x'); const json = (o) => { r.setHeader('content-type', 'application/json'); r.end(JSON.stringify(o)) }
  const body = await new Promise((d) => { let s = ''; q.on('data', (c) => (s += c)); q.on('end', () => d(s)) })
  if (u.pathname === '/clip.mp4') {
    const m = /bytes=(\d+)-(\d*)/.exec(q.headers.range ?? ''), a = m ? +m[1] : 0, b = m?.[2] ? Math.min(+m[2], clip.length - 1) : clip.length - 1; report.push(`clip ${u.search} ${q.headers.range ?? 'whole'}`); writeFileSync('net.json', JSON.stringify(report))
    if (u.search !== '?sig=1') { r.statusCode = 403; return r.end() }
    r.writeHead(m ? 206 : 200, { 'content-type': 'video/mp4', 'accept-ranges': 'bytes', 'content-length': b - a + 1, 'content-disposition': 'attachment; filename="example.mp4"', ...(m && { 'content-range': `bytes ${a}-${b}/${clip.length}` }) }); return r.end(clip.subarray(a, b + 1))
  }
  if (u.pathname === '/self') { appendFileSync('self.json', body + '\n'); return json({}) }
  if (u.pathname.startsWith('/plain/')) { r.setHeader('content-type', 'text/html'); return r.end(plain(u.pathname.slice(7))) }
  if (u.pathname.startsWith('/db/')) { const t = u.pathname.split('/').pop(); if (u.pathname.includes('/rpc/')) return json(t === 'me' ? { id: id('f1'), email: 'a@example.com', full_name: 'Tester', role: 'client', disabled: false, organization: org } : t === 'open_comment_counts' ? { [id('c1')]: 3 } : t === 'video_counts' ? [{ project_id: project.id, organization_id: org.id, total: 1, awaiting: 1, changes: 0, approved: 0, published: 0 }] : null); return json(tables[t] ?? []) }
  if (u.pathname === '/api/media/playback') return json({ url: `http://localhost:18732/clip.mp4?sig=1` })
  if (u.pathname === '/api/media/images') return json({ urls: process.env.POSTER === '0' ? {} : { [ver.id]: 'http://localhost:18732/poster.svg' } })
  if (u.pathname === '/poster.svg') { r.setHeader('content-type', 'image/svg+xml'); return r.end('<svg xmlns="http://www.w3.org/2000/svg" width="540" height="960"><rect width="540" height="960" fill="teal"/><text x="120" y="480" font-size="80" fill="white">poster</text></svg>') }
  if (u.pathname.startsWith('/api/')) return json({ deleted: 0, failed: 0 })
  const res = await fetch(SITE + q.url).catch(() => null); if (!res) { r.statusCode = 502; return r.end() }
  const type = res.headers.get('content-type') ?? ''; r.statusCode = res.status; r.setHeader('content-type', type)
  if (/html|javascript/.test(type)) { let t = (await res.text()).replaceAll(DB, 'http://localhost:18732/db'); if (process.env.FIX === '1') t = t.replaceAll('#t=0.001', ''); return r.end(type.includes('html') ? page(t) : t) }
  r.end(Buffer.from(await res.arrayBuffer()))
}).listen(18732, () => console.log('ready'))
