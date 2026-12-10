#!/usr/bin/env node
/*
 * Open the Team Builder for a project.
 *
 *   node open.js [--project DIR] [--print]
 *       Start (or reuse) a local server for the project and open the page. The page saves
 *       each step straight into the project. DIR defaults to the current directory.
 *   node open.js --static [team.json] [--print]
 *       Build a single-file page that cannot save; export team.json from it instead.
 *
 * --print  print the URL or path without opening a browser.
 */
'use strict'
const fs = require('fs')
const os = require('os')
const path = require('path')
const { spawn } = require('child_process')
const crypto = require('crypto')
const http = require('http')
const net = require('net')

const ROOT = path.join(__dirname, '..')
const APP = path.join(ROOT, 'app')

function inlineScript(code, name) {
  if (/<\/script/i.test(code)) throw new Error(`${name} contains "</script" and cannot be inlined`)
  return `<script>\n${code}\n</script>`
}

function build(team) {
  let html = fs.readFileSync(path.join(APP, 'index.html'), 'utf8')
  const css = fs.readFileSync(path.join(APP, 'styles.css'), 'utf8')
  html = html.replace('<link rel="stylesheet" href="styles.css">', `<style>\n${css}\n</style>`)
  const srcs = { '../lib/generate.js': path.join(ROOT, 'lib', 'generate.js'), 'presets.js': path.join(APP, 'presets.js'), 'app.js': path.join(APP, 'app.js') }
  for (const [src, file] of Object.entries(srcs)) {
    const tag = `<script src="${src}"></script>`
    if (!html.includes(tag)) throw new Error(`index.html is missing ${tag}`)
    let inject = inlineScript(fs.readFileSync(file, 'utf8'), src)
    if (src === 'app.js' && team) {
      const json = JSON.stringify(team).replace(/</g, '\\u003c').split(String.fromCharCode(0x2028)).join('\\u2028').split(String.fromCharCode(0x2029)).join('\\u2029')
      inject = `<script>window.TEAM_BUILDER_INITIAL = ${json}</script>\n` + inject
    }
    html = html.replace(tag, () => inject)
  }
  return html
}

function openInBrowser(target) {
  const [cmd, args] =
    process.platform === 'darwin' ? ['open', [target]]
      : process.platform === 'win32' ? ['cmd', ['/c', 'start', '', target]]
        : ['xdg-open', [target]]
  try {
    const child = spawn(cmd, args, { detached: true, stdio: 'ignore' })
    child.on('error', () => console.log(`Could not open a browser. Open this yourself:\n  ${target}`))
    child.unref()
  } catch (e) {
    console.log(`Could not open a browser. Open this yourself:\n  ${target}`)
  }
}

function ping(port, token) {
  return new Promise(resolve => {
    const req = http.get({ host: '127.0.0.1', port, path: '/api/ping', headers: { 'x-tb-token': token }, timeout: 800 }, res => {
      let body = ''
      res.on('data', c => { body += c })
      res.on('end', () => { try { resolve(res.statusCode === 200 ? JSON.parse(body) : null) } catch (e) { resolve(null) } })
    })
    req.on('error', () => resolve(null))
    req.on('timeout', () => { req.destroy(); resolve(null) })
  })
}

function portFree(port) {
  return new Promise(resolve => {
    const srv = net.createServer()
    srv.once('error', () => resolve(false))
    srv.once('listening', () => srv.close(() => resolve(true)))
    srv.listen(port, '127.0.0.1')
  })
}

async function startServer(project) {
  const id = crypto.createHash('sha1').update(project).digest('hex').slice(0, 12)
  const lock = path.join(os.tmpdir(), `team-builder-${id}.json`)
  // Reuse a server already running for this project.
  try {
    const l = JSON.parse(fs.readFileSync(lock, 'utf8'))
    const alive = await ping(l.port, l.token)
    if (alive && alive.project === project) return { ...l, reused: true }
  } catch (e) {}
  let port = 4767
  while (!(await portFree(port))) { port++; if (port > 4867) throw new Error('no free port between 4767 and 4867') }
  const token = crypto.randomBytes(18).toString('base64url')
  const child = spawn(process.execPath, [path.join(__dirname, 'server.js'), '--project', project, '--port', String(port), '--token', token, '--lock', lock], { detached: true, stdio: 'ignore' })
  child.unref()
  for (let i = 0; i < 50; i++) {
    if (await ping(port, token)) {
      fs.writeFileSync(lock, JSON.stringify({ port, token, pid: child.pid, project }))
      return { port, token, reused: false }
    }
    await new Promise(r => setTimeout(r, 100))
  }
  throw new Error('the Team Builder server did not start')
}

async function main() {
  const args = process.argv.slice(2)
  const print = args.includes('--print')
  if (args.includes('--static')) {
    const teamPath = args.find(a => !a.startsWith('--'))
    let team = null
    if (teamPath) {
      const abs = path.resolve(teamPath)
      if (!fs.existsSync(abs)) { console.error(`team file not found: ${abs}`); process.exit(2) }
      try { team = JSON.parse(fs.readFileSync(abs, 'utf8')) } catch (e) { console.error(`not valid JSON: ${e.message}`); process.exit(2) }
      if (!team || !Array.isArray(team.roles)) { console.error('not a team-builder file (no "roles" array)'); process.exit(2) }
    }
    const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'team-builder-'))
    const out = path.join(dir, 'team-builder.html')
    fs.writeFileSync(out, build(team))
    if (print) { console.log(out); return }
    openInBrowser(out)
    console.log(`Opened the Team Builder (static, cannot save to a project):\n  ${out}`)
    return
  }
  const i = args.indexOf('--project')
  const project = path.resolve(i !== -1 ? args[i + 1] : process.cwd())
  if (!fs.existsSync(project) || !fs.statSync(project).isDirectory()) { console.error(`project folder not found: ${project}`); process.exit(2) }
  const s = await startServer(project)
  const url = `http://127.0.0.1:${s.port}/?t=${s.token}`
  if (print) { console.log(url); return }
  openInBrowser(url)
  console.log(`${s.reused ? 'Reopened' : 'Opened'} the Team Builder for ${project}\n  ${url}\nThe page saves each step into this project. The local server stops 30 minutes after the page is closed.`)
}

if (require.main === module) main().catch(e => { console.error(e.message); process.exit(1) })
module.exports = { build }
