const test = require('node:test')
const assert = require('node:assert')
const G = require('../lib/generate.js')
const P = require('../app/presets.js')

// Run a generated workflow script with a fake runtime.
async function runWorkflow(src, { args, checkResults = () => true } = {}) {
  const calls = []
  const phases = []
  const body = src.replace('export const meta =', 'const meta =')
  const AsyncFunction = Object.getPrototypeOf(async function () {}).constructor
  const fn = new AsyncFunction('agent', 'parallel', 'pipeline', 'phase', 'log', 'args', body)
  const agent = async (prompt, opts) => {
    calls.push({ prompt, ...opts })
    if (opts.schema.required.includes('pass')) {
      const pass = checkResults(opts, calls)
      return { pass, issues: pass ? [] : [`${opts.agentType} found a problem`] }
    }
    return { summary: `${opts.agentType} did ${opts.label}`, files: [`src/${opts.agentType}.js`] }
  }
  const parallel = async thunks => Promise.all(thunks.map(t => t()))
  const result = await fn(agent, parallel, null, p => phases.push(p), () => {}, args)
  return { result, calls, phases }
}

for (const preset of P.list) {
  test(`preset ${preset.id} validates with no errors`, () => {
    const v = G.validate(preset.team)
    assert.deepStrictEqual(v.errors, [])
  })
  test(`preset ${preset.id} generates the expected files`, () => {
    const { files } = G.generate(preset.team)
    const paths = files.map(f => f.path)
    assert.ok(paths.includes('CLAUDE.md'))
    for (const r of preset.team.roles) assert.ok(paths.includes(`.claude/agents/${r.id}.md`))
    for (const w of preset.team.workflows) assert.ok(paths.includes(`.claude/workflows/${w.name}.js`))
  })
}

test('software: implementer gets Agent tool because test-writer reports to it', () => {
  const { files } = G.generate(P.get('software'))
  const impl = files.find(f => f.path.endsWith('implementer.md')).content
  assert.match(impl, /^tools: .*Agent/m)
  assert.match(impl, /Only use these subagents: `test-writer`/)
  const tw = files.find(f => f.path.endsWith('test-writer.md')).content
  assert.doesNotMatch(tw, /^tools: .*Agent/m)
})

test('software: code-reviewer has no write tools and is told so', () => {
  const { files } = G.generate(P.get('software'))
  const r = files.find(f => f.path.endsWith('code-reviewer.md')).content
  assert.match(r, /^tools: Read, Glob, Grep, Agent$/m)
  assert.match(r, /You cannot edit files/)
})

test('ship-change passes in one round when checks pass', async () => {
  const { files } = G.generate(P.get('software'))
  const src = files.find(f => f.path.endsWith('ship-change.js')).content
  const { result, calls } = await runWorkflow(src, { args: 'Add a sort control' })
  assert.strictEqual(result.status, 'pass')
  assert.strictEqual(result.rounds, 1)
  assert.deepStrictEqual(calls.map(c => c.agentType), ['implementer', 'test-writer', 'code-reviewer', 'verification'])
})

test('ship-change runs the fix loop and passes in round 2', async () => {
  const { files } = G.generate(P.get('software'))
  const src = files.find(f => f.path.endsWith('ship-change.js')).content
  const { result, calls } = await runWorkflow(src, {
    args: 'Add a sort control',
    checkResults: opts => !(opts.agentType === 'verification' && opts.label.endsWith('r1')),
  })
  assert.strictEqual(result.status, 'pass')
  assert.strictEqual(result.rounds, 2)
  const fix = calls.find(c => c.agentType === 'debugging')
  assert.ok(fix, 'debugging was called')
  assert.match(fix.prompt, /verification found a problem/)
})

test('ship-change stops at maxRounds and reports failure', async () => {
  const { files } = G.generate(P.get('software'))
  const src = files.find(f => f.path.endsWith('ship-change.js')).content
  const { result, calls } = await runWorkflow(src, { args: 'x', checkResults: () => false })
  assert.strictEqual(result.status, 'fail')
  assert.strictEqual(result.rounds, 3)
  assert.strictEqual(calls.filter(c => c.agentType === 'debugging').length, 2)
  assert.strictEqual(result.failedChecks.length, 2)
})

