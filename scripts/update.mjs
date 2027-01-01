// Fills the auto blocks in README.md from public APIs. Any failed request stops the run, so old text stays.
import { readFileSync, writeFileSync } from 'node:fs'

const USER = 'magnram'
const APPS = { penge: '6502108069', notchprompter: '6815206814' }
const MIN_RATINGS = 10
const MIN_STARS = 10

const headers = process.env.GITHUB_TOKEN ? { authorization: `Bearer ${process.env.GITHUB_TOKEN}` } : {}
async function json(url, options) {
  const res = await fetch(url, { ...options, signal: AbortSignal.timeout(20_000) })
  if (!res.ok) throw new Error(`${res.status} ${url}`)
  return res.json()
}

const [store, repos] = await Promise.all([
  json(`https://itunes.apple.com/lookup?id=${Object.values(APPS).join(',')}&country=no`),
  json(`https://api.github.com/users/${USER}/repos?per_page=100&sort=pushed`, { headers }),
])
let readme = readFileSync('README.md', 'utf8')

function fill(name, text) {
  const block = new RegExp(`(<!-- auto:${name} -->)[\\s\\S]*?(<!-- /auto:${name} -->)`)
  if (!block.test(readme)) throw new Error(`No block for ${name}`)
  readme = readme.replace(block, (_, start, end) => start + text + end)
}

for (const [name, id] of Object.entries(APPS)) {
  const app = store.results.find((a) => String(a.trackId) === id)
  if (!app) throw new Error(`${name} is not in the App Store answer`)
  const repo = repos.find((r) => r.name === name)
  const facts = [`<a href="https://apps.apple.com/app/id${id}">App Store</a>`]
  if (app.userRatingCount >= MIN_RATINGS) {
    facts.push(`${app.averageUserRating.toFixed(1)} of 5 from ${app.userRatingCount} ratings in Norway`)
  }
  facts.push(`version ${app.version}`)
  if (repo?.stargazers_count >= MIN_STARS) facts.push(`${repo.stargazers_count} stars on GitHub`)
  fill(name, facts.join(' · '))
}

// A new open source project shows up by itself when it has a description and a license.
const projects = repos
  .filter((r) => !r.fork && !r.archived && r.license && r.description && !(r.name in APPS) && r.name !== USER)
  .sort((a, b) => b.stargazers_count - a.stargazers_count || b.created_at.localeCompare(a.created_at))
  .slice(0, 6)
  .map((r) => `- [${r.name}](${r.html_url}): ${r.description}`)
fill('projects', `\n${projects.join('\n')}\n`)

writeFileSync('README.md', readme)
