# team.json format (team-builder/v1)

Use this when drafting a team from the user's description. The page and `apply.js` validate the same rules; run `node "${CLAUDE_PLUGIN_ROOT}/scripts/apply.js" <file> --dry-run --project /tmp` to check a draft without touching the project (it reports errors before planning).

```jsonc
{
  "schema": "team-builder/v1",
  "project": {
    "name": "Logistics dashboard",
    "summary": "One paragraph: what is being built and for whom.",
    "stack": "React + Vite, Node + Express",
    "requirements": [
      { "id": "R1", "title": "Shipments table", "priority": "must",   // must | should | could
        "detail": "Plain description.", "acceptance": ["One testable line per item"] }
    ],
    "done": ["What done means, one line each"],
    "rules": ["Rules every role follows"]
  },
  "lead": { "title": "Lead", "rules": ["Rules for the main session, e.g. run /verify-change after code changes"] },
  "mode": "subagents",                       // or "team"
  "roles": [
    {
      "id": "implementer",                   // lowercase letters, digits, hyphens; becomes .claude/agents/<id>.md
      "title": "Implementer",
      "description": "When Claude should delegate to this role. Most important field.",
      "summary": "One sentence: You build the feature the lead assigns.",
      "reportsTo": "lead",                   // "lead" or another role id; at most 3 levels below the lead
      "model": "sonnet",                     // inherit | sonnet | opus | haiku | fable
      "tools": ["Read", "Write", "Edit", "Bash", "Glob", "Grep"],
      "permissionMode": "",                  // optional: default | acceptEdits | plan | auto | dontAsk | bypassPermissions
      "duties": ["How to work, one step per line"],
      "done": ["Done criteria"],
      "returns": ["What to hand back"],
      "talksTo": ["code-reviewer"],          // team mode only, peers that also report to the lead
      "skills": ["data-conventions"],        // skills preloaded into this role
      "color": "",                           // optional: red blue green yellow purple orange pink cyan
      "maxTurns": 0                          // optional, 0 = no limit
    }
  ],
  "workflows": [
    {
      "name": "ship-change",                 // becomes /ship-change
      "description": "What it does.",
      "whenToUse": "Run /ship-change <one change>.",
      "requireArgs": true,                   // false: runs without args using defaultRequest
      "defaultRequest": "",
      "steps": [
        { "title": "Implement", "role": "implementer", "kind": "task",  "parallel": false, "prompt": "What this step does." },
        { "title": "Review",    "role": "code-reviewer", "kind": "check", "parallel": false, "prompt": "What to check." },
        { "title": "Verify",    "role": "verification",  "kind": "check", "parallel": true,  "prompt": "Run tests and lint." }
      ],
      "fix": { "role": "debugging", "maxRounds": 3 }   // or null: checks run once, no fixing
    }
  ],
  "skills": [ { "name": "data-conventions", "description": "When to use it.", "body": "Markdown instructions." } ],
  "permissions": { "allow": ["Bash(npm test:*)"], "deny": ["Edit(data/raw/**)"] },
  "goal": { "condition": "Literal condition for /goal, naming the evidence that must appear in the conversation." }
}
```

## Rules the generator applies

- `tools` may contain Read, Write, Edit, Glob, Grep, Bash, WebSearch, WebFetch, NotebookEdit. `Agent` is added automatically to any role that has reports and removed from roles that have none. A role with reports is told to use only those reports.
- In team mode, roles with `reportsTo: "lead"` are teammates; everything below them is a subagent. Team mode also sets `CLAUDE_CODE_EXPERIMENTAL_AGENT_TEAMS=1` in `.claude/settings.local.json`.
- Workflow steps: `task` steps return `{summary, files}`; `check` steps return `{pass, issues}` and must not edit files, so give check roles no Write or Edit. A step with `parallel: true` runs together with the step before it when both are the same kind. The first check step and every step after it form the check section, which re-runs each round; when any check fails, `fix.role` fixes and the section runs again, up to `maxRounds` checks in total.
- Prefer roles without write tools for review and checking, and a cheaper model (haiku) for mechanical checks.
