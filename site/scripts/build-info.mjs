import { execFileSync } from 'node:child_process'
import { readFileSync } from 'node:fs'

const root = new URL('../../', import.meta.url)
const json = (name) => JSON.parse(readFileSync(new URL(name, root), 'utf8'))

function git(...args) {
  try {
    return execFileSync('git', args, { cwd: root, encoding: 'utf8', stdio: ['ignore', 'pipe', 'ignore'] }).trim()
  } catch {
    return ''
  }
}

/** What the footer shows: the version, and when the site was built and its museum data last changed. */
export function buildInfo() {
  // In a checkout without history, git would name the latest commit of any kind as the last data change.
  const history = git('rev-parse', '--is-shallow-repository') === 'false'
  const changed = history && git('log', '-1', '--format=%cI', '--', 'data/states', 'data/art/holdings.json')
  return {
    version: json('site/package.json').version,
    commit: git('rev-parse', '--short=7', 'HEAD'),
    builtAt: new Date().toISOString(),
    dataAt: changed || json('data/index/all-museums.json').generated_at,
  }
}
