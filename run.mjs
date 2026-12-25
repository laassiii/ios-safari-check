import { execSync } from 'node:child_process'; import { mkdirSync, writeFileSync, readFileSync, existsSync } from 'node:fs'
mkdirSync('out', { recursive: true }); const log = []; const say = (k, v) => { log.push([k, v]); writeFileSync('out/report.json', JSON.stringify(log, null, 1)) }; const sleep = (ms) => new Promise((r) => setTimeout(r, ms))
let sid; const wd = async (m, p, b) => { const r = await fetch('http://localhost:4444' + p, { method: m, headers: { 'content-type': 'application/json' }, body: b && JSON.stringify(b) }); const j = await r.json(); if (j.value?.error) throw new Error(p.split('/').pop() + ': ' + j.value.message); return j.value }
const S = () => '/session/' + sid; const js = (script, ...args) => wd('POST', S() + '/execute/sync', { script, args }); const go = async (u) => { await wd('POST', S() + '/url', { url: 'http://localhost:8080' + u }); await sleep(3500) }
const tap = async (css) => { const e = await wd('POST', S() + '/element', { using: 'css selector', value: css }); await wd('POST', `${S()}/element/${Object.values(e)[0]}/click`, {}); await sleep(1800) }
const shot = (n) => execSync(`xcrun simctl io booted screenshot out/${n}.png`, { stdio: 'ignore' })
const V = `const v=document.querySelector('video');return v&&{ready:v.readyState,err:v.error&&v.error.code,w:v.videoWidth,t:Math.round(v.currentTime*100)/100,paused:v.paused,full:v.webkitDisplayingFullscreen}`
const step = async (n, fn) => { try { say(n, await fn()) } catch (e) { say(n, 'ERROR ' + e.message.slice(0, 300)); } try { shot(n) } catch {} }
const s = await wd('POST', '/session', { capabilities: { alwaysMatch: { browserName: 'Safari', platformName: 'iOS', 'safari:useSimulator': true, 'safari:deviceUDID': process.env.UDID } } }); sid = s.sessionId; say('device', s.capabilities)
for (const k of ['none', 'hash', 'seek']) await step('plain-' + k, async () => { await go('/plain/' + k); return js(V) })
const video = '/video/?id=00000000-0000-4000-a000-0000000000c1'; const page = `return {over:document.documentElement.scrollWidth-innerWidth,scale:visualViewport.scale,errors:window.__e,text:document.body.innerText.length}`
for (const [n, u] of [['login', '/login/'], ['invite', '/accept-invite/#token_hash=abc&type=invite'], ['dashboard', '/dashboard/'], ['project', '/project/?id=00000000-0000-4000-a000-0000000000b1'], ['settings', '/settings/'], ['calendar', '/calendar/']]) await step(n, async () => { await go(u); return js(page) })
await step('video-open', async () => { await go(video); return [await js(V), await js(page)] })
await step('video-play', async () => { await tap('button[aria-label=Play]'); return js(V) })
await step('video-pause', async () => { await tap('button[aria-label=Pause]'); return js(V) })
await step('comment-time', async () => { await tap('button[aria-label^="Comment at"]'); return js(V) })
await step('typing', async () => { await tap('textarea'); return js(`return {scale:visualViewport.scale,seen:visualViewport.height,window:innerHeight,box:document.querySelector('textarea').getBoundingClientRect().top}`) })
await step('fullscreen', async () => { await go(video); await tap('button[aria-label=Play]'); await tap('button[aria-label="Full screen"]'); return js(V) })
await step('eye', async () => { await go('/login/'); await tap('button[aria-label="Show password"]'); return js(`return document.querySelector('input[autocomplete=current-password]').type`) })
if (existsSync('net.json')) say('network', JSON.parse(readFileSync('net.json')).slice(0, 40)); await wd('DELETE', S()).catch(() => 0); console.log('finished', log.length, 'steps,', log.filter(([, v]) => String(v).startsWith('ERROR')).length, 'errors')
