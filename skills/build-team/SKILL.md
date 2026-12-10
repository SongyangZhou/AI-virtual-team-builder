---
name: build-team
description: Design a virtual team of Claude Code agents for this project in a visual web page that saves straight into the project - an org chart of roles with their duties, tools and permissions, how they interact (subagents or agent team), requirements, workflows, skills and a /goal, then a ready-to-paste command to run the work. Use when the user wants to create, set up, redesign or visualize an agent team, virtual team, subagent roster or team workflow, for example "创建虚拟团队", "帮我搭一个开发团队", "set up a team of agents for this project".
---

# Build a team

The Team Builder is a web page served by a small local server for this project. The user designs the team in six steps; each step has **Save draft** (store progress in `.claude/team.json` only) and **Submit step ✓** (write that step's files into the project, tick the step and move to the next) buttons. Step 6 shows a preview and the command to run the work.

## 1. Check the project folder

The project is the current working directory. If it is inside a git repository, it should be the repository root (`git rev-parse --show-toplevel`); if not, ask which folder the team is for.

If the user only named a kind of team that a preset covers (a software development team, a data analysis team, or the street-soccer game example), do not draft anything: open the page and tell them to pick that preset under **Preset** and press **Load preset**, then adjust it. The page starts with the software development preset.

If the user described the team in words (roles, who reports to whom, what each does), draft it first following [team-schema.md](team-schema.md) and write it to `.claude/team.json` in the project, but only if that file does not exist yet; if it exists, ask before replacing it. The page loads `.claude/team.json` when it opens. Keep the draft to what the user asked for.

## 2. Open the page

```bash
node "${CLAUDE_PLUGIN_ROOT}/scripts/open.js"
```

The script starts (or reuses) a server for this folder on `127.0.0.1`, opens the page in the default browser and prints its URL. The server stops on its own 30 minutes after the page is closed. If no browser opens (a remote machine, for example), run it with `--print` and give the user the URL.

## 3. Tell the user what to do next

Reply in the user's language, briefly:

1. Work through the six tabs. Click a role to edit it; drag a role onto another to change who it reports to; hover a role and press **+** to add a report.
2. At the bottom of each step, **Save draft** stores progress without generating files, and **Submit step ✓** writes that step's files into the project, ticks the step and moves to the next one. Hand-written files are never overwritten without asking. New roles start from a template (architect, implementer, reviewer, data analyst, researcher and more) with tools that fit the job.
3. Step 6, **Preview & run**, shows every generated file and a command to copy. To run the work: come back to this Claude session, type `/exit`, start `claude` again in the project so the new agents, workflows and skills load, and paste the command.

Do not wait or poll for the user. End the turn after the instructions.

## Concepts to explain if asked

- **Subagents mode**: the lead (the main Claude Code session) delegates to roles; each returns only a summary to whoever spawned it. Roles cannot talk to each other. Most reliable.
- **Agent team mode** (the default): roles that report directly to the lead become teammates, independent sessions that share a task list and can message each other. Their own reports stay subagents. Experimental: needs `CLAUDE_CODE_EXPERIMENTAL_AGENT_TEAMS=1` (the page writes it) and an interactive session.
- **Tools are hard limits**: a reviewer without Write and Edit cannot fix code, which is more reliable than telling it not to.
- **Workflows** are scripts, so no step can be skipped. Task steps do work; check steps return pass or fail; failed checks go to a fix role and are re-run up to a set number of rounds. On a Pro plan, turn on Dynamic workflows in `/config`.
- **/goal** starts working immediately, with the condition as the directive, and keeps going until a separate model judges the condition met from the conversation. That is why step 6 puts the work plan and the done condition in one `/goal` command.
