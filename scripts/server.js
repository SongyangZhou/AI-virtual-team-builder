#!/usr/bin/env node
/*
 * Local server for the Team Builder page. Started by open.js; not meant to be run by hand.
 *
 *   node server.js --project DIR --port N --token T [--idle-minutes 30] [--lock FILE]
 *
 * Listens on 127.0.0.1 only. Every /api call needs the token. The page sends the team;
 * the server generates the file contents itself and writes only generated paths inside
 * the project (CLAUDE.md and .claude/...). It exits after the page stops pinging.
 */
'use strict'
const http = require('http')
const fs = require('fs')
const path = require('path')
const G = require('../lib/generate.js')
const { plan, write } = require('./apply.js')

const ROOT = path.join(__dirname, '..')
const STATIC = {
  '/': 'app/index.html',
  '/index.html': 'app/index.html',
  '/styles.css': 'app/styles.css',
  '/app.js': 'app/app.js',
  '/presets.js': 'app/presets.js',
  '/lib/generate.js': 'lib/generate.js',
}
const TYPES = { '.html': 'text/html; charset=utf-8', '.css': 'text/css; charset=utf-8', '.js': 'text/javascript; charset=utf-8' }
const MAX_BODY = 4 * 1024 * 1024

function parseArgs(argv) {
  const o = { idleMinutes: 30 }
  for (let i = 0; i < argv.length; i++) {
    const k = argv[i]
    const v = argv[i + 1]
    if (k === '--project') { o.project = path.resolve(v); i++ }
    else if (k === '--port') { o.port = Number(v); i++ }
    else if (k === '--token') { o.token = v; i++ }
    else if (k === '--idle-minutes') { o.idleMinutes = Number(v); i++ }
    else if (k === '--lock') { o.lock = v; i++ }
  }
  if (!o.project || !o.port || !o.token) throw new Error('usage: server.js --project DIR --port N --token T')
  return o
}

function json(res, status, body) {
  res.writeHead(status, { 'content-type': 'application/json; charset=utf-8', 'cache-control': 'no-store' })
  res.end(JSON.stringify(body))
}

function readBody(req) {
  return new Promise((resolve, reject) => {
    let size = 0
    const chunks = []
    req.on('data', c => {
      size += c.length
      if (size > MAX_BODY) { reject(new Error('request too large')); req.destroy(); return }
      chunks.push(c)
    })
    req.on('end', () => {
      try { resolve(JSON.parse(Buffer.concat(chunks).toString('utf8') || '{}')) } catch (e) { reject(new Error('invalid JSON')) }
    })
    req.on('error', reject)
  })
}

function stepKinds(step) {
  const s = G.STEPS.find(x => x.id === step)
  if (!s) throw new Error(`unknown step: ${step}`)
  return s.kinds
}

function stepIssues(team, step) {
  if (step === 'draft') return { errors: [], warnings: [] }
  const v = G.validate(team)
  return step === 'run' ? { errors: v.errors, warnings: v.warnings } : v.forStep(step)
}

const publicAction = ({ path: p, action, note }) => ({ path: p, action, note })

function createServer(opts) {
  const project = opts.project
  const hosts = new Set([`127.0.0.1:${opts.port}`, `localhost:${opts.port}`])
  let lastSeen = Date.now()

  function state() {
    const file = path.join(project, '.claude', 'team.json')
    let teamText = null
    let team = null
    let teamError = ''
    if (fs.existsSync(file)) {
      teamText = fs.readFileSync(file, 'utf8')
      try {
        team = JSON.parse(teamText)
        if (!team || !Array.isArray(team.roles)) { team = null; teamError = '.claude/team.json is not a team-builder file' }
      } catch (e) { teamError = `.claude/team.json is not valid JSON: ${e.message}` }
    }
    return { project, projectName: path.basename(project), team, teamText, teamError, hasClaudeMd: fs.existsSync(path.join(project, 'CLAUDE.md')) }
  }

  const server = http.createServer(async (req, res) => {
    try {
      if (!hosts.has(req.headers.host || '')) return json(res, 403, { error: 'forbidden host' })
      const url = new URL(req.url, `http://${req.headers.host}`)

      if (req.method === 'GET' && STATIC[url.pathname]) {
        const file = path.join(ROOT, STATIC[url.pathname])
        res.writeHead(200, { 'content-type': TYPES[path.extname(file)] || 'application/octet-stream', 'cache-control': 'no-store' })
        return res.end(fs.readFileSync(file))
      }
      if (!url.pathname.startsWith('/api/')) return json(res, 404, { error: 'not found' })
      if (req.headers['x-tb-token'] !== opts.token) return json(res, 401, { error: 'bad token' })
      lastSeen = Date.now()

      if (req.method === 'GET' && url.pathname === '/api/ping') return json(res, 200, { ok: true, project })
      if (req.method === 'GET' && url.pathname === '/api/state') return json(res, 200, state())

      if (req.method === 'POST' && (url.pathname === '/api/plan' || url.pathname === '/api/save')) {
        const body = await readBody(req)
        const team = body.team
        if (!team || !Array.isArray(team.roles)) return json(res, 400, { error: 'body.team is not a team' })
        const kinds = stepKinds(body.step)
        const issues = stepIssues(team, body.step)
        if (issues.errors.length) return json(res, 422, { error: 'validation failed', ...issues })
        const save = url.pathname === '/api/save'
        const p = plan(team, project, {
          kinds,
          force: save ? (Array.isArray(body.force) ? body.force : []) : [],
          prune: save ? (Array.isArray(body.prune) ? body.prune : []) : [],
        })
        if (save) write(p.actions, project)
        return json(res, 200, { ok: true, saved: save, warnings: issues.warnings, actions: p.actions.map(publicAction), ...(save ? state() : {}) })
      }
      return json(res, 404, { error: 'not found' })
    } catch (e) {
      return json(res, 500, { error: e.message })
    }
  })

  const timer = setInterval(() => {
    if (Date.now() - lastSeen > opts.idleMinutes * 60 * 1000) {
      clearInterval(timer)
      server.close()
      if (opts.lock) try { fs.unlinkSync(opts.lock) } catch (e) {}
      process.exit(0)
    }
  }, 30 * 1000)
  timer.unref()
  return server
}

if (require.main === module) {
  const opts = parseArgs(process.argv.slice(2))
  const server = createServer(opts)
  server.listen(opts.port, '127.0.0.1')
  const cleanup = () => { if (opts.lock) try { fs.unlinkSync(opts.lock) } catch (e) {} process.exit(0) }
  process.on('SIGTERM', cleanup)
  process.on('SIGINT', cleanup)
}

module.exports = { createServer }
