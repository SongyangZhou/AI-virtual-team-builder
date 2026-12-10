/* Team Builder UI. Plain JS, no build step, works from file://. */
;(function () {
  'use strict'
  const G = window.TeamGen
  const P = window.TeamPresets
  const STORE_KEY = 'team-builder:v1'

  const TOOL_INFO = {
    Read: 'Read files', Write: 'Create or overwrite files', Edit: 'Edit files', Glob: 'Find files by name', Grep: 'Search file contents',
    Bash: 'Run commands', WebSearch: 'Search the web', WebFetch: 'Read web pages', NotebookEdit: 'Edit Jupyter notebooks', Agent: 'Spawn reports (automatic)',
  }
  // Claude Code's agent color names, shown with matching swatches.
  const COLOR_CSS = { red: '#d64545', blue: '#3b6fd8', green: '#2f9a5a', yellow: '#d9a400', purple: '#8a4fd1', orange: '#e0782a', pink: '#d6589a', cyan: '#1f9fb3' }
  const COLOR_ZH = { '': 'Default', red: 'Red', blue: 'Blue', green: 'Green', yellow: 'Yellow', purple: 'Purple', orange: 'Orange', pink: 'Pink', cyan: 'Cyan' }
  function colorPicker(r) {
    const box = h('div', { class: 'swatches', role: 'radiogroup', 'aria-label': 'Color' })
    const draw = () => box.replaceChildren(...G.COLORS.map(c => h('button', {
      type: 'button', class: 'swatch' + ((r.color || '') === c ? ' on' : '') + (c ? '' : ' none'),
      style: c ? `background:${COLOR_CSS[c]}` : null, title: COLOR_ZH[c], 'aria-label': COLOR_ZH[c], role: 'radio', 'aria-checked': String((r.color || '') === c),
      onclick: () => { r.color = c; draw(); soft() },
    })))
    draw()
    return box
  }
  const MODEL_INFO = { inherit: 'inherit (session model)', sonnet: 'sonnet (balanced)', opus: 'opus (most capable)', haiku: 'haiku (fast, low cost)', fable: 'fable' }
  const PERM_INFO = {
    '': 'Not set', default: 'default (ask each time)', acceptEdits: 'acceptEdits (auto-accept edits)', plan: 'plan (read-only planning)',
    auto: 'auto (classifier reviews)', dontAsk: 'dontAsk (deny without asking)', bypassPermissions: 'bypassPermissions (allow everything)',
  }
  const ALLOW_SUGGEST = ['Edit', 'Write', 'Bash(npm test:*)', 'Bash(npm run lint:*)', 'Bash(npm run build:*)', 'Bash(python3:*)', 'Bash(pytest:*)', 'Bash(git status:*)', 'Bash(git diff:*)', 'Bash(git log:*)', 'WebSearch']

  // ---------- state ----------
  // Served by scripts/server.js (http): the page reads and saves the project's .claude/team.json.
  // Opened as a file (file://): no saving; a page built with open.js --static may carry a team.
  const API = /^https?:$/.test(location.protocol) ? { token: new URLSearchParams(location.search).get('t') || '' } : null
  let project = null
  let connected = !!API
  let draftKey = STORE_KEY
  let baseHash = null // hash of the project's team.json as last read or written
  let openedWith = ''
  let team = null
  const ui = { tab: 'org', selected: 'lead', wf: 0, skill: 0, file: 'CLAUDE.md', dragId: null, stepSel: null }
  const lastResult = {}
  let busy = false

  function loadDraft() {
    try {
      const raw = localStorage.getItem(draftKey)
      if (!raw) return null
      const d = JSON.parse(raw)
      return d && d.team ? d : { base: null, team: d }
    } catch (e) { return null }
  }
  let saveTimer = null
  function save() {
    clearTimeout(saveTimer)
    saveTimer = setTimeout(() => { try { localStorage.setItem(draftKey, JSON.stringify({ base: baseHash, team })) } catch (e) {} }, 250)
  }

  async function api(url, body) {
    const r = await fetch(url, {
      method: body ? 'POST' : 'GET',
      headers: { 'x-tb-token': API.token, 'content-type': 'application/json' },
      body: body ? JSON.stringify(body) : undefined,
    })
    const data = await r.json().catch(() => ({ error: `HTTP ${r.status}` }))
    if (!r.ok) { const e = new Error(data.error || `HTTP ${r.status}`); e.data = data; throw e }
    return data
  }

  async function loadTeam() {
    if (API) {
      const st = await api('/api/state')
      project = { path: st.project, name: st.projectName }
      draftKey = `${STORE_KEY}:${st.project}`
      baseHash = st.teamText ? G.hash(st.teamText) : null
      if (st.teamError) toast(st.teamError)
      const d = loadDraft()
      if (d && d.base === baseHash) {
        if (st.team && JSON.stringify(G.normalize(d.team)) !== JSON.stringify(G.normalize(st.team))) openedWith = 'Restored your unsaved changes'
        return G.normalize(d.team)
      }
      if (st.team) { openedWith = `Loaded the project's .claude/team.json`; return G.normalize(st.team) }
      return P.get('software')
    }
    const initial = window.TEAM_BUILDER_INITIAL
    if (initial) {
      const src = JSON.stringify(initial)
      let seen = null
      try { seen = localStorage.getItem(STORE_KEY + ':initial') } catch (e) {}
      if (seen === src) { const d = loadDraft(); if (d) return G.normalize(d.team) }
      try { localStorage.setItem(STORE_KEY + ':initial', src) } catch (e) {}
      openedWith = `Loaded ${(initial.project && initial.project.name) || 'team.json'}`
      return G.normalize(initial)
    }
    const d = loadDraft()
    return d ? G.normalize(d.team) : P.get('software')
  }

  // ---------- dom helpers ----------
  function h(tag, props, ...kids) {
    const el = document.createElement(tag)
    let value
    for (const [k, v] of Object.entries(props || {})) {
      if (v == null || v === false) continue
      if (k === 'class') el.className = v
      else if (k === 'value') value = v
      else if (k === 'checked') el.checked = true
      else if (k.startsWith('on')) el.addEventListener(k.slice(2), v)
      else el.setAttribute(k, v === true ? '' : v)
    }
    for (const c of kids.flat(Infinity)) if (c != null && c !== false) el.append(c instanceof Node ? c : String(c))
    if (value !== undefined) el.value = value
    return el
  }
  const $ = s => document.querySelector(s)
  const asLines = v => String(v || '').split('\n').map(s => s.trim()).filter(Boolean)
  const toText = arr => (Array.isArray(arr) ? arr : asLines(arr)).join('\n')

  function toast(msg) {
    const t = $('#toast')
    t.textContent = msg
    t.classList.add('show')
    clearTimeout(t._h)
    t._h = setTimeout(() => t.classList.remove('show'), 2200)
  }

  function field(label, control, hint) {
    return h('div', { class: 'field' }, h('label', {}, label), control, hint ? h('div', { class: 'hint' }, hint) : null)
  }
  function text(get, set, props = {}) {
    return h('input', { type: 'text', value: get() || '', ...props, oninput: e => { set(e.target.value); soft() } })
  }
  function area(get, set, props = {}) {
    return h('textarea', { value: get() || '', rows: props.rows || 3, ...props, oninput: e => { set(e.target.value); soft() } })
  }
  function linesArea(get, set, props = {}) {
    return area(() => toText(get()), v => set(asLines(v)), { placeholder: 'One per line', ...props })
  }
  function select(options, get, set, props = {}) {
    return h('select', { ...props, value: get() ?? '', onchange: e => { set(e.target.value); (props.hard ? hard : soft)() } },
      options.map(([v, l]) => h('option', { value: v }, l)))
  }

  // ---------- change handling ----------
  // Re-rendering between pointerdown and pointerup swallows the click (the element under
  // the pointer is replaced). So while a pointer is down, renders wait until it is released.
  const softHooks = []
  let pointerDown = false
  let pending = 0 // 1 = soft hooks, 2 = full render
  const flush = () => {
    const p = pending
    pending = 0
    if (p === 2) render()
    else if (p === 1) for (const f of softHooks) f()
  }
  const release = () => { if (!pointerDown) return; pointerDown = false; if (pending) setTimeout(flush, 0) }
  document.addEventListener('pointerdown', () => { pointerDown = true }, true)
  document.addEventListener('pointerup', release, true)
  document.addEventListener('dragend', release, true)
  document.addEventListener('drop', release, true)
  function soft() {
    save()
    updateIssues()
    if (pointerDown) pending = Math.max(pending, 1)
    else for (const f of softHooks) f()
  }
  function hard() {
    save()
    if (pointerDown) pending = 2
    else render()
  }

  function updateIssues() {
    const { errors, warnings } = G.validate(team)
    const el = $('#issues')
    el.className = 'issues ' + (errors.length ? 'err' : warnings.length ? 'warn' : 'ok')
    el.textContent = errors.length ? `${errors.length} error${errors.length > 1 ? 's' : ''}` : warnings.length ? `${warnings.length} note${warnings.length > 1 ? 's' : ''}` : ''
    for (const btn of document.querySelectorAll('#tabs button')) {
      const st = stepStatus(btn.dataset.tab)
      const t = btn.querySelector('.tick')
      t.className = 'tick ' + st
      t.textContent = st === 'done' ? '✓' : st === 'changed' ? '•' : ''
      t.title = { done: 'Submitted', changed: 'Changed since submitted', saved: 'Draft saved, not submitted', todo: '' }[st]
    }
  }

  // ---------- steps: save and submit ----------
  const STEP_IDS = ['org', 'req', 'wf', 'skills', 'perm', 'run']
  const STEP_TITLE = Object.fromEntries(G.STEPS.map(s => [s.id, s.title]))
  function builderState() {
    team.builder = team.builder || {}
    for (const k of ['saved', 'submitted', 'at']) team.builder[k] = team.builder[k] || {}
    return team.builder
  }
  function stepStatus(id) {
    const b = team.builder || {}
    const cur = G.stepHash(team, id)
    const sub = b.submitted && b.submitted[id]
    const sav = b.saved && b.saved[id]
    if (sub && sub === cur) return 'done'
    if (sav && sav === cur) return 'saved'
    if (sub || sav) return 'changed'
    return 'todo'
  }
  const hhmm = iso => { try { const d = new Date(iso); return `${String(d.getHours()).padStart(2, '0')}:${String(d.getMinutes()).padStart(2, '0')}` } catch (e) { return '' } }
  const ACTION_LABEL = { create: 'created', update: 'updated', unchanged: 'unchanged', conflict: 'skipped (not generated by Team Builder)', stale: 'kept (no longer in the team)', delete: 'deleted' }

  // submit = true: write this step's files and tick it. submit = false (draft): only store the
  // team and progress in .claude/team.json; no agent, workflow or CLAUDE.md files are written.
  async function saveStep(step, submit) {
    if (busy) return
    if (!API) { toast('This page was opened offline and cannot save. Open it from Claude with /team-builder:build-team.'); return }
    if (!connected) { toast('Lost the connection to the local server. Run /team-builder:build-team in Claude again.'); return }
    const v = G.validate(team)
    const issues = step === 'run' ? v : v.forStep(step)
    if (submit && issues.errors.length) {
      lastResult[step] = { errors: issues.errors }
      soft()
      toast(`${STEP_TITLE[step]} has ${issues.errors.length} error${issues.errors.length > 1 ? 's' : ''}. Fix ${issues.errors.length > 1 ? 'them' : 'it'} before submitting.`)
      return
    }
    busy = true
    soft()
    const before = JSON.stringify(team.builder || null)
    if (!submit) {
      try {
        const b = builderState()
        const now = new Date().toISOString()
        for (const s of step === 'run' ? STEP_IDS : [step]) { b.saved[s] = G.stepHash(team, s); b.at[s] = now }
        const res = await api('/api/save', { team, step: 'draft' })
        baseHash = res.teamText ? G.hash(res.teamText) : baseHash
        lastResult[step] = { draft: true, at: now }
        busy = false
        soft()
        toast(`Saved a draft of ${STEP_TITLE[step]} to .claude/team.json (no files generated yet)`)
      } catch (e) {
        team.builder = JSON.parse(before) || undefined
        busy = false
        lastResult[step] = { errors: [e.message] }
        soft()
        toast('Could not save the draft: ' + e.message)
      }
      return
    }
    try {
      const planned = await api('/api/plan', { team, step })
      const conflicts = planned.actions.filter(a => a.action === 'conflict')
      const stale = planned.actions.filter(a => a.action === 'stale')
      let force = []
      let prune = []
      if (conflicts.length || stale.length) {
        const choice = await confirmFiles(conflicts, stale)
        if (!choice) { busy = false; soft(); return }
        force = choice.force
        prune = choice.prune
      }
      const b = builderState()
      const now = new Date().toISOString()
      for (const s of step === 'run' ? STEP_IDS : [step]) { b.saved[s] = G.stepHash(team, s); b.at[s] = now }
      if (submit) b.submitted[step] = G.stepHash(team, step)
      const res = await api('/api/save', { team, step, force, prune })
      baseHash = res.teamText ? G.hash(res.teamText) : baseHash
      const written = res.actions.filter(a => ['create', 'update', 'delete'].includes(a.action))
      lastResult[step] = { actions: res.actions, at: now }
      busy = false
      const next = STEP_IDS[STEP_IDS.indexOf(step) + 1]
      if (step !== 'run' && next) { ui.tab = next; window.scrollTo(0, 0) }
      hard()
      toast(`Submitted ${STEP_TITLE[step]}: wrote ${written.length} file${written.length === 1 ? '' : 's'}${written.length ? '' : ' (nothing changed)'}${step !== 'run' && next ? `. On to step ${STEP_IDS.indexOf(next) + 1}` : ''}`)
    } catch (e) {
      team.builder = JSON.parse(before) || undefined
      busy = false
      lastResult[step] = { errors: (e.data && e.data.errors) || [e.message] }
      soft()
      toast('Could not submit: ' + e.message)
    }
  }

  function confirmFiles(conflicts, stale) {
    return new Promise(resolve => {
      const force = new Set()
      const prune = new Set()
      const close = v => { overlay.remove(); resolve(v) }
      const row = (a, set, label) => h('label', { class: 'modal-row' },
        h('input', { type: 'checkbox', onchange: e => { e.target.checked ? set.add(a.path) : set.delete(a.path) } }),
        h('span', {}, h('code', {}, a.path), h('small', {}, label)))
      const overlay = h('div', { class: 'modal-bg', onclick: e => { if (e.target === overlay) close(null) } },
        h('div', { class: 'modal', role: 'dialog', 'aria-modal': 'true' },
          h('h2', {}, 'Check before saving'),
          conflicts.length ? h('div', {},
            h('p', { class: 'hint' }, 'These files already exist and were not generated by Team Builder (you may have written them by hand). They are skipped unless you tick them; ticked files are overwritten.'),
            conflicts.map(a => row(a, force, 'overwrite'))) : null,
          stale.length ? h('div', {},
            h('p', { class: 'hint' }, 'These files were generated earlier, but their role, workflow or skill is no longer in the team. They are kept unless you tick them; ticked files are deleted.'),
            stale.map(a => row(a, prune, 'delete'))) : null,
          h('div', { class: 'modal-actions' },
            h('button', { type: 'button', onclick: () => close(null) }, 'Cancel'),
            h('button', { type: 'button', class: 'primary', onclick: () => close({ force: [...force], prune: [...prune] }) }, 'Continue'))))
      document.body.append(overlay)
    })
  }

  function stepFooter(step) {
    const box = h('div', { class: 'step-footer' })
    const draw = () => {
      const st = stepStatus(step)
      const at = (team.builder && team.builder.at) || {}
      const v = G.validate(team)
      const issues = step === 'run' ? v : v.forStep(step)
      const r = lastResult[step]
      const statusText = !API ? 'Opened offline: cannot save to a project'
        : !connected ? 'Disconnected from the local server'
          : issues.errors.length ? `${issues.errors.length} error${issues.errors.length > 1 ? 's' : ''} to fix before submitting`
            : { done: `Submitted ✓ ${hhmm(at[step])}`, saved: `Draft saved ${hhmm(at[step])}, not submitted`, changed: 'Changed, not submitted', todo: 'Not submitted' }[st]
      const details = r && r.errors ? h('ul', { class: 'msgs' }, r.errors.map(e => h('li', { class: 'err' }, '✕ ' + e)))
        : r && r.draft ? h('div', { class: 'hint' }, `Draft saved to .claude/team.json. Agent, workflow and other files are generated when you submit.`)
        : r && r.actions ? h('details', { class: 'save-result' }, h('summary', {}, `Files from the last submit (${r.actions.length})`),
          h('ul', {}, r.actions.map(a => h('li', { class: 'act-' + a.action }, h('code', {}, a.path), ' ', ACTION_LABEL[a.action] || a.action))))
          : null
      box.replaceChildren(...[
        h('div', { class: 'step-footer-main' },
          h('div', { class: `step-status s-${issues.errors.length ? 'err' : st}` },
            h('b', {}, step === 'run' ? 'All steps' : `Step ${STEP_IDS.indexOf(step) + 1} · ${STEP_TITLE[step]}`), h('span', {}, statusText)),
          h('div', { class: 'step-buttons' },
            h('button', { type: 'button', disabled: busy || !API || !connected, onclick: () => saveStep(step, false), title: 'Store progress in the project\'s .claude/team.json only. No files are generated and the step is not ticked.' }, 'Save draft'),
            h('button', { type: 'button', class: 'primary', disabled: busy || !API || !connected, onclick: () => saveStep(step, true), title: step === 'run' ? 'Generate every file into the project and mark it done' : 'Generate this step\'s files into the project, tick it and go to the next step' }, busy ? 'Working…' : step === 'run' ? 'Submit all ✓' : 'Submit step ✓'))),
        details,
        !API ? h('div', { class: 'hint' }, 'Only a page opened with /team-builder:build-team in Claude can save. You can also download team.json in step 6 and have Claude run /team-builder:apply-team.') : null,
      ].filter(Boolean))
    }
    draw()
    softHooks.push(draw)
    return box
  }

  // ---------- team helpers ----------
  const roleById = id => team.roles.find(r => r.id === id)
  const childrenOf = id => team.roles.filter(r => (r.reportsTo || 'lead') === id)
  function isDescendant(id, ancestor) {
    let cur = roleById(id)
    const seen = new Set()
    while (cur && !seen.has(cur.id)) {
      if (cur.reportsTo === ancestor) return true
      seen.add(cur.id)
      cur = roleById(cur.reportsTo)
    }
    return false
  }
  function levelOf(id) {
    let n = 0
    let cur = roleById(id)
    const seen = new Set()
    while (cur && !seen.has(cur.id)) { n++; seen.add(cur.id); cur = roleById(cur.reportsTo) }
    return n
  }
  function uniqueId(base) {
    let id = base
    let i = 2
    while (roleById(id) || id === 'lead') id = `${base}-${i++}`
    return id
  }
  function addRole(parent) {
    pickTemplate(parent).then(i => {
      if (i == null) return
      const base = P.template(i)
      const id = uniqueId(base.id)
      const title = id === base.id ? base.title : `${base.title} ${id.slice(base.id.length + 1)}`
      team.roles.push({ ...base, id, title, reportsTo: parent, talksTo: [], skills: [], allTools: false })
      ui.selected = id
      hard()
      toast(`Added ${title}, reporting to ${parent === 'lead' ? team.lead.title || 'Lead' : roleById(parent).title}`)
    })
  }

  function pickTemplate(parent) {
    return new Promise(resolve => {
      const close = v => { overlay.remove(); document.removeEventListener('keydown', onKey); resolve(v) }
      const onKey = e => { if (e.key === 'Escape') close(null) }
      document.addEventListener('keydown', onKey)
      const groups = [...new Set(P.templates.map(t => t.group))]
      const toolsLabel = r => {
        const w = r.tools.some(x => G.WRITE_TOOLS.includes(x))
        return w ? (r.tools.includes('Bash') ? 'build' : 'read + write') : r.tools.includes('Bash') ? 'read + run' : r.tools.includes('WebSearch') ? 'read + web' : 'read-only'
      }
      const overlay = h('div', { class: 'modal-bg', onclick: e => { if (e.target === overlay) close(null) } },
        h('div', { class: 'modal modal-wide', role: 'dialog', 'aria-modal': 'true' },
          h('h2', {}, `Add a role reporting to ${parent === 'lead' ? team.lead.title || 'Lead' : roleById(parent).title}`),
          h('p', { class: 'hint', style: 'margin-top:0' }, 'Pick a template. Tools, model and duties are filled in for the job; you can change them afterwards.'),
          groups.map(g => h('div', { class: 'tpl-group' },
            h('h3', {}, g),
            h('div', { class: 'tpl-grid' }, P.templates.map((t, i) => t.group !== g ? null : h('button', {
              type: 'button', class: 'tpl', onclick: () => close(i),
            },
              h('b', {}, t.label),
              h('span', {}, t.hint),
              h('small', {}, `${t.role.model} · ${toolsLabel(t.role)}`)))))),
          h('div', { class: 'modal-actions' }, h('button', { type: 'button', onclick: () => close(null) }, 'Cancel'))))
      document.body.append(overlay)
      const first = overlay.querySelector('.tpl')
      if (first) first.focus()
    })
  }
  function renameRole(oldId, newId) {
    if (!newId || newId === oldId) return true
    if (roleById(newId) || newId === 'lead') { toast(`The id "${newId}" is already used`); return false }
    for (const r of team.roles) {
      if (r.id === oldId) r.id = newId
      if (r.reportsTo === oldId) r.reportsTo = newId
      r.talksTo = (r.talksTo || []).map(x => (x === oldId ? newId : x))
    }
    for (const w of team.workflows) {
      for (const s of w.steps || []) if (s.role === oldId) s.role = newId
      if (w.fix && w.fix.role === oldId) w.fix.role = newId
    }
    ui.selected = newId
    return true
  }
  function deleteRole(id) {
    const r = roleById(id)
    if (!r) return
    const kids = childrenOf(id)
    for (const k of kids) k.reportsTo = r.reportsTo
    team.roles = team.roles.filter(x => x.id !== id)
    for (const x of team.roles) x.talksTo = (x.talksTo || []).filter(t => t !== id)
    let used = 0
    for (const w of team.workflows) {
      for (const s of w.steps || []) if (s.role === id) { s.role = ''; used++ }
      if (w.fix && w.fix.role === id) w.fix.role = ''
    }
    ui.selected = 'lead'
    hard()
    toast(`Deleted ${r.title}${kids.length ? `. ${kids.length} report${kids.length > 1 ? 's' : ''} moved up one level` : ''}${used ? `. ${used} workflow step${used > 1 ? 's need' : ' needs'} a new role` : ''}`)
  }

  // ---------- tabs ----------
  function render() {
    softHooks.length = 0
    for (const b of document.querySelectorAll('#tabs button')) b.classList.toggle('active', b.dataset.tab === ui.tab)
    const view = $('#view')
    view.replaceChildren(({ org: orgView, req: reqView, wf: wfView, skills: skillsView, perm: permView, run: runView })[ui.tab](), stepFooter(ui.tab))
    updateIssues()
  }

  // ===== 1. Org chart =====
  function orgView() {
    const chartBox = h('div', { class: 'org-scroll' })
    const drawChart = () => chartBox.replaceChildren(chart())
    drawChart()
    softHooks.push(drawChart)

    const modeNote = team.mode === 'team'
      ? 'Agent team: roles that report to the lead are teammates, each its own session, sharing a task list and able to message each other. Their reports are still subagents. Needs an interactive session; the experimental flag is turned on for you.'
      : 'Subagents: the lead hands work to roles, and each role returns only a summary to whoever spawned it. Roles cannot talk to each other. The most reliable choice for most projects.'

    return h('div', {},
      h('p', { class: 'intro' }, 'Lay out the team as an org chart. ', h('b', {}, 'Click'), ' a role to edit its duties and permissions on the right; ', h('b', {}, 'drag'), ' a role onto another to change who it reports to; hover and press ', h('b', {}, '+'), ' to add a report.'),
      h('div', { class: 'org-layout' },
        h('div', { class: 'panel' },
          h('div', { class: 'org-toolbar' },
            h('span', {}, 'How roles interact'),
            h('div', { class: 'seg' },
              h('button', { type: 'button', class: team.mode === 'subagents' ? 'on' : '', onclick: () => { team.mode = 'subagents'; hard() } }, 'Subagents'),
              h('button', { type: 'button', class: team.mode === 'team' ? 'on' : '', onclick: () => { team.mode = 'team'; hard() } }, 'Agent team')),
            h('div', { class: 'legend' }, h('span', { class: 'l-lead' }, 'Lead'), h('span', { class: 'l-tm' }, 'Teammate'), h('span', { class: 'l-sub' }, 'Subagent')),
            h('span', { style: 'flex:1' }),
            h('button', { type: 'button', onclick: () => addRole('lead') }, '+ Add role')),
          h('div', { class: 'mode-note' }, modeNote),
          chartBox),
        h('aside', { class: 'panel drawer' }, ui.selected === 'lead' || !roleById(ui.selected) ? leadEditor() : roleEditor(roleById(ui.selected)))))
  }

  function chart() {
    const t = G.tree(G.normalize(team))
    const li = (id, seen) => {
      const kids = (t.children.get(id) || []).filter(k => !seen.has(k))
      return h('li', {}, id === 'lead' ? leadNode() : roleNode(roleById(id), t),
        kids.length ? h('ul', {}, kids.map(k => li(k, new Set([...seen, k])))) : null)
    }
    const orphans = team.roles.filter(r => !t.depth.has(r.id))
    return h('div', {},
      h('ul', { class: 'tree' }, li('lead', new Set(['lead']))),
      team.roles.length ? null : h('div', { class: 'empty-org' }, 'No roles yet. Press + Add role, or load a preset at the top.'),
      orphans.length ? h('div', { class: 'empty-org' }, 'Roles in a reporting loop: ', orphans.map(r => h('button', { type: 'button', class: 'small', onclick: () => select_(r.id) }, r.title))) : null)
  }

  function select_(id) {
    ui.selected = id
    hard()
  }

  function dropProps(targetId) {
    return {
      ondragover: e => {
        const d = ui.dragId
        if (!d || d === targetId || isDescendant(targetId, d)) return
        e.preventDefault()
        e.currentTarget.classList.add('drop')
      },
      ondragleave: e => e.currentTarget.classList.remove('drop'),
      ondrop: e => {
        e.preventDefault()
        const d = ui.dragId
        ui.dragId = null
        const r = roleById(d)
        if (!r || d === targetId || isDescendant(targetId, d)) return
        r.reportsTo = targetId
        hard()
        toast(`${r.title} now reports to ${targetId === 'lead' ? team.lead.title || 'Lead' : roleById(targetId).title}`)
      },
    }
  }

  function leadNode() {
    return h('div', {
      class: 'node lead' + (ui.selected === 'lead' ? ' selected' : ''), tabindex: 0,
      onclick: () => select_('lead'), onkeydown: e => { if (e.key === 'Enter') select_('lead') }, ...dropProps('lead'),
    },
      h('div', { class: 'node-head' }, h('span', { class: 'lvl' }, 'L0'), h('span', { class: 'kind lead' }, 'Lead')),
      h('div', { class: 'node-title' }, team.lead.title || 'Lead'),
      h('div', { class: 'node-id' }, 'Your main Claude Code session'),
      h('button', { type: 'button', class: 'add-child', title: 'Add a role that reports to the lead', onclick: e => { e.stopPropagation(); addRole('lead') } }, '+'))
  }

  function roleNode(r, t) {
    const tools = G.effectiveTools(G.normalize(team), G.normalize(team).roles.find(x => x.id === r.id), t)
    const teammate = team.mode === 'team' && r.reportsTo === 'lead'
    const readOnly = !r.allTools && !tools.some(x => G.WRITE_TOOLS.includes(x))
    return h('div', {
      class: `node ${teammate ? 'teammate' : 'subagent'}${ui.selected === r.id ? ' selected' : ''}${r.color ? ' colored' : ''}`, tabindex: 0, draggable: 'true',
      style: r.color ? `--role-color: ${COLOR_CSS[r.color]}` : null,
      onclick: () => select_(r.id), onkeydown: e => { if (e.key === 'Enter') select_(r.id) },
      ondragstart: e => { ui.dragId = r.id; e.dataTransfer.setData('text/plain', r.id); e.currentTarget.classList.add('dragging') },
      ondragend: e => { ui.dragId = null; e.currentTarget.classList.remove('dragging') },
      ...dropProps(r.id),
    },
      h('div', { class: 'node-head' }, h('span', { class: 'lvl' }, `L${t.depth.get(r.id) || '?'}`), h('span', { class: `kind ${teammate ? 'teammate' : 'subagent'}` }, teammate ? 'Teammate' : 'Subagent')),
      h('div', { class: 'node-title' }, r.color ? h('span', { class: 'color-dot' }) : null, r.title || r.id),
      h('div', { class: 'node-id' }, r.id),
      h('div', { class: 'node-meta' },
        h('span', { class: `model ${r.model || 'inherit'}` }, r.model || 'inherit'),
        r.allTools ? h('span', { class: 'all-tools', title: 'Inherits every tool in the session, including MCP' }, 'All tools') : h('span', { title: tools.join(', ') }, `${tools.length} tool${tools.length === 1 ? '' : 's'}`),
        readOnly ? h('span', { class: 'ro' }, 'read-only') : null,
        (r.skills || []).length ? h('span', {}, `${r.skills.length} skill`) : null),
      r.description ? h('div', { class: 'node-desc' }, r.description) : null,
      teammate && (r.talksTo || []).length ? h('div', { class: 'node-talk' }, '↔ ' + r.talksTo.join(', ')) : null,
      h('button', { type: 'button', class: 'add-child', title: 'Add a report', onclick: e => { e.stopPropagation(); addRole(r.id) } }, '+'))
  }

  function leadEditor() {
    return h('div', {},
      h('div', { class: 'drawer-head' }, h('h2', {}, 'Lead (L0)')),
      h('div', { class: 'drawer-body' },
        h('p', { class: 'hint', style: 'margin-top:0' }, 'The lead is the Claude Code session you open. It has no agent file; its rules go into CLAUDE.md. It splits the work, assigns it, pulls the results together and approves changes to the requirements.'),
        field('Name', text(() => team.lead.title, v => { team.lead.title = v })),
        field('Rules for the lead', linesArea(() => team.lead.rules, v => { team.lead.rules = v }, { rows: 5 }),
          'For example: "After any code change, run /verify-change." A short "fix it" can make the lead skip the process, so write the process down as a rule or a workflow.'),
        h('h3', {}, 'Direct reports'),
        childrenOf('lead').length
          ? h('div', { class: 'chips' }, childrenOf('lead').map(r => h('button', { type: 'button', class: 'small', onclick: () => select_(r.id) }, r.title)))
          : h('div', { class: 'hint' }, 'None yet'),
        h('div', { style: 'margin-top:12px' }, h('button', { type: 'button', onclick: () => addRole('lead') }, '+ Add a direct report'))))
  }

  function roleEditor(r) {
    const norm = () => G.normalize(team)
    const kids = childrenOf(r.id)
    const preview = h('pre', { class: 'code' })
    const updatePreview = () => {
      const n = norm()
      preview.textContent = G.agentFile(n, n.roles.find(x => x.id === r.id), G.tree(n))
    }
    updatePreview()
    softHooks.push(updatePreview)

    const parentOptions = [['lead', `${team.lead.title || 'Lead'} (L0)`], ...team.roles
      .filter(x => x.id !== r.id && !isDescendant(x.id, r.id))
      .map(x => [x.id, `${x.title} (${x.id})`])]

    const toolBox = h('div', { class: 'tool-grid' })
    const allBox = h('label', { class: 'chip all-tools-toggle' })
    const drawTools = () => {
      allBox.className = 'chip all-tools-toggle' + (r.allTools ? ' on' : '')
      allBox.replaceChildren(h('input', { type: 'checkbox', checked: !!r.allTools, onchange: e => { r.allTools = e.target.checked; drawTools(); soft() } }),
        h('span', {}, 'All tools (the role picks what it needs, MCP included)'))
      toolBox.classList.toggle('disabled', !!r.allTools)
      toolBox.replaceChildren(...G.TOOLS.map(tool => {
        const locked = tool === 'Agent' || !!r.allTools
        const on = r.allTools ? true : tool === 'Agent' ? kids.length > 0 : r.tools.includes(tool)
        return h('label', { class: `tool${on ? ' on' : ''}${locked ? ' locked' : ''}` },
          h('input', {
            type: 'checkbox', checked: on, disabled: locked,
            onchange: e => {
              r.tools = e.target.checked ? [...new Set([...r.tools, tool])] : r.tools.filter(x => x !== tool)
              drawTools(); soft()
            },
          }),
          h('span', {}, tool, h('small', {}, TOOL_INFO[tool])))
      }))
    }
    drawTools()
    const setTools = list => { r.tools = list; r.allTools = false; drawTools(); soft() }

    const teammate = team.mode === 'team' && r.reportsTo === 'lead'
    const peers = team.roles.filter(x => x.id !== r.id && x.reportsTo === 'lead')

    const head = h('h2', {}, `${r.title || r.id} (L${levelOf(r.id)})`)
    softHooks.push(() => { head.textContent = `${r.title || r.id} (L${levelOf(r.id)})` })
    return h('div', {},
      h('div', { class: 'drawer-head' },
        head,
        h('button', { type: 'button', class: 'small danger', onclick: () => { if (confirm(`Delete the role ${r.title}?`)) deleteRole(r.id) } }, 'Delete')),
      h('div', { class: 'drawer-body' },
        h('h3', {}, 'Basics'),
        h('div', { class: 'row' },
          field('Name', text(() => r.title, v => { r.title = v })),
          field('id (file name)', h('input', {
            type: 'text', value: r.id, class: 'mono',
            onchange: e => {
              const v = e.target.value.trim().toLowerCase().replace(/[^a-z0-9-]+/g, '-').replace(/^-+|-+$/g, '')
              if (!renameRole(r.id, v)) e.target.value = r.id
              hard()
            },
          }))),
        field('When to delegate (description)', area(() => r.description, v => { r.description = v }, { rows: 2 }),
          'Claude reads this to decide when to hand work to this role. Name the kind of task.'),
        field('Job description', area(() => r.summary, v => { r.summary = v }, { rows: 3, placeholder: 'You build the feature the lead assigns. You own the code you write until it passes review.' }),
          'What this role is responsible for and which results it owns. Goes at the top of the agent file.'),

        h('h3', {}, 'Position'),
        h('div', { class: 'row' },
          field('Reports to', select(parentOptions, () => r.reportsTo || 'lead', v => { r.reportsTo = v }, { hard: true })),
          h('div', { class: 'field' }, h('div', { class: 'label' }, 'Color'), colorPicker(r))),
        h('div', { class: 'hint' }, kids.length
          ? `Reports: ${kids.map(k => k.title).join(', ')}. A role with reports gets the Agent tool and is told to use only those reports.`
          : 'No reports. Hover this role in the chart and press + to add one.'),

        h('h3', {}, 'Model, tools and permissions'),
        h('div', { class: 'row' },
          field('Model', select(G.MODELS.map(m => [m, MODEL_INFO[m]]), () => r.model || 'inherit', v => { r.model = v; soft() }, { onchange: null })),
          field('Permission mode', select(G.PERMISSION_MODES.map(m => [m, PERM_INFO[m]]), () => r.permissionMode || '', v => { r.permissionMode = v }))),
        h('div', { class: 'field' },
          h('div', { class: 'label' }, 'Tools'),
          h('div', { class: 'quick' },
            h('button', { type: 'button', class: 'small', onclick: () => setTools(['Read', 'Glob', 'Grep']) }, 'Read-only review'),
            h('button', { type: 'button', class: 'small', onclick: () => setTools(['Read', 'Glob', 'Grep', 'Bash']) }, 'Read + run checks'),
            h('button', { type: 'button', class: 'small', onclick: () => setTools(['Read', 'Write', 'Edit', 'Bash', 'Glob', 'Grep']) }, 'Build'),
            h('button', { type: 'button', class: 'small', onclick: () => setTools(['Read', 'Glob', 'Grep', 'WebSearch', 'WebFetch']) }, 'Research')),
          allBox,
          toolBox,
          h('div', { class: 'hint' }, 'By default a role gets only the tools its job needs. A missing tool is a hard limit, which works better than writing "do not" in the instructions. With All tools on, the role inherits every tool in the session and picks for itself; leave it off for reviewers and checkers.')),
        field('Max turns', h('input', { type: 'number', min: 0, value: r.maxTurns || '', placeholder: 'No limit', oninput: e => { r.maxTurns = Number(e.target.value) || undefined; soft() } })),

        h('h3', {}, 'Duties'),
        field('How to work (one step per line)', linesArea(() => r.duties, v => { r.duties = v }, { rows: 4 })),
        field('Done criteria', linesArea(() => r.done, v => { r.done = v })),
        field('What to return', linesArea(() => r.returns, v => { r.returns = v })),

        team.mode === 'team' ? h('div', {},
          h('h3', {}, 'Teammate messaging'),
          teammate
            ? (peers.length
              ? h('div', { class: 'chips' }, peers.map(p => {
                const on = (r.talksTo || []).includes(p.id)
                return h('label', { class: `chip${on ? ' on' : ''}` }, h('input', {
                  type: 'checkbox', checked: on,
                  onchange: e => { r.talksTo = e.target.checked ? [...new Set([...(r.talksTo || []), p.id])] : r.talksTo.filter(x => x !== p.id); hard() },
                }), p.title)
              }))
              : h('div', { class: 'hint' }, 'No other teammates'))
            : h('div', { class: 'hint' }, 'Only teammates (roles that report to the lead) can message each other. This role is a subagent and reports only to its manager.')) : null,

        team.skills.length ? h('div', {},
          h('h3', {}, 'Preloaded skills'),
          h('div', { class: 'chips' }, team.skills.map(k => {
            const on = (r.skills || []).includes(k.name)
            return h('label', { class: `chip${on ? ' on' : ''}` }, h('input', {
              type: 'checkbox', checked: on,
              onchange: e => { r.skills = e.target.checked ? [...new Set([...(r.skills || []), k.name])] : r.skills.filter(x => x !== k.name); hard() },
            }), k.name)
          })),
          h('div', { class: 'hint' }, 'The full text of a preloaded skill is given to the role when it starts.')) : null,

        h('details', { class: 'preview', open: true }, h('summary', {}, `Generated file .claude/agents/${r.id}.md`), preview)))
  }

  // ===== 2. Requirements =====
  function reqView() {
    const p = team.project
    const list = h('div', {})
    const draw = () => list.replaceChildren(...p.requirements.map((r, i) => reqCard(r, i, draw)))
    draw()
    return h('div', {},
      h('p', { class: 'intro' }, 'This goes into CLAUDE.md, which every role reads before it starts. The more concrete the acceptance criteria, the easier review and ', h('code', {}, '/goal'), ' can judge them.'),
      h('div', { class: 'two-col' },
        h('div', { class: 'panel panel-pad' },
          h('h2', {}, 'Project'),
          field('Name', text(() => p.name, v => { p.name = v })),
          field('Summary', area(() => p.summary, v => { p.summary = v }, { rows: 4 }), 'One paragraph: what you are building and for whom.'),
          field('Stack', text(() => p.stack, v => { p.stack = v })),
          field('What done means', linesArea(() => p.done, v => { p.done = v }, { rows: 4 })),
          field('Project rules', linesArea(() => p.rules, v => { p.rules = v }, { rows: 4 }), 'Rules every role follows, such as "API changes go through the lead first".')),
        h('div', {},
          h('div', { class: 'panel panel-pad' },
            h('h2', {}, 'Requirements'),
            list,
            h('button', {
              type: 'button',
              onclick: () => insertReq(p.requirements.length, draw),
            }, '+ Add requirement at the end'),
            h('div', { class: 'hint' }, 'Ids like R1, R2… follow the list order automatically. A custom id such as LOGIN-1 is kept as you wrote it.')))))
  }

  // Ids that look like R1, R2 ... (or are empty) follow the list order; custom ids are kept.
  function renumberReqs() {
    team.project.requirements.forEach((r, i) => { if (!r.id || /^R\d+$/.test(String(r.id).trim())) r.id = `R${i + 1}` })
  }
  function insertReq(at, redraw) {
    const reqs = team.project.requirements
    reqs.splice(at, 0, { id: '', title: '', priority: 'must', detail: '', acceptance: [] })
    renumberReqs()
    redraw(); soft()
    const card = document.querySelectorAll('.req-card')[at]
    if (card) { card.scrollIntoView({ block: 'center', behavior: 'smooth' }); const inp = card.querySelectorAll('input[type=text]')[1]; if (inp) inp.focus() }
  }

  function reqCard(r, i, redraw) {
    const reqs = team.project.requirements
    const move = d => { const j = i + d; if (j < 0 || j >= reqs.length) return; [reqs[i], reqs[j]] = [reqs[j], reqs[i]]; renumberReqs(); redraw(); soft() }
    return h('div', { class: 'req-card' },
      h('div', { class: 'req-head' },
        h('input', { type: 'text', class: 'req-id', value: r.id || `R${i + 1}`, oninput: e => { r.id = e.target.value; soft() } }),
        text(() => r.title, v => { r.title = v }, { placeholder: 'Requirement title' }),
        select([['must', 'must'], ['should', 'should'], ['could', 'could']], () => r.priority || 'must', v => { r.priority = v }),
        h('button', { type: 'button', class: 'small ghost', title: 'Move up', onclick: () => move(-1) }, '↑'),
        h('button', { type: 'button', class: 'small ghost', title: 'Move down', onclick: () => move(1) }, '↓'),
        h('button', { type: 'button', class: 'small ghost danger', title: 'Delete', onclick: () => { reqs.splice(i, 1); renumberReqs(); redraw(); soft() } }, '✕')),
      field('Details', area(() => r.detail, v => { r.detail = v }, { rows: 3 })),
      field('Acceptance criteria', linesArea(() => r.acceptance, v => { r.acceptance = v }), 'One per line, ideally something a test or a command can verify.'),
      h('button', { type: 'button', class: 'small insert-below', onclick: () => insertReq(i + 1, redraw) }, '+ Insert requirement below'))
  }

  // ===== 3. Workflows =====
  function wfView() {
    if (ui.wf >= team.workflows.length) ui.wf = Math.max(0, team.workflows.length - 1)
    const w = team.workflows[ui.wf]
    const newWf = () => {
      const first = team.roles[0]
      let name = 'new-workflow'
      let i = 2
      while (team.workflows.some(x => x.name === name)) name = `new-workflow-${i++}`
      team.workflows.push({ name, description: '', whenToUse: '', requireArgs: true, steps: [{ title: 'Step 1', role: first ? first.id : '', kind: 'task', parallel: false, prompt: '' }], fix: null })
      ui.wf = team.workflows.length - 1
      hard()
    }
    return h('div', {},
      h('p', { class: 'intro' }, 'A workflow writes the process down as a script, so ', h('b', {}, 'no step can be skipped'), '. Task steps do work; check steps only decide pass or fail. If any check fails, the fix role fixes it and the checks run again, until they pass or the rounds run out. Run it as ', h('code', {}, '/name'), '.'),
      h('div', { class: 'wf-layout' },
        h('div', { class: 'panel panel-pad' },
          h('div', { class: 'list' }, team.workflows.map((x, i) => h('button', {
            type: 'button', class: i === ui.wf ? 'on' : '', onclick: () => { ui.wf = i; hard() },
          }, '/' + x.name, h('span', { class: 'sub' }, x.description || '(no description)')))),
          h('div', { style: 'margin-top:10px' }, h('button', { type: 'button', onclick: newWf }, '+ New workflow'))),
        w ? wfEditor(w) : h('div', { class: 'panel panel-pad' }, 'No workflows yet. Press + New workflow.')))
  }

  function wfEditor(w) {
    const roleOpts = [['', '(choose a role)'], ...team.roles.map(r => [r.id, `${r.title} (${r.id})`])]
    const preview = h('pre', { class: 'code' })
    const updatePreview = () => {
      const n = G.normalize(team)
      try { preview.textContent = G.workflowFile(n, n.workflows[ui.wf], G.tree(n)) } catch (e) { preview.textContent = String(e) }
    }
    updatePreview()
    softHooks.push(updatePreview)

    const steps = w.steps || (w.steps = [])
    if (ui.stepSel && (ui.stepSel.wf !== w || ui.stepSel.i >= steps.length)) ui.stepSel = null
    const firstCheck = steps.findIndex(s => s.kind === 'check')
    // New steps go right below the selected step (or at the end), become selected, and get focus.
    const addStep = kind => {
      const at = ui.stepSel ? ui.stepSel.i + 1 : steps.length
      const n = steps.length + 1
      steps.splice(at, 0, { title: kind === 'check' ? `Check ${n}` : `Step ${n}`, role: '', kind, parallel: false, prompt: '' })
      ui.stepSel = { wf: w, i: at }
      hard()
      const box = document.querySelector(`.step[data-i="${at}"]`)
      if (box) { box.scrollIntoView({ block: 'center', behavior: 'smooth' }); const inp = box.querySelector('input'); if (inp) { inp.focus(); inp.select() } }
      const fc = steps.findIndex(x => x.kind === 'check')
      if (kind === 'task' && fc !== -1 && at > fc) toast('This task step is inside the check section, so it re-runs in every round')
    }
    const rowsOf = arr => {
      const rows = []
      arr.forEach(([s, i]) => {
        const last = rows[rows.length - 1]
        if (s.parallel && last && steps[last[0][1]].kind === s.kind) last.push([s, i])
        else rows.push([[s, i]])
      })
      return rows
    }
    const indexed = steps.map((s, i) => [s, i])
    const pre = firstCheck === -1 ? indexed : indexed.slice(0, firstCheck)
    const loop = firstCheck === -1 ? [] : indexed.slice(firstCheck)
    const drawRows = rows => rows.flatMap((row, k) => [
      k ? h('div', { class: 'arrow' }) : null,
      h('div', { class: 'flow-row' + (row.length > 1 ? ' par' : '') }, row.map(([s, i]) => stepCard(w, s, i, roleOpts))),
    ])
    const fixRole = w.fix && w.fix.role ? roleById(w.fix.role) : null

    return h('div', { class: 'panel panel-pad' },
      h('div', { class: 'row' },
        field('Name (command)', h('input', {
          type: 'text', class: 'mono', value: w.name,
          onchange: e => { w.name = e.target.value.trim().toLowerCase().replace(/[^a-z0-9-]+/g, '-').replace(/^-+|-+$/g, ''); hard() },
        }), `Run: /${w.name}`),
        field('Description', text(() => w.description, v => { w.description = v }))),
      h('div', { class: 'row' },
        field('When to use', text(() => w.whenToUse, v => { w.whenToUse = v }, { placeholder: 'For example: Run /ship-change <one change>' })),
        field('Arguments', h('div', {},
          h('label', { class: 'chip' + (w.requireArgs !== false ? ' on' : '') },
            h('input', { type: 'checkbox', checked: w.requireArgs !== false, onchange: e => { w.requireArgs = e.target.checked; hard() } }), 'Arguments required'),
          w.requireArgs === false ? text(() => w.defaultRequest, v => { w.defaultRequest = v }, { placeholder: 'Request to use when no arguments are given', style: 'margin-top:6px' }) : null))),

      h('div', { class: 'flow' },
        h('div', { class: 'flow-cap' }, `▶ /${w.name} ${w.requireArgs === false ? '[args]' : '<args>'}`),
        pre.length ? h('div', { class: 'arrow' }) : null,
        drawRows(rowsOf(pre)),
        loop.length ? h('div', { class: 'arrow' }) : null,
        loop.length ? h('div', { class: 'loop-box' },
          h('span', { class: 'loop-label' }, fixRole ? `Check section: on failure, fix and check again, up to ${w.fix.maxRounds || 3} rounds` : 'Check section: checks run once, no fixing'),
          drawRows(rowsOf(loop)),
          h('div', { class: 'fix-bar' },
            '🔧 When a check fails,',
            select([['', 'nobody fixes'], ...team.roles.map(r => [r.id, `${r.title}`])], () => (w.fix && w.fix.role) || '', v => {
              w.fix = v ? { role: v, maxRounds: (w.fix && w.fix.maxRounds) || 3 } : null
            }, { hard: true }),
            fixRole ? h('span', {}, 'fixes it; check at most',
              h('input', { type: 'number', min: 1, max: 10, value: w.fix.maxRounds || 3, style: 'width:64px;margin:0 6px', onchange: e => { w.fix.maxRounds = Math.max(1, Math.min(10, Number(e.target.value) || 3)); hard() } }),
              'rounds') : null)) : null,
        h('div', { class: 'arrow' }),
        h('div', { class: 'flow-cap' }, loop.length ? '■ returns pass / fail' : '■ returns done')),

      h('div', { style: 'display:flex;gap:8px;justify-content:center;margin:16px 0' },
        h('button', { type: 'button', class: 'add-task', onclick: () => addStep('task') }, '+ Task step'),
        h('button', { type: 'button', class: 'add-check', onclick: () => addStep('check') }, '+ Check step'),
        h('button', { type: 'button', class: 'danger', onclick: () => { if (confirm(`Delete the workflow /${w.name}?`)) { team.workflows.splice(ui.wf, 1); hard() } } }, 'Delete workflow')),
      h('div', { class: 'hint', style: 'text-align:center;margin-bottom:12px' }, h('span', { class: 'flow-hint' }, ui.stepSel ? `New steps go below "${steps[ui.stepSel.i].title}".` : 'Click a step to select it; new steps go below the selected one, or at the end.'), ' The first check step and everything after it form the check section, which re-runs each round. Steps of the same kind marked "Run with previous" run at the same time.'),
      h('details', { class: 'preview' }, h('summary', {}, `Generated script .claude/workflows/${w.name}.js`), preview))
  }

  function stepCard(w, s, i, roleOpts) {
    const steps = w.steps
    const move = d => { const j = i + d; if (j < 0 || j >= steps.length) return; [steps[i], steps[j]] = [steps[j], steps[i]]; ui.stepSel = { wf: w, i: j }; hard() }
    const r = roleById(s.role)
    const writes = r && (r.allTools || r.tools.some(x => G.WRITE_TOOLS.includes(x)))
    const selected = ui.stepSel && ui.stepSel.wf === w && ui.stepSel.i === i
    const choose = () => {
      if (selected && ui.stepSel && ui.stepSel.i === i) return
      ui.stepSel = { wf: w, i }
      for (const el of document.querySelectorAll('.step')) el.classList.toggle('selected', el.dataset.i === String(i))
      const hint = document.querySelector('.flow-hint')
      if (hint) hint.textContent = `New steps go below "${s.title}".`
    }
    return h('div', { class: 'step' + (s.kind === 'check' ? ' check' : '') + (selected ? ' selected' : ''), 'data-i': String(i), onfocusin: choose, onclick: choose },
      h('div', { class: 'step-label' }, 'Step name'),
      h('div', { class: 'step-head' },
        text(() => s.title, v => { s.title = v }),
        h('div', { class: 'step-tools' },
          h('button', { type: 'button', class: 'ghost', title: 'Move up', onclick: e => { e.stopPropagation(); move(-1) } }, '↑'),
          h('button', { type: 'button', class: 'ghost', title: 'Move down', onclick: e => { e.stopPropagation(); move(1) } }, '↓'),
          h('button', { type: 'button', class: 'ghost danger', title: 'Delete', onclick: e => { e.stopPropagation(); steps.splice(i, 1); ui.stepSel = null; hard() } }, '✕'))),
      h('div', { class: 'step-label' }, 'Who runs it · kind'),
      h('div', { class: 'row' },
        select(roleOpts, () => s.role || '', v => { s.role = v }, { hard: true }),
        h('div', { class: 'kind-toggle' },
          h('button', { type: 'button', class: 'task' + (s.kind !== 'check' ? ' on' : ''), onclick: () => { s.kind = 'task'; hard() } }, 'Task'),
          h('button', { type: 'button', class: 'check' + (s.kind === 'check' ? ' on' : ''), onclick: () => { s.kind = 'check'; hard() } }, 'Check'))),
      h('div', { class: 'step-label' }, 'Instructions'),
      area(() => s.prompt, v => { s.prompt = v }, { rows: 2, placeholder: s.kind === 'check' ? 'What to check, with which command, and what counts as a pass. For example: Run node --test and report the results.' : 'What this step does. For example: Implement the request. Do not write tests.' }),
      h('div', { class: 'row', style: 'margin-top:6px;margin-bottom:0' },
        i > 0 ? h('label', { class: 'inline' }, h('input', { type: 'checkbox', checked: !!s.parallel, onchange: e => { s.parallel = e.target.checked; hard() } }), 'Run with previous') : h('span'),
        s.kind === 'check' && writes ? h('span', { class: 'hint', style: 'color:var(--warn);text-align:right' }, '⚠ This role can edit files') : null))
  }

  // ===== 4. Skills =====
  function skillsView() {
    if (ui.skill >= team.skills.length) ui.skill = Math.max(0, team.skills.length - 1)
    const k = team.skills[ui.skill]
    const newSkill = () => {
      let name = 'new-skill'
      let i = 2
      while (team.skills.some(x => x.name === name)) name = `new-skill-${i++}`
      team.skills.push({ name, description: '', body: `# ${name}\n\n` })
      ui.skill = team.skills.length - 1
      hard()
    }
    return h('div', {},
      h('p', { class: 'intro' }, 'A skill is a reusable set of instructions in ', h('code', {}, '.claude/skills/'), '. Claude loads it when its description fits the task; you can also preload it into a role so the role starts with it. Good for team conventions, folder layouts and checklists.'),
      h('div', { class: 'wf-layout' },
        h('div', { class: 'panel panel-pad' },
          h('div', { class: 'list' }, team.skills.map((x, i) => h('button', { type: 'button', class: i === ui.skill ? 'on' : '', onclick: () => { ui.skill = i; hard() } },
            x.name, h('span', { class: 'sub' }, x.description || '(no description)')))),
          h('div', { style: 'margin-top:10px' }, h('button', { type: 'button', onclick: newSkill }, '+ New skill'))),
        k ? skillEditor(k) : h('div', { class: 'panel panel-pad' }, 'No skills yet. Press + New skill.')))
  }

  function skillEditor(k) {
    const preview = h('pre', { class: 'code' })
    const upd = () => { preview.textContent = G.skillFile(k) }
    upd()
    softHooks.push(upd)
    return h('div', { class: 'panel panel-pad' },
      h('div', { class: 'row' },
        field('Name', h('input', {
          type: 'text', class: 'mono', value: k.name,
          onchange: e => {
            const old = k.name
            k.name = e.target.value.trim().toLowerCase().replace(/[^a-z0-9-]+/g, '-').replace(/^-+|-+$/g, '')
            for (const r of team.roles) r.skills = (r.skills || []).map(x => (x === old ? k.name : x))
            hard()
          },
        })),
        h('div', { class: 'field' }, h('div', { class: 'label' }, ' '), h('button', {
          type: 'button', class: 'danger',
          onclick: () => {
            if (!confirm(`Delete the skill ${k.name}?`)) return
            for (const r of team.roles) r.skills = (r.skills || []).filter(x => x !== k.name)
            team.skills.splice(ui.skill, 1); hard()
          },
        }, 'Delete skill'))),
      field('Description (when to use)', area(() => k.description, v => { k.description = v }, { rows: 2 }), 'Say when it applies; Claude reads this to decide whether to load it.'),
      field('Content (Markdown)', area(() => k.body, v => { k.body = v }, { rows: 12, class: 'mono' })),
      h('div', { class: 'field' },
        h('div', { class: 'label' }, 'Preload into these roles'),
        team.roles.length ? h('div', { class: 'chips' }, team.roles.map(r => {
          const on = (r.skills || []).includes(k.name)
          return h('label', { class: `chip${on ? ' on' : ''}` }, h('input', {
            type: 'checkbox', checked: on,
            onchange: e => { r.skills = e.target.checked ? [...new Set([...(r.skills || []), k.name])] : r.skills.filter(x => x !== k.name); hard() },
          }), r.title)
        })) : h('div', { class: 'hint' }, 'No roles yet')),
      h('details', { class: 'preview', open: true }, h('summary', {}, `Generated file .claude/skills/${k.name}/SKILL.md`), preview))
  }

  // ===== 5. Permissions & goal =====
  function permView() {
    const perm = team.permissions
    const allowBox = h('textarea', { rows: 8, class: 'mono', value: toText(perm.allow), oninput: e => { perm.allow = asLines(e.target.value); drawSuggest(); soft() } })
    const suggest = h('div', { class: 'chips' })
    const drawSuggest = () => suggest.replaceChildren(...ALLOW_SUGGEST.filter(x => !perm.allow.includes(x)).map(x =>
      h('button', { type: 'button', class: 'chip', onclick: () => { perm.allow = [...perm.allow, x]; allowBox.value = toText(perm.allow); drawSuggest(); soft() } }, '+ ' + x)))
    drawSuggest()

    const goalBox = h('textarea', { rows: 5, value: team.goal.condition || '', oninput: e => { team.goal.condition = e.target.value; soft() } })
    const insert = s => { goalBox.value = (goalBox.value.trim() ? goalBox.value.trim() + ' ' : '') + s; team.goal.condition = goalBox.value; soft() }

    return h('div', { class: 'two-col' },
      h('div', { class: 'panel panel-pad' },
        h('h2', {}, 'Permissions (written to .claude/settings.local.json)'),
        h('p', { class: 'hint', style: 'margin-top:0' }, 'Pre-approved actions run without asking. This is your personal settings file and is not committed to git; existing entries are merged, never replaced.'),
        field('Allow', allowBox, 'One rule per line, such as Bash(npm test:*).'),
        h('div', { class: 'field' }, h('div', { class: 'label' }, 'Common rules'), suggest),
        field('Deny', h('textarea', { rows: 4, class: 'mono', value: toText(perm.deny), oninput: e => { perm.deny = asLines(e.target.value); soft() } }),
          'For example, Edit(data/raw/**) blocks changes to raw data.'),
        h('div', { class: 'hint' }, team.mode === 'team'
          ? 'Agent team mode: env.CLAUDE_CODE_EXPERIMENTAL_AGENT_TEAMS = "1" is written too.'
          : 'Subagent mode: no experimental flag needed.')),
      h('div', { class: 'panel panel-pad' },
        h('h2', {}, 'Goal (done condition)'),
        h('p', { class: 'hint', style: 'margin-top:0' }, h('code', {}, '/goal'), ' can only be typed into a session, not stored in a file. Step 6 combines the work plan and this condition into one /goal command; when you paste it, Claude starts right away and keeps going until the condition is met.'),
        field('Condition', goalBox),
        h('div', { class: 'field' },
          h('div', { class: 'label' }, 'Insert'),
          goalSuggestions().length
            ? h('div', { class: 'chips' }, goalSuggestions().map(g => h('button', { type: 'button', class: 'chip', title: g.text, onclick: () => insert(g.text) }, g.label)),
              h('button', { type: 'button', class: 'chip', onclick: () => { goalBox.value = ''; team.goal.condition = ''; insert(goalSuggestions().map(g => g.text).join(' ')) } }, 'Use the recommended condition (replaces all)'))
            : h('div', { class: 'hint' }, 'Create a workflow in step 3 and matching conditions appear here.'),
          h('div', { class: 'hint' }, team.mode === 'team'
            ? 'Agent team mode: teammates build, and the run uses only a check-only workflow to gate each requirement.'
            : 'Subagent mode: each requirement runs through the main workflow, then the other workflows run.')),
        h('h3', {}, 'Writing a good condition'),
        h('ul', { class: 'steps-list hint' },
          h('li', {}, 'A separate small model judges it. It reads only the conversation and runs nothing itself, so the evidence the condition asks for must appear in the conversation.'),
          h('li', {}, 'It judges the words literally; explanations in chat do not count. Write the condition as precisely as a contract.'),
          h('li', {}, 'Name commands and results, such as "the npm test output shows 0 failed", rather than "good quality".')),
        h('div', { class: 'hint' }, 'The full run command is in step 6, Preview & run.')))
  }

  // Conditions that match what the run command will actually do (see G.runPlan).
  function goalSuggestions() {
    const plan = G.runPlan(team)
    const out = []
    if (plan.mode === 'team') {
      const gate = plan.workflowsUsed[0]
      if (gate) out.push({ label: `/${gate} passes for each must requirement`, text: `For each "must" requirement in CLAUDE.md, a /${gate} run with that requirement id as the argument returned status "pass" with its output shown.` })
    } else {
      if (plan.mainWorkflow) out.push({ label: `/${plan.mainWorkflow} passes for each must requirement`, text: `For each "must" requirement in CLAUDE.md, a /${plan.mainWorkflow} run with that requirement returned status "pass" with its output shown.` })
      for (const f of plan.followUps) out.push({ label: `then /${f} passes`, text: `After those, a /${f} run returned status "pass" with its output shown.` })
    }
    return out
  }

  // ===== 6. Preview & run =====
  function runView() {
    const v = G.validate(team)
    const { files } = G.generate(team)
    const plan = G.runPlan(team)
    if (!files.some(f => f.path === ui.file)) ui.file = 'CLAUDE.md'
    const cur = files.find(f => f.path === ui.file)
    const note = {
      'claude-block': 'Only the part of CLAUDE.md between the team-builder markers is replaced; your own text outside them is kept.',
      agent: 'If a file with this name exists and was not generated by Team Builder, you are asked before it is overwritten.',
      workflow: 'Run it as /name after restarting Claude Code.',
      skill: 'A project skill; commit it so everyone on the project can use it.',
      settings: 'Merged with your existing settings.local.json: allow and deny rules are combined, env values added.',
      team: 'The saved team, including which steps are drafted and submitted. The builder loads it next time.',
    }[cur.kind]
    const icon = { done: '✓', saved: '○', changed: '•', todo: '○' }
    const word = { done: 'submitted', saved: 'draft saved', changed: 'changed since submitted', todo: 'not started' }
    const hasWorkflows = team.workflows.length > 0
    const cmd = plan.goal || plan.prompt

    return h('div', {},
      h('div', { class: 'two-col', style: 'margin-bottom:16px' },
        h('div', { class: 'panel panel-pad' },
          h('h2', {}, 'Progress'),
          h('ul', { class: 'progress-list' }, STEP_IDS.slice(0, 5).map((id, i) => {
            const st = stepStatus(id)
            const n = v.forStep(id).errors.length
            return h('li', { class: 'p-' + (n ? 'err' : st) },
              h('span', { class: 'p-icon' }, n ? '✕' : icon[st]),
              h('button', { type: 'button', class: 'link', onclick: () => { ui.tab = id; render() } }, `${i + 1}. ${STEP_TITLE[id]}`),
              h('span', { class: 'p-word' }, n ? `${n} error${n > 1 ? 's' : ''}` : word[st]))
          })),
          h('h3', {}, 'Checks'),
          h('ul', { class: 'msgs' },
            v.errors.map(e => h('li', { class: 'err' }, '✕ ' + e)),
            v.warnings.map(w => h('li', { class: 'warn' }, '! ' + w)),
            !v.errors.length && !v.warnings.length ? h('li', { class: 'ok' }, '✓ No problems found') : null)),
        h('div', { class: 'panel panel-pad run-panel' },
          h('h2', {}, 'Run the work'),
          h('ol', { class: 'steps-list' },
            h('li', {}, 'Press ', h('b', {}, 'Submit all ✓'), ' below to write every file into the project.'),
            h('li', {}, 'Go back to this project\'s ', h('b', {}, 'main Claude session'), ' (the claude session in your terminal), type ', h('code', {}, '/exit'), ', then start ', h('code', {}, 'claude'), ' again. New agents, workflows and skills load at startup', team.mode === 'team' ? ', and so does the agent team flag' : '', '.'),
            plan.workflowsUsed.length ? h('li', {}, 'On a Pro plan, turn on Dynamic workflows in ', h('code', {}, '/config'), ' first, or ', h('code', {}, '/' + plan.workflowsUsed[0]), ' will not run.') : null,
            h('li', {}, 'Paste the command below and press Enter.', plan.goal ? ' It is a /goal: Claude starts on the plan right away, and after each turn a separate model checks the done condition; it stops only when the condition is met.' : ' Once you write a goal condition in step 5, this becomes a /goal command and Claude keeps working until the condition is met.')),
          h('div', { class: 'goal-cmd' },
            h('pre', { class: 'code run-cmd' }, cmd),
            h('button', { type: 'button', class: 'primary', onclick: () => copy(cmd, 'Run command copied') }, 'Copy')),
          plan.goalMentionsUnused.length ? h('p', { class: 'hint warn-box' }, `⚠ The goal condition mentions ${plan.goalMentionsUnused.map(n => '/' + n).join(', ')}, but the ${plan.mode === 'team' ? 'agent team run command' : 'run command'} never uses it, so the condition can never be met. In step 5, press "Use the recommended condition".`) : null,
          plan.goalTooLong ? h('p', { class: 'hint', style: 'color:var(--err)' }, `This command is ${plan.goal.length} characters, over the 4,000-character limit for /goal. Shorten the goal condition or the requirement titles.`) : null,
          plan.goal ? h('details', { class: 'preview' }, h('summary', {}, 'Plain prompt without /goal'),
            h('div', { class: 'goal-cmd' }, h('pre', { class: 'code' }, plan.prompt),
              h('button', { type: 'button', onclick: () => copy(plan.prompt, 'Prompt copied') }, 'Copy'))) : null,
          plan.mode === 'team'
            ? h('p', { class: 'hint' }, 'Agent team mode: the lead creates the teammates and puts each must requirement on the shared task list; teammates that can edit files build, read-only teammates review',
              plan.workflowsUsed.length ? `, and /${plan.workflowsUsed[0]} gates each requirement, sending failures back for fixes` : '',
              plan.workflowsSkipped.length ? `. Workflows with build steps, such as ${plan.workflowsSkipped.map(n => '/' + n).join(', ')}, are not used in team mode, so they do not duplicate the teammates\' work` : '', '.')
            : h('p', { class: 'hint' }, 'Subagent mode: the command takes the must requirements one at a time in the order of the Requirements page', plan.mainWorkflow ? `, running each through /${plan.mainWorkflow}` : '', plan.followUps.length ? `, then runs ${plan.followUps.map(n => '/' + n).join(', ')}` : '', '.'),
          h('div', { style: 'margin-top:8px' }, h('button', { type: 'button', class: 'small', onclick: downloadJson }, 'Download team.json backup')))),
      h('div', { class: 'file-layout' },
        h('div', { class: 'panel panel-pad file-list' },
          h('h2', {}, `${files.length} files to generate`),
          h('div', { class: 'list' }, files.map(f => h('button', { type: 'button', class: f.path === ui.file ? 'on' : '', onclick: () => { ui.file = f.path; hard() } },
            f.path, h('span', { class: 'tag' }, f.kind === 'claude-block' || f.kind === 'settings' ? 'merged' : ''))))),
        h('div', { class: 'panel panel-pad' },
          h('h2', { class: 'mono' }, cur.path),
          h('p', { class: 'hint', style: 'margin-top:0' }, note),
          h('pre', { class: 'code', style: 'max-height:none' }, cur.content))))
  }

  // ---------- helpers ----------
  function copy(textValue, msg) {
    const done = () => toast(msg)
    if (navigator.clipboard && navigator.clipboard.writeText) navigator.clipboard.writeText(textValue).then(done, () => fallback())
    else fallback()
    function fallback() {
      const t = h('textarea', { value: textValue, style: 'position:fixed;opacity:0' })
      document.body.append(t)
      t.select()
      try { document.execCommand('copy'); done() } catch (e) { toast('Copy failed; select the text and copy it yourself') }
      t.remove()
    }
  }

  function downloadJson() {
    const blob = new Blob([JSON.stringify(G.normalize(team), null, 2) + '\n'], { type: 'application/json' })
    const a = h('a', { href: URL.createObjectURL(blob), download: 'team.json' })
    document.body.append(a)
    a.click()
    setTimeout(() => { URL.revokeObjectURL(a.href); a.remove() }, 500)
    toast('Downloaded team.json')
  }

  function drawProject() {
    const el = $('#project')
    if (!API) { el.className = 'project-badge off'; el.textContent = 'Offline (cannot save)'; return }
    el.className = 'project-badge' + (connected ? '' : ' off')
    el.title = project ? project.path : ''
    el.textContent = connected ? `Project: ${project ? project.name : '…'}` : 'Disconnected: run /team-builder:build-team again'
  }

  // ---------- boot ----------
  const presetSel = $('#preset')
  for (const p of P.list) presetSel.append(h('option', { value: p.id }, p.label))
  $('#load-preset').addEventListener('click', () => {
    const p = P.list.find(x => x.id === presetSel.value)
    if (!confirm(`Loading "${p.label}" replaces everything on this page. Files already in the project stay as they are until you submit again. Continue?`)) return
    const keep = team.builder
    team = P.get(p.id)
    if (keep) team.builder = keep
    ui.selected = 'lead'; ui.wf = 0; ui.skill = 0
    hard()
    toast(`Loaded ${p.label}`)
  })
  for (const b of document.querySelectorAll('#tabs button')) b.addEventListener('click', () => { ui.tab = b.dataset.tab; render() })

  loadTeam().catch(e => {
    connected = false
    toast('Could not reach the local server: ' + e.message)
    const d = loadDraft()
    return d ? G.normalize(d.team) : P.get('software')
  }).then(t => {
    team = t
    drawProject()
    render()
    save()
    if (openedWith) toast(openedWith)
    if (API) setInterval(() => {
      api('/api/ping').then(() => { if (!connected) { connected = true; drawProject(); soft() } })
        .catch(() => { if (connected) { connected = false; drawProject(); soft() } })
    }, 60 * 1000)
  })
})()
