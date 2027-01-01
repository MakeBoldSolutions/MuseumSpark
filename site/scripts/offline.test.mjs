import { createHash } from 'node:crypto'
import { runInNewContext } from 'node:vm'
import { afterEach, beforeEach, expect, test, vi } from 'vitest'
import { savedPage, serviceWorker } from './offline.mjs'

const SITE = 'https://site.example'
const sum = (text) => createHash('sha256').update(text).digest('hex').slice(0, 16)
/** A version of the site: what the server has, and its service worker. */
function release(name) {
  const list = `list of ${name}`
  const script = `/assets/index-${name}.js`
  const html = `<html lang="en"><link rel="stylesheet" href="https://fonts.googleapis.com/x"><script src="${script}"></script>${name} $& page</html>`
  const address = `/data/list.json?v=${sum(list)}`
  return { html, script, address, files: { '/': html, [script]: `script of ${name}`, '/data/list.json': list }, worker: serviceWorker(html, { [script]: sum(`script of ${name}`), [address]: sum(list) }, '2027-01-01') }
}
const [one, two] = [release('one'), release('two')]

let server
let kept
let asked
/** One service worker, with the caches that all of them share. */
function start({ worker }, registration = { installing: null }) {
  const on = {}
  const cache = {
    match: async (address) => kept.get(address)?.clone(),
    put: async (address, response) => { kept.set(address, response) },
    keys: async () => [...kept.keys()].map((address) => ({ url: SITE + address })),
    delete: async ({ url }) => kept.delete(url.replace(SITE, '')),
  }
  runInNewContext(worker, {
    self: { addEventListener: (name, listen) => { on[name] = listen }, skipWaiting: async () => undefined, clients: { claim: async () => undefined }, registration, location: new URL(SITE) },
    caches: { open: async () => cache }, crypto, Response, URL, Uint8Array, Promise, setTimeout,
    fetch: async (address) => { asked.push(address); return server(address.replace(/\?v=.*/, '')) },
  })
  const run = async (name, event = {}) => {
    const waits = []
    let answer
    on[name]({ ...event, waitUntil: (wait) => waits.push(wait), respondWith: (value) => { answer = value } })
    if (name !== 'fetch') await Promise.all(waits)
    return answer === undefined ? undefined : (await answer).text()
  }
  const get = (address, mode = 'cors', method = 'GET') => run('fetch', { request: { url: address.startsWith('http') ? address : SITE + address, mode, method } })
  return { save: async () => { await run('install'); await run('activate') }, run, get, open: (address) => get(address, 'navigate') }
}
const serve = ({ files }) => { server = async (address) => (address in files ? new Response(files[address]) : new Response('', { status: 404 })) }
const nothing = () => { server = async () => { throw new TypeError('no signal') } }

beforeEach(() => {
  kept = new Map()
  asked = []
  serve(one)
})
afterEach(() => vi.useRealTimers())

test('without a signal every page of the site opens, with its script and lists', async () => {
  const worker = start(one)
  await worker.save()
  nothing()
  for (const address of ['/', '/trips', '/trips/x?step=today', '/?/trips/x']) expect(await worker.open(address)).toBe(savedPage(one.html, '2027-01-01'))
  expect(await worker.get(one.script)).toBe('script of one')
  expect(await worker.get(one.address)).toBe('list of one')
})

test('the saved page is marked and does not wait for fonts', () => {
  expect(savedPage(one.html, 'now')).toBe(`<html data-saved="now" lang="en"><script src="${one.script}"></script>one $& page</html>`)
})

test('files, other sites and changes are left to the browser', async () => {
  const worker = start(one)
  for (const address of ['/art-institute.html', '/data/index/all-museums.json', '/sw.js', 'https://api.example/trips']) expect(await worker.open(address)).toBeUndefined()
  expect(await worker.get('/data/museums/a.json')).toBeUndefined()
  expect(await worker.get(one.script, 'cors', 'POST')).toBeUndefined()
})

test('with a signal the newest page opens, also before it is saved', async () => {
  const worker = start(one)
  await worker.save()
  serve(two)
  expect(await worker.open('/trips')).toBe(two.html)
  expect(await worker.get(two.script)).toBe('script of two')
  expect(await worker.get(two.address)).toBe('list of two')
  await start(two).save()
  expect([...kept.keys()].sort()).toEqual([two.script, two.address].sort())
})

test('a slow or broken answer opens the saved page', async () => {
  const worker = start(one)
  await worker.save()
  server = async () => new Response('busy', { status: 503 })
  expect(await worker.open('/trips')).toContain('data-saved')
  // The page comes, but its script does not
  server = async (address) => (address === '/' ? new Response(two.html) : new Response('', { status: 404 }))
  expect(await worker.open('/trips')).toContain('one $& page')
  vi.useFakeTimers()
  server = (address) => (address === '/' ? Promise.resolve(new Response(two.html)) : new Promise(() => undefined))
  const page = worker.open('/trips')
  await vi.advanceTimersByTimeAsync(4000)
  expect(await page).toContain('one $& page')
})

test('a page never gets the list of another version', async () => {
  const worker = start(one)
  serve(two)
  await expect(worker.get(one.address)).rejects.toThrow('another version')
})

test('a version that is not complete is not used, and changes nothing', async () => {
  await start(one).save()
  // The release arrives while it is being saved
  server = async (address) => new Response({ ...two.files, '/data/list.json': 'list of three' }[address])
  await expect(start(two).run('install')).rejects.toThrow('another version')
  nothing()
  expect(await start(one).open('/trips')).toContain('one $& page')
  expect(await start(one).get(one.address)).toBe('list of one')
})

test('files that did not change are not fetched again', async () => {
  await start(one).save()
  asked = []
  await start(one).save()
  expect(asked).toEqual([])
})

test('a version that is being saved keeps its files', async () => {
  await start(one).save()
  serve(two)
  await start(two).run('install')
  await start(one, { installing: {} }).run('activate')
  expect(kept.has(two.address)).toBe(true)
})
