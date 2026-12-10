# Team Builder manual

This manual walks through every screen of Team Builder, from installing the plugin to running your team. If you only want the short version, see the [Quick start](../README.md#quick-start).

## Contents

1. [Concepts](#1-concepts)
2. [Install, update and remove](#2-install-update-and-remove)
3. [Open the builder](#3-open-the-builder)
4. [The top bar and presets](#4-the-top-bar-and-presets)
5. [Saving: Save draft and Submit step](#5-saving-save-draft-and-submit-step)
6. [Step 1: Team](#6-step-1-team)
7. [Step 2: Requirements](#7-step-2-requirements)
8. [Step 3: Workflow](#8-step-3-workflow)
9. [Step 4: Skills](#9-step-4-skills)
10. [Step 5: Permissions & goal](#10-step-5-permissions--goal)
11. [Step 6: Preview & run](#11-step-6-preview--run)
12. [Run the team in Claude Code](#12-run-the-team-in-claude-code)
13. [Change a team later](#13-change-a-team-later)
14. [Apply a team.json without the page](#14-apply-a-teamjson-without-the-page)
15. [Generated files in detail](#15-generated-files-in-detail)
16. [Reference: presets and role templates](#16-reference-presets-and-role-templates)
17. [Troubleshooting](#17-troubleshooting)

---

## 1. Concepts

| Term | Meaning |
|---|---|
| **Lead** | Your main Claude Code session, level L0. It plans, assigns work, pulls results together and approves changes to the requirements. It has no agent file; its rules go into `CLAUDE.md`. |
| **Role** | A specialist the lead (or another role) can hand work to, such as an implementer or a code reviewer. Each role becomes one file in `.claude/agents/`. |
| **Subagent** | A role that receives a task, works in its own context, and returns a summary to whoever spawned it. Subagents cannot talk to each other. |
| **Teammate** | In agent team mode, a role that reports directly to the lead. Teammates are independent Claude Code sessions that share a task list and can message each other. Their own reports are still subagents. |
| **Workflow** | A script that runs a fixed sequence of steps, such as implement, test, review, verify. Because it is code, no step can be skipped. You run it as `/name`. |
| **Task step / check step** | A task step does work and returns a summary and the files it touched. A check step only inspects and returns pass or fail with a list of issues. |
| **Fix loop** | When any check fails, a fix role repairs the problems and the checks run again, up to a number of rounds you choose. |
| **Skill** | Reusable instructions in `.claude/skills/`. Claude loads one when its description fits the task, or a role can preload it. |
| **Goal** | A `/goal` command sets a done condition. Claude keeps working turn after turn, and a separate model checks the condition after each turn. It stops when the condition is met. |
| **`CLAUDE.md`** | The project instructions every Claude Code session and role reads first. |

### Agent team or subagents?

| | Agent team (default) | Subagents |
|---|---|---|
| Who talks to whom | Teammates message each other directly and share a task list | Each role reports only to whoever spawned it |
| Good for | Parallel work that needs coordination, such as a contract between frontend and backend | Simple, reliable delegation; one thing at a time |
| How the work runs | Teammates build; a check-only workflow such as `/verify-change` gates each requirement | Each requirement runs through your main workflow, such as `/ship-change` |
| Requirements | An interactive Claude Code session and the experimental flag, which the builder writes for you | None |

You can switch between them at any time on the Team step.

---

## 2. Install, update and remove

**Requirements**

- Claude Code with plugin support
- Node.js 18 or later (`node --version`)
- On a Pro plan, workflows need **Dynamic workflows** turned on in `/config`

**Install**

```bash
claude plugin marketplace add SongyangZhou/AI-virtual-team-builder
claude plugin install team-builder@team-builder
```

Restart Claude Code. Check the install with:

```bash
claude plugin details team-builder
```

You should see `Skills (2)  apply-team, build-team`.

**Update**

```bash
claude plugin marketplace update team-builder
claude plugin update team-builder@team-builder
```

If the builder page is open, close it and stop its local server first, so the next page you open is served by the new version:

```bash
pkill -f "team-builder/scripts/server.js"
```

**Remove**

```bash
claude plugin uninstall team-builder@team-builder
claude plugin marketplace remove team-builder
```

Removing the plugin does not touch files it already generated in your projects.

---

## 3. Open the builder

1. Open a terminal in your project's root folder and start `claude`.
2. Ask in your own words, for example **"create a virtual team for this project"**, **"set up a team of agents"** or **"创建虚拟团队"**. You can also run `/team-builder:build-team` directly.
3. Claude runs a small script that starts a local server for this folder and opens the builder in your default browser. It prints the address, which looks like `http://127.0.0.1:4767/?t=...`.

What to expect:

- The top right of the page shows **Project: your-folder-name**. Every save goes into that folder.
- If the project already has `.claude/team.json`, the page opens with that team. Otherwise it starts with the software development preset.
- If you described a team in words first (roles, who reports to whom, what each does), Claude drafts `.claude/team.json` from your description and the page opens with the draft.
- If you closed the tab without saving, the page restores your unsaved edits the next time you open it in the same browser.
- Opening the builder again for the same project reuses the server that is already running.
- The server stops by itself 30 minutes after the page is closed.

---

## 4. The top bar and presets

- **Preset** and **Load preset** replace everything on the page with a ready-made team. Files already in your project are not touched until you submit again.
- **Project** shows which folder the page saves into. It turns red with **Disconnected** if the local server stopped; see [Troubleshooting](#17-troubleshooting).

The six tabs below the top bar are the six steps. A green **✓** means the step is submitted; an orange **•** means you changed it after submitting. The last tab also shows the number of errors or notes across the whole team.

---

## 5. Saving: Save draft and Submit step

Every step has a bar at the bottom with two buttons.

| Button | What it does |
|---|---|
| **Save draft** | Stores the whole design and your progress in `.claude/team.json`. No agent, workflow or `CLAUDE.md` files are generated and the step is not ticked. Use it to keep unfinished work, or to pick it up in another browser or on another day. |
| **Submit step ✓** | Generates this step's files into the project, ticks the step, and moves you to the next step. Blocked if the step has errors; the bar lists them. |

On the last step the buttons are **Save draft** and **Submit all ✓**, which generates every file.

The status line on the left of the bar says where the step stands: **Not submitted**, **Draft saved 14:02, not submitted**, **Submitted ✓ 14:05**, or **Changed, not submitted**. After a submit, **Files from the last submit** lists each file and whether it was created, updated, unchanged, skipped or deleted.

### Which files each step writes

| Step | Files |
|---|---|
| 1 Team | `.claude/agents/*.md`, the `CLAUDE.md` block, `.claude/settings.local.json` (agent team flag) |
| 2 Requirements | The `CLAUDE.md` block |
| 3 Workflow | `.claude/workflows/*.js`, the `CLAUDE.md` block (workflow list) |
| 4 Skills | `.claude/skills/*/SKILL.md`, `.claude/agents/*.md` (preloaded skills) |
| 5 Permissions & goal | `.claude/settings.local.json` |
| 6 Preview & run | Everything |

Every submit and every draft also writes `.claude/team.json`.

### When a file already exists

![The check before saving: a hand-written file is skipped unless ticked](images/10-conflict.png)

Before writing, the builder checks your project. If it finds:

- **A file that exists and was not generated by Team Builder**, for example an agent you wrote by hand, it asks first. The file is skipped unless you tick it, and a ticked file is overwritten.
- **A file Team Builder generated earlier for a role, workflow or skill you have since removed**, it lists it. The file is kept unless you tick it, and a ticked file is deleted.

Press **Continue** to save with your choices, or **Cancel** to write nothing.

Generated files end with a line containing `generated by team-builder`; that is how the builder tells its own files from yours. In `CLAUDE.md`, only the part between `<!-- team-builder:start -->` and `<!-- team-builder:end -->` is replaced. `.claude/settings.local.json` is merged: rules are added, nothing you wrote is removed.

---

## 6. Step 1: Team

![The Team step](images/01-team.png)

### Choose how roles interact

At the top of the chart, **How roles interact** switches between **Subagents** and **Agent team**. The note below the switch explains the current mode. In the chart, a blue band and a **Teammate** label mark teammates; a green band and a **Subagent** label mark subagents.

### Work with the chart

| To | Do this |
|---|---|
| Edit a role | Click it. Its editor opens on the right. Pressing Enter on a focused role works too. |
| Edit the lead | Click the **Lead** card at the top. |
| Add a role under the lead | Press **+ Add role**, or hover the Lead card and press **+**. |
| Add a report under a role | Hover the role and press the **+** under it. |
| Change who a role reports to | Drag the role onto its new manager. You cannot drop a role onto one of its own reports. You can also use **Reports to** in the editor. |
| Delete a role | Open it and press **Delete**. Its reports move up to its manager, and workflow steps that used it ask for a new role. |

Each card shows the level (L1 to L3), the type, the model, the number of tools (or **All tools**), **read-only** when the role cannot write files, the start of its description, and in team mode the teammates it messages.

### Add a role from a template

![Role templates](images/04-templates.png)

Adding a role opens the template picker, grouped into Development, Data and General. Each template fills in the name, description, job description, model, tools, duties, done criteria and what to return, chosen for that job. Pick **Blank role** to start from read-only tools and fill in the rest yourself. If you add the same template twice, the second copy gets a suffix such as `security-reviewer-2`. Press Escape or **Cancel** to close the picker.

### The lead

Click the Lead card to edit:

- **Name** of the lead.
- **Rules for the lead**, one per line. These go into `CLAUDE.md`. Use them to fix the process, for example *"After any code change, run /verify-change before calling the work done."* A short instruction such as "fix it" can make the lead skip review, so write the process down here or in a workflow.

### The role editor

![The role editor](images/02-role-editor.png)

**Basics**

| Field | What to write |
|---|---|
| **Name** | A readable name, such as `Code reviewer`. |
| **id (file name)** | Lowercase letters, digits and hyphens, starting with a letter. It becomes `.claude/agents/<id>.md` and is how Claude refers to the role. Renaming it updates every reference: reports, teammates, workflow steps and fix roles. `lead` is reserved. |
| **When to delegate (description)** | The most important field. Claude reads it to decide when to hand work to this role. Name the kind of task, such as *"Review changed code for correctness and readability after a build task."* |
| **Job description** | What the role is responsible for and which results it owns. Several lines are fine. It opens the agent file. |

**Position**

- **Reports to**: the lead or another role. Claude Code allows subagents three levels deep, so roles can sit at L1, L2 or L3.
- **Color**: the color Claude Code uses for this role's name in the terminal. The chart card picks it up at once. The striped swatch means default.

A role with reports automatically gets the **Agent** tool and is told to delegate only to those reports.

**Model, tools and permissions**

![Model, tools and permissions](images/03-role-tools.png)

| Field | Options |
|---|---|
| **Model** | `inherit` (the session's model), `sonnet` (balanced), `opus` (most capable, for planning and review), `haiku` (fast and low cost, for mechanical checks), `fable` |
| **Permission mode** | Leave as **Not set** to follow the session. Other values: `default`, `acceptEdits`, `plan`, `auto`, `dontAsk`, `bypassPermissions`. |
| **Tools** | Tick the tools the role may use. The quick buttons set common sets: **Read-only review** (Read, Glob, Grep), **Read + run checks** (adds Bash), **Build** (Read, Write, Edit, Bash, Glob, Grep), **Research** (Read, Glob, Grep, WebSearch, WebFetch). **Agent** is managed for you. |
| **All tools** | Off by default. When on, the role inherits every tool in the session, MCP tools included, and picks what it needs. The tool boxes grey out and the agent file has no `tools:` line. Any quick button turns it off again. |
| **Max turns** | Optional cap on how many turns the role may take. Leave empty for no limit. |

A missing tool is a hard limit: a reviewer without Write and Edit cannot change code, which works far better than telling it not to. Keep **All tools** off for reviewers and checkers; the builder warns you when a check step uses a role that can edit files.

**Duties**

- **How to work**: one step per line. They become a numbered list in the agent file, after "Read CLAUDE.md first".
- **Done criteria**: how the role knows it is finished.
- **What to return**: what the role hands back. Keep it short; summaries travel back up the chain.

**Teammate messaging** (agent team mode, roles that report to the lead): tick the teammates this role should message directly, for example the implementer and the code reviewer. Subagents cannot message anyone, so the section explains that instead.

**Preloaded skills**: appears once you have skills. A preloaded skill's full text is given to the role when it starts.

At the bottom, **Generated file** shows the agent file exactly as it will be written, updating as you type.

---

## 7. Step 2: Requirements

![The Requirements step](images/05-requirements.png)

Everything here goes into `CLAUDE.md`, which every role reads before it starts.

**Project**

| Field | Example |
|---|---|
| **Name** | `Street Kick` |
| **Summary** | One paragraph: what you are building and for whom. |
| **Stack** | Languages, frameworks and the test command, such as *"Plain HTML5 canvas and JavaScript, no dependencies. Tests: node --test. No lint step."* Roles use this to know which commands to run. |
| **What done means** | One line each, such as *"node --test passes"*. |
| **Project rules** | Rules every role follows, such as *"Keep game logic in src/logic/ as pure functions"*. |

**Requirements**

Each card has an id, a title, a priority, details and acceptance criteria.

- **Priority**: `must`, `should` or `could`. The run command in step 6 builds only the `must` requirements; add the others later.
- **Acceptance criteria**: one per line, ideally something a test or a command can verify, such as *"A player touching a free ball takes possession (unit test)"*. Concrete criteria make review and `/goal` much more reliable.
- **↑ ↓** move a requirement, **✕** deletes it, **+ Insert requirement below** adds one right after it, and **+ Add requirement at the end** adds one at the end.
- Ids in the form R1, R2 and so on follow the list order automatically. A custom id such as `LOGIN-1` is kept as you wrote it.

---

## 8. Step 3: Workflow

![The Workflow step](images/06-workflow.png)

A workflow is a script that runs your process step by step. The list on the left shows your workflows; **+ New workflow** adds one.

### Workflow settings

| Field | Meaning |
|---|---|
| **Name (command)** | Lowercase with hyphens. You run it as `/name`. |
| **Description** | One line for people; it also appears in the `CLAUDE.md` workflow list. |
| **When to use** | A hint for Claude, such as *"Run /ship-change <one change to make>."* |
| **Arguments required** | When ticked, the workflow refuses to run without a request, such as `/ship-change R1 Pitch and movement`. When unticked, fill in the request to use when no arguments are given. |

### Steps

Each step card has:

- **Step name**: also used as the progress phase you see while it runs.
- **Who runs it**: the role.
- **Kind**: **Task** (green) does work and returns a summary and the files it touched. **Check** (purple) only inspects and returns pass or fail with a list of issues; it is told not to modify files.
- **Instructions**: what this step does, or what to check, with which command, and what counts as a pass.
- **Run with previous**: runs this step at the same time as the step before it, when both are the same kind. Parallel steps sit side by side in a dashed box.
- **↑ ↓ ✕** to move or delete.

Click a step to select it (orange outline). **+ Task step** and **+ Check step** insert a new step right below the selected one, select it and put the cursor in its name. With nothing selected, they add at the end.

### The check section and the fix loop

The first check step and every step after it form the **check section**, drawn in a purple frame. At the bottom of the frame:

- **When a check fails, [role] fixes it; check at most [N] rounds.** After each round, if any check failed, the fix role receives every reported issue and fixes the root cause, then the whole check section runs again. N is between 1 and 10 and counts checks, so 3 rounds means at most 2 fixes.
- Choose **nobody fixes** to run the checks once and report.

A task step placed inside the check section re-runs in every round; the builder tells you when you insert one there.

The workflow ends by returning `pass` or `fail` with the rounds used, a summary of each step, the files touched and any failed checks. Without check steps it returns `done`.

### Two patterns

| Pattern | Example | Use |
|---|---|---|
| **Build and check** | `/ship-change`: Implement → Tests → Review and Verify in parallel → Debugger fixes, up to 3 rounds | Subagent mode: one requirement at a time, nothing skipped |
| **Check only** | `/verify-change`: Verify → Review, no fixing | Agent team mode: teammates build, this workflow gates each requirement |

**Generated script** at the bottom shows the exact `.claude/workflows/<name>.js`.

---

## 9. Step 4: Skills

![The Skills step](images/07-skills.png)

A skill is a set of reusable instructions, such as a folder layout or a checklist.

| Field | Meaning |
|---|---|
| **Name** | Lowercase with hyphens. Do not reuse a workflow's name. |
| **Description (when to use)** | Claude loads the skill when this fits the task. |
| **Content (Markdown)** | The instructions themselves. |
| **Preload into these roles** | Ticked roles start with the full skill in their context. |

The data analysis preset includes a `data-conventions` skill as an example.

---

## 10. Step 5: Permissions & goal

![Permissions and goal](images/08-permissions-goal.png)

### Permissions

These rules go into `.claude/settings.local.json`, your personal settings file, which is normally not committed to git. Existing rules are kept and new ones added.

- **Allow**: actions that run without asking, one rule per line. Common rules are one click away below the box.
- **Deny**: actions that are always blocked.

| Rule | Meaning |
|---|---|
| `Edit` / `Write` | Edit or create files without asking |
| `Bash(npm test:*)` | Run `npm test` with any arguments |
| `Bash(node --test:*)` | Run `node --test` only. Narrower and safer than `Bash(node:*)`, which allows any Node script. |
| `Bash(git diff:*)` | Run `git diff` |
| `Edit(data/raw/**)` in Deny | Never edit anything under `data/raw/` |

In agent team mode the builder also writes `CLAUDE_CODE_EXPERIMENTAL_AGENT_TEAMS=1` here.

### Goal

The **Condition** is the done condition for `/goal`. A separate model checks it after every turn, and it reads only the conversation: it runs nothing itself and takes the words literally. So:

- Ask for evidence that will appear in the conversation, such as a workflow returning `status "pass"` or a test summary showing `0 failed`.
- Name requirements and commands precisely. "Every requirement is built" is too vague; the lead's own claim would satisfy it.
- Do not ask for things no one can show in the conversation, such as how the page looks in a browser. Check those yourself at the end.

**Insert** offers conditions that match how the team will run:

- Agent team mode: *"For each "must" requirement in CLAUDE.md, a /verify-change run with that requirement id as the argument returned status "pass" with its output shown."*
- Subagent mode: one condition for the main workflow and one per follow-up workflow.

**Use the recommended condition (replaces all)** puts them all in at once.

Example from the Street Kick preset:

```
For each of R1, R2, R3 and R4, a /verify-change run with that requirement id as the argument
returned status "pass" with its output shown. The last of those outputs includes the
node --test summary with 0 failed.
```

---

## 11. Step 6: Preview & run

![Preview & run](images/09-preview-run.png)

**Progress** lists steps 1 to 5 with their state. Click a step name to jump to it. **Checks** lists every error and note across the team; errors must be fixed before submitting.

**Run the work** tells you how to start the team and gives you the command.

The command is built from your design:

- **Agent team mode**: create the teammates (the lead's direct reports), put each `must` requirement on the shared task list, let teammates that can edit files build and read-only teammates review, gate each requirement with your check-only workflow and send failures back, and do not run build workflows such as `/ship-change`, so they do not duplicate the teammates' work.
- **Subagent mode**: take the `must` requirements in order and run each through your main workflow, then run the remaining workflows.

With a goal condition, the command is a single `/goal` that holds the plan and ends with **"Done when:"** and your condition. `/goal` starts working at once with this text as the instruction. **Plain prompt without /goal** gives the same plan without a done condition.

Warnings you may see:

- **The goal condition mentions /x, but the run command never uses it**: the condition can never be met. Go to step 5 and use the recommended condition.
- **Over the 4,000-character limit for /goal**: shorten the condition or the requirement titles.

At the bottom, every file that will be generated is listed; click one to see its exact content. **Download team.json backup** saves the design as a file.

---

## 12. Run the team in Claude Code

1. In **Preview & run**, press **Submit all ✓**.
2. Optional but recommended: commit the setup so you can see exactly what the team changes.

   ```bash
   git add -A
   git commit -m "Team setup from Team Builder"
   ```

3. In your Claude Code session, type `/exit`, then start `claude` again in the project. New agents, workflows and skills, and the agent team flag, load at startup.
4. Check that:
   - typing `/` lists your workflows, such as `verify-change`. If not, turn on **Dynamic workflows** in `/config`.
   - in agent team mode, `! echo $CLAUDE_CODE_EXPERIMENTAL_AGENT_TEAMS` prints `1`.
5. Paste the command from step 6 and press Enter.

**While it runs**

- In agent team mode, a panel shows the teammates and the shared task list. Teammates appear as they are created; you can watch their messages.
- Workflows show their phases as they run. `/workflows` shows progress.
- `/goal` with no argument shows turns and tokens used so far. `/goal clear` stops the goal.
- Agent teams need the interactive session; they cannot be started with `claude -p`.

**When it finishes**

- Read the final `/verify-change` (or main workflow) result.
- Check what no test can: open the app and use it.
- Commit the result.

---

## 13. Change a team later

Run `/team-builder:build-team` again in the project. The page opens with `.claude/team.json`, including which steps are submitted. Make your changes and submit the steps you changed; a step you changed after submitting shows an orange dot until you submit it again.

Edit the team in the builder rather than by hand: generated files are rewritten on the next submit. If you want a hand-written version of a role, remove the `generated by team-builder` line from its file; the builder will then skip it and ask before overwriting it.

---

## 14. Apply a team.json without the page

The `apply-team` skill writes the files from a `team.json`, for example a backup you downloaded, or a team from another project. Say **"apply this team.json"** or run `/team-builder:apply-team`. Claude finds the file, shows a dry run of every file it will create or change, and writes only after you confirm.

You can run the same script yourself:

```bash
node <plugin folder>/scripts/apply.js team.json --project /path/to/project --dry-run
```

| Option | Effect |
|---|---|
| `--project DIR` | Project to write into; defaults to the current folder |
| `--dry-run` | Show the plan and write nothing |
| `--force` | Overwrite files that exist and were not generated by Team Builder |
| `--prune` | Delete generated files for roles, workflows and skills no longer in the team |
| `--json` | Print the plan as JSON |

A team with errors writes nothing.

---

## 15. Generated files in detail

**Agent file** (`.claude/agents/code-reviewer.md`, shortened):

```markdown
---
name: code-reviewer
description: Review changed code for correctness, requirement compliance and readability, after a build task.
tools: Read, Glob, Grep, Agent
model: sonnet
---

# Code reviewer (L1)

You review code. You do not write code.

You report to the L0 lead.

## How to work

1. Read CLAUDE.md first. Follow the requirements and rules there.
2. Read every changed file
...
6. You cannot edit files. Report what you find; do not try to change code.
7. Delegate to the `verification` subagent when the task needs this: Run tests, lint and build to check a claim independently. Include its summary in your report.
8. Only use these subagents: `verification`. Do not spawn any other agent type.
9. When working as a teammate, message `implementer` (Implementer) directly about anything that affects their work, and tell the lead what you sent.
10. If the requirements block you or seem wrong, stop and report it. Do not change them yourself.

## What to return
...
<!-- generated by team-builder: edit in the builder and re-apply -->
```

**`CLAUDE.md` block**: project name and summary, stack, each requirement with priority, details and acceptance criteria, what done means, the team as a tree with each role's level, type, model, description and tools, the rules for the lead and the project, and the workflow list.

**Workflow script**: a `meta` block with the name, description, when to use and phases, followed by the steps. Task steps return `{summary, files}`; check steps return `{pass, issues}`; pass or fail is decided from these structured results, never from an agent's prose.

**`team.json`**: the full design. The format is documented in [`skills/build-team/team-schema.md`](../skills/build-team/team-schema.md).

---

## 16. Reference: presets and role templates

### Presets

| Preset | Roles | Workflows | Notes |
|---|---|---|---|
| **Software development team** | Implementer, Test writer (under Implementer), Code reviewer, Verification (under Code reviewer), Debugger | `/ship-change`, `/verify-change` | General web app setup |
| **Data analysis team** | Data engineer, Data validator, Analyst, Visualizer, Methodology reviewer, Reproducer, Report writer | `/analyze-question`, `/check-analysis`, `/write-report` | Includes the `data-conventions` skill and blocks edits to `data/raw/` |
| **Example: Street Kick soccer game** | Same roles as the software team | `/ship-change`, `/verify-change` | A browser soccer game with six requirements, R1 to R4 as `must`, and a ready goal |
| **Blank** | None | None | Start from scratch |

### Role templates

| Group | Template | Tools | Model |
|---|---|---|---|
| Development | Architect | Read-only | opus |
| | Implementer | Build | sonnet |
| | Test writer | Build | haiku |
| | Code reviewer | Read-only | sonnet |
| | Verification | Read + run | haiku |
| | Debugger | Edit + run | sonnet |
| | Security reviewer | Read-only | opus |
| Data | Data engineer | Build | sonnet |
| | Data validator | Read + run | haiku |
| | Analyst | Build + Jupyter | sonnet |
| | Visualizer | Build | haiku |
| | Methodology reviewer | Read-only | opus |
| | Reproducer | Read + run | haiku |
| General | Researcher | Read + web | sonnet |
| | Doc writer | Read + write | sonnet |
| | Report writer | Read + write | sonnet |
| | Blank role | Read-only | sonnet |

---

## 17. Troubleshooting

| Symptom | Cause and fix |
|---|---|
| The page still shows the old version after an update | An old local server is still running. Close the page, run `pkill -f "team-builder/scripts/server.js"`, and open the builder again. |
| **Disconnected** in the top bar, buttons greyed out | The local server stopped, for example after 30 minutes without the page open. Run `/team-builder:build-team` again. Your unsaved edits are still in the browser. |
| **Offline (cannot save)** in the top bar | The page was opened as a file, not through Claude. Open it with `/team-builder:build-team`. |
| No browser opens | Ask Claude for the URL; the script prints it. On a remote machine, use `node <plugin folder>/scripts/open.js --print`. |
| **Submit step** says there are errors | The bar lists them. Common ones: an id with capitals or spaces, a workflow step without a role, a role nested deeper than L3, a reporting loop. |
| A workflow is missing from the `/` list | Restart Claude Code in the project. On a Pro plan, turn on **Dynamic workflows** in `/config`. |
| Teammates are not created | Agent teams need an interactive session started with `claude`, not `claude -p`, and the flag `CLAUDE_CODE_EXPERIMENTAL_AGENT_TEAMS=1`. Restart Claude Code after submitting step 1 or 5 so the flag loads. |
| The goal never finishes | The condition asks for something the run never produces. Check the warning in step 6, use the recommended condition, and run `/goal clear` to stop the current goal. |
| Claude Code shows "API Usage Billing" instead of your plan | Run `/login` and choose your Claude subscription account. If an `ANTHROPIC_API_KEY` environment variable is set, it takes priority over the subscription. |
| My hand-written agent was not updated | Files without the `generated by team-builder` line are skipped unless you tick them in the check before saving. |
| Settings still contain old rules | Rules are only ever added to `.claude/settings.local.json`, never removed. Delete the ones you no longer want by hand. |
