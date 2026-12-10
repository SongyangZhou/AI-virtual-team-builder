# Team Builder

A Claude Code plugin for designing a team of AI agents in a visual web page and turning it into the files Claude Code runs on.

Say "create a virtual team for this project" in Claude Code (or 创建虚拟团队) and a builder opens in your browser. Lay out the team as an org chart, give each role its duties, tools and permissions, write the requirements, design the workflows that check the work, and set a done condition. Each step writes its files straight into your project. The last step hands you one command that starts the whole team.

![The Team step: an org chart of roles with the role editor open](docs/images/01-team.png)

**[Read the manual](docs/MANUAL.md)** for a step-by-step guide to every screen.

## Features

| | |
|---|---|
| **Org chart editor** | Click a role to edit it, drag a role onto another to change who it reports to, hover and press **+** to add a report. Nesting is checked against Claude Code's limit of three subagent levels. |
| **Agent team or subagents** | Agent team mode (the default) makes the lead's direct reports teammates that share a task list and message each other. Subagent mode hands each role a task and gets a summary back. |
| **Role editor** | Name, when to delegate, job description, model, permission mode, tools, max turns, duties, done criteria, what to return, color, teammate messaging and preloaded skills. A live preview shows the agent file as you type. |
| **Tools as hard limits** | Each role gets only the tools its job needs. Reviewers get no Write or Edit, so they report problems instead of fixing them. An **All tools** switch lets a role use every tool in the session, MCP included. |
| **17 role templates** | Architect, implementer, test writer, code reviewer, verification, debugger, security reviewer, data engineer, data validator, analyst, visualizer, methodology reviewer, reproducer, researcher, doc writer, report writer and a blank role. |
| **Presets** | A software development team, a data analysis team, and Street Kick, a small browser soccer game used as a worked example. |
| **Requirements** | Project summary, stack, requirements with priority and acceptance criteria, what done means, and project rules, all written into `CLAUDE.md`. |
| **Workflow designer** | Build workflows as a flow chart: task steps do work, check steps return pass or fail, steps can run in parallel, and a fix role repairs failures and re-runs the checks for a set number of rounds. Saved as Claude Code dynamic workflows you run as `/name`. |
| **Skills** | Write reusable instructions and preload them into roles. |
| **Permissions and goal** | Pre-approve commands, block paths, and write a `/goal` done condition with suggestions that match how the team will actually run. |
| **Preview and run** | See every file that will be generated, the progress of each step, errors and warnings, and a ready-to-paste `/goal` command that starts the work. |
| **Safe saving** | Hand-written files are never overwritten without asking, only the Team Builder block of `CLAUDE.md` is replaced, and settings are merged. |

## Install

Requirements: Claude Code with plugin support, and Node.js 18 or later.

```bash
claude plugin marketplace add SongyangZhou/AI-virtual-team-builder
claude plugin install team-builder@team-builder
```

Restart Claude Code after installing. To update later:

```bash
claude plugin marketplace update team-builder
claude plugin update team-builder@team-builder
```

## Quick start

1. In your project folder, start `claude` and say **"create a virtual team for this project"**, or run `/team-builder:build-team`.
2. The builder opens in your browser. Pick a preset under **Preset** and press **Load preset**, or start from the default team.
3. Work through the six steps: **Team**, **Requirements**, **Workflow**, **Skills**, **Permissions & goal**, **Preview & run**. Press **Submit step** at the bottom of each one.
4. In **Preview & run**, press **Submit all**, then **Copy** the run command.
5. Back in the terminal, type `/exit`, start `claude` again so the new agents and workflows load, and paste the command.

On a Pro plan, turn on **Dynamic workflows** in `/config` before running a workflow.

![Preview & run: progress, checks and the command that starts the team](docs/images/09-preview-run.png)

## What it generates

| File | What it holds |
|---|---|
| `CLAUDE.md` | Project summary, requirements, what done means, the team and its rules, and the workflow list, inside a marked block. Your own text outside the block is kept. |
| `.claude/agents/<role>.md` | One subagent definition per role: description, tools, model, permission mode, duties, delegation rules, done criteria and what to return. |
| `.claude/workflows/<name>.js` | One dynamic workflow per workflow you design. |
| `.claude/skills/<name>/SKILL.md` | One project skill per skill you write. |
| `.claude/settings.local.json` | Your permission rules, and the agent team flag in team mode. Merged with what is already there. |
| `.claude/team.json` | The whole design, including which steps are submitted. The builder loads it next time. |

## How it works

```
Claude Code ── build-team skill ── local server (127.0.0.1, random token) ── builder page
                                          │
                                          └─ writes CLAUDE.md and .claude/ in your project
```

The `build-team` skill starts a small local server for the project and opens the page. The page sends the team design to the server, which generates the file contents itself and writes only inside the project. The page and the server share one generator, so the preview shows exactly what gets written. The server listens on 127.0.0.1 only, needs a random token for every call, and stops 30 minutes after the page is closed.

A second skill, `apply-team`, writes the files from a `team.json` without opening the page, for example from a backup or another project.

## Limits worth knowing

- **Agent teams run only in an interactive Claude Code session.** That is why the team is started by pasting a command into your terminal session. Agent teams are experimental in Claude Code and need `CLAUDE_CODE_EXPERIMENTAL_AGENT_TEAMS=1`, which the builder writes for you.
- **`/goal` cannot be stored in a file.** The builder writes the command for you to paste.
- **Automated checks do not replace a person.** Tests run without a screen, so check the result yourself at the end.

## Develop

```bash
npm test                                        # generator, workflow runtime, apply and server tests
node scripts/open.js --project /path/to/project # serve the builder for a project
node scripts/open.js --static                   # an offline page that cannot save
node scripts/apply.js team.json --project /path/to/project --dry-run
claude plugin validate .
```

| Path | Role |
|---|---|
| `skills/build-team/` | Skill that opens the builder; `team-schema.md` documents `team.json` |
| `skills/apply-team/` | Skill that writes files from a `team.json` |
| `app/` | The builder page, presets and role templates |
| `lib/generate.js` | Turns a team into files; shared by the page and the scripts |
| `scripts/server.js` | Local server the page saves through |
| `scripts/open.js` | Starts or reuses the server and opens the page |
| `scripts/apply.js` | Command-line apply with dry run, force and prune |
| `test/` | `node --test` suites |

## License

MIT