test('ship-change requires args', async () => {
  const { files } = G.generate(P.get('software'))
  const src = files.find(f => f.path.endsWith('ship-change.js')).content
  await assert.rejects(runWorkflow(src, { args: undefined }), /pass the request as args/)
})

test('verify-change runs without args and does not fix', async () => {
  const { files } = G.generate(P.get('software'))
  const src = files.find(f => f.path.endsWith('verify-change.js')).content
  const { result, calls } = await runWorkflow(src, { args: undefined, checkResults: () => false })
  assert.strictEqual(result.status, 'fail')
  assert.strictEqual(result.rounds, 1)
  assert.match(calls[0].prompt, /the changes on the current branch/)
})

test('data: three parallel checks run together and analyst fixes', async () => {
  const { files } = G.generate(P.get('data'))
  const src = files.find(f => f.path.endsWith('analyze-question.js')).content
  assert.match(src, /checks\.push\(\.\.\.\(await parallel\(\[/)
  const { result, calls } = await runWorkflow(src, {
    args: 'Why did churn rise?',
    checkResults: opts => !(opts.agentType === 'reproducer' && opts.label.endsWith('r1')),
  })
  assert.strictEqual(result.status, 'pass')
  assert.strictEqual(calls.filter(c => c.agentType === 'analyst').length, 2)
})

test('meta block is a plain literal and phases match phase() titles', () => {
  for (const preset of P.list) {
    const { files } = G.generate(preset.team)
    for (const f of files.filter(x => x.kind === 'workflow')) {
      const meta = f.content.slice(0, f.content.indexOf('\n}\n') + 2)
      assert.doesNotMatch(meta, /\$\{|\.\.\./)
      const titles = [...meta.matchAll(/title: ("[^"]*")/g)].map(m => JSON.parse(m[1]))
      const used = [...f.content.matchAll(/phase\(("[^"]*"|'[^']*')\)/g)].map(m => m[1].slice(1, -1))
      for (const u of used) assert.ok(titles.includes(u), `${f.path}: phase ${u} not in meta`)
    }
  }
})

test('validation catches bad ids, cycles, depth and unknown roles', () => {
  const t = P.get('blank')
  t.roles = [
    { id: 'a', title: 'A', reportsTo: 'lead', tools: [] },
    { id: 'b', title: 'B', reportsTo: 'a', tools: [] },
    { id: 'c', title: 'C', reportsTo: 'b', tools: [] },
    { id: 'd', title: 'D', reportsTo: 'c', tools: [] },
    { id: 'x', title: 'X', reportsTo: 'y', tools: [] },
    { id: 'y', title: 'Y', reportsTo: 'x', tools: [] },
    { id: 'Bad Id', title: 'Bad', reportsTo: 'lead', tools: [] },
  ]
  t.workflows = [{ name: 'w', steps: [{ title: 'S', role: 'ghost', kind: 'task' }] }]
  const { errors } = G.validate(t)
  assert.ok(errors.some(e => e.includes('level 4')), 'depth')
  assert.ok(errors.some(e => e.includes('loop')), 'cycle')
  assert.ok(errors.some(e => e.includes('lowercase')), 'slug')
  assert.ok(errors.some(e => e.includes('ghost')), 'unknown role')
})

test('CLAUDE.md merge keeps text outside markers', () => {
  const block = `${G.MARK_START}\nnew\n${G.MARK_END}`
  const merged = G.mergeClaudeMd(`# Mine\n\n${G.MARK_START}\nold\n${G.MARK_END}\n\nfooter\n`, block)
  assert.strictEqual(merged, `# Mine\n\n${block}\n\nfooter\n`)
  assert.strictEqual(G.mergeClaudeMd('# Mine\n', block), `# Mine\n\n${block}\n`)
})

test('settings merge unions allow rules and sets the team flag only in team mode', () => {
  const t = P.get('software')
  t.mode = 'subagents'
  const s1 = G.mergeSettings({ permissions: { allow: ['Read', 'Edit'] }, env: { FOO: '1' } }, G.settingsPatch(t))
  assert.ok(s1.permissions.allow.includes('Read') && s1.permissions.allow.includes('Bash(npm test:*)'))
  assert.strictEqual(s1.permissions.allow.filter(x => x === 'Edit').length, 1)
  assert.strictEqual(s1.env.CLAUDE_CODE_EXPERIMENTAL_AGENT_TEAMS, undefined)
  t.mode = 'team'
  const s2 = G.mergeSettings(null, G.settingsPatch(t))
  assert.strictEqual(s2.env.CLAUDE_CODE_EXPERIMENTAL_AGENT_TEAMS, '1')
})

test('user text with quotes and backticks cannot break the workflow script', async () => {
  const t = P.get('software')
  t.workflows[0].steps[0].prompt = 'Use `x` and "y" and ${process.exit(1)} and \\n'
  t.workflows[0].description = 'Has "quotes"'
  const { files } = G.generate(t)
  const src = files.find(f => f.path.endsWith('ship-change.js')).content
  const { calls } = await runWorkflow(src, { args: 'z' })
  assert.match(calls[0].prompt, /\$\{process\.exit\(1\)\}/)
})

test('all presets default to agent team mode and have a goal that matches the run plan', () => {
  for (const p of P.list) {
    assert.strictEqual(p.team.mode, 'team', p.id)
    const r = G.runPlan(p.team)
    assert.deepStrictEqual(r.goalMentionsUnused, [], p.id)
    assert.ok(!r.goalTooLong, p.id)
  }
})

test('team-mode run plan uses the check-only gate and never /ship-change', () => {
  const r = G.runPlan(P.get('street-kick'))
  assert.strictEqual(r.mode, 'team')
  assert.deepStrictEqual(r.workflowsUsed, ['verify-change'])
  assert.deepStrictEqual(r.workflowsSkipped, ['ship-change'])
  assert.match(r.prompt, /Create an agent team/)
  assert.match(r.prompt, /R4 Computer opponent/)
  assert.match(r.prompt, /Do not run \/ship-change/)
  assert.doesNotMatch(r.prompt, /run \/ship-change with/)
  assert.ok(r.goal.startsWith('/goal '))
})

test('subagent-mode run plan is unchanged and flags a goal that names an unused workflow', () => {
  const t = P.get('street-kick')
  t.mode = 'subagents'
  const r = G.runPlan(t)
  assert.match(r.prompt, /run \/ship-change with the requirement id/)
  assert.deepStrictEqual(r.goalMentionsUnused, [])
  const t2 = P.get('street-kick')
  t2.goal.condition = 'For each of R1 to R4, a /ship-change run returned status "pass".'
  assert.deepStrictEqual(G.runPlan(t2).goalMentionsUnused, ['ship-change'])
})

test('allTools omits the tools line, says so, and warns when used as a checker', () => {
  const t = P.get('software')
  const rev = t.roles.find(r => r.id === 'code-reviewer')
  rev.allTools = true
  const { files } = G.generate(t)
  const md = files.find(f => f.path.endsWith('code-reviewer.md')).content
  assert.doesNotMatch(md, /^tools:/m)
  assert.match(md, /any tool available in this session/)
  assert.doesNotMatch(md, /You cannot edit files/)
  assert.ok(G.validate(t).warnings.some(w => w.includes('every tool')))
  const impl = files.find(f => f.path.endsWith('implementer.md')).content
  assert.match(impl, /^tools: /m)
})

test('multi-line job description goes at the top of the agent file', () => {
  const t = P.get('software')
  t.roles[0].summary = 'Line one of the job.\nLine two of the job.'
  const md = G.generate(t).files.find(f => f.path.endsWith('implementer.md')).content
  assert.match(md, /# Implementer \(L1\)\n\nLine one of the job.\nLine two of the job.\n\nYou report to the L0 lead./)
})

test('role templates are complete and valid as roles', () => {
  assert.strictEqual(P.templates.length, 17)
  const t = P.get('blank')
  t.roles = P.templates.map((x, i) => ({ ...P.template(i), id: `${P.template(i).id}-${i}`, reportsTo: 'lead' }))
  const v = G.validate(t)
  assert.deepStrictEqual(v.errors, [])
  for (const x of P.templates) {
    if (/review|validator|Verification|Reproducer/i.test(x.label)) assert.ok(!x.role.tools.some(k => G.WRITE_TOOLS.includes(k)), x.label)
  }
})
