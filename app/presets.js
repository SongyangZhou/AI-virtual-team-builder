/* Preset teams for the Team Builder. Same format as team.json. */
;(function (root, factory) {
  const api = factory()
  if (typeof module === 'object' && module.exports) module.exports = api
  else root.TeamPresets = api
})(typeof self !== 'undefined' ? self : this, function () {
  'use strict'

  const software = {
    schema: 'team-builder/v1',
    project: {
      name: 'My web app',
      summary: 'A full-stack web app. Replace this with one paragraph on what you are building and for whom.',
      stack: 'React + Vite frontend, Node + Express backend',
      requirements: [
        {
          id: 'R1',
          title: 'First feature',
          priority: 'must',
          detail: 'Describe the feature in plain words: who uses it and what they can do.',
          acceptance: ['A user can ...', 'The API returns ... for ...', 'Tests cover the new code'],
        },
      ],
      done: [
        'Every "must" requirement meets its acceptance criteria',
        'Backend and frontend tests pass',
        'Lint is clean',
        'A person has checked the page in a browser',
      ],
      rules: [
        'Change only the files the task needs',
        'API changes go through the lead before any code is written',
      ],
    },
    lead: {
      title: 'Lead',
      rules: [
        'After any code change, run /verify-change before calling the work done',
        'A short instruction such as "fix it" still goes through review and verification',
      ],
    },
    mode: 'team',
    roles: [
      {
        id: 'implementer',
        title: 'Implementer',
        description: 'Build or change product code when the lead assigns a build task: features, endpoints, UI components.',
        summary: 'You build the feature the lead assigns.',
        reportsTo: 'lead',
        model: 'sonnet',
        tools: ['Read', 'Write', 'Edit', 'Bash', 'Glob', 'Grep'],
        duties: [
          'Build only what the task asks for',
          'Run the checks for the part you touched before handing back',
        ],
        done: ['The feature works as described', 'Existing features still work'],
        returns: ['What changed (files touched, one line each)', 'How to verify it', 'What is still open'],
        talksTo: ['code-reviewer'],
        skills: [],
      },
      {
        id: 'test-writer',
        title: 'Test writer',
        description: 'Write tests for code the implementer just built.',
        summary: 'You write tests for new or changed code.',
        reportsTo: 'implementer',
        model: 'haiku',
        tools: ['Read', 'Write', 'Edit', 'Bash', 'Glob', 'Grep'],
        duties: ['Cover the main path, edge cases and error handling', 'Run the tests and make sure they pass'],
        done: ['New tests pass', 'Each new test would fail if the feature broke'],
        returns: ['Test files written', 'What they cover', 'Test command and result'],
        talksTo: [],
        skills: [],
      },
      {
        id: 'code-reviewer',
        title: 'Code reviewer',
        description: 'Review changed code for correctness, requirement compliance and readability, after a build task.',
        summary: 'You review code. You do not write code.',
        reportsTo: 'lead',
        model: 'sonnet',
        tools: ['Read', 'Glob', 'Grep'],
        duties: [
          'Read every changed file',
          'Check that the code does what the requirement asks, follows the rules, and is readable',
          'Label each issue: blocker, suggestion, or question for the lead',
        ],
        done: ['Every changed file was read', 'Every issue has a severity and a file and line'],
        returns: ['Verdict: approve, or blockers', 'Issues grouped by severity, with file and line'],
        talksTo: ['implementer'],
        skills: [],
      },
      {
        id: 'verification',
        title: 'Verification',
        description: 'Run tests, lint and build to check a claim independently. Reports evidence, not opinions.',
        summary: 'You run checks and report exact results.',
        reportsTo: 'code-reviewer',
        model: 'haiku',
        tools: ['Read', 'Bash', 'Glob', 'Grep'],
        duties: ['Run the commands you are asked to run', 'Quote the decisive line of every failure', 'Do not fix anything'],
        done: ['Every requested command was run'],
        returns: ['Each command with pass or fail', 'The decisive error line for each failure'],
        talksTo: [],
        skills: [],
      },
      {
        id: 'debugging',
        title: 'Debugger',
        description: 'Reproduce a failing test or bug, find the root cause, and make a focused fix.',
        summary: 'You fix bugs at the root cause.',
        reportsTo: 'lead',
        model: 'sonnet',
        tools: ['Read', 'Edit', 'Bash', 'Glob', 'Grep'],
        duties: ['Reproduce the failure first', 'Fix the cause, not the symptom', 'Run the failing check again to confirm'],
        done: ['The failure no longer reproduces', 'No other tests broke'],
        returns: ['Root cause in one sentence', 'Files changed', 'Proof: the command that now passes'],
        talksTo: [],
        skills: [],
      },
    ],
    workflows: [
      {
        name: 'ship-change',
        description: 'Implement one change, write tests, then review and verify in parallel; fix and re-check up to 3 rounds.',
        whenToUse: 'Run /ship-change <one change to make>.',
        requireArgs: true,
        steps: [
          { title: 'Implement', role: 'implementer', kind: 'task', parallel: false, prompt: 'Implement the request. Do not write tests; the next step does.' },
          { title: 'Tests', role: 'test-writer', kind: 'task', parallel: false, prompt: 'Write tests for the files the implementer changed and run them.' },
          { title: 'Review', role: 'code-reviewer', kind: 'check', parallel: false, prompt: 'Review the changed files against CLAUDE.md. Do not delegate. Only blockers fail the check.' },
          { title: 'Verify', role: 'verification', kind: 'check', parallel: true, prompt: 'Run the project test and lint commands listed in CLAUDE.md and report the results.' },
        ],
        fix: { role: 'debugging', maxRounds: 3 },
      },
      {
        name: 'verify-change',
        description: 'Quality gate only: verification runs tests and lint, the code reviewer reads the changed files. Returns pass or fail.',
        whenToUse: 'Run after a change is built, before calling it done. Optional args describe the change.',
        requireArgs: false,
        defaultRequest: 'the changes on the current branch, including uncommitted ones',
        steps: [
          { title: 'Verify', role: 'verification', kind: 'check', parallel: false, prompt: 'List the changed files with git diff --name-only and git status, then run the project tests and lint.' },
          { title: 'Review', role: 'code-reviewer', kind: 'check', parallel: false, prompt: 'Read each changed file and review it against CLAUDE.md. Do not delegate.' },
        ],
        fix: null,
      },
    ],
    skills: [],
    permissions: {
      allow: ['Edit', 'Write', 'Bash(npm test:*)', 'Bash(npm run lint:*)', 'Bash(npm run build:*)', 'Bash(git status:*)', 'Bash(git diff:*)'],
      deny: [],
    },
    goal: {
      condition:
        'For each "must" requirement in CLAUDE.md, a /verify-change run with that requirement id as the argument returned status "pass" with its output shown, and the last of those outputs shows every test passing.',
    },
  }

  const data = {
    schema: 'team-builder/v1',
    project: {
      name: 'My data analysis',
      summary: 'Answer a business question from data. Replace this with the question, who will read the answer, and what decision it supports.',
      stack: 'Python 3, pandas, matplotlib; Jupyter optional',
      requirements: [
        {
          id: 'R1',
          title: 'Main question',
          priority: 'must',
          detail: 'State the question exactly, the data sources, and the time range.',
          acceptance: [
            'The answer states the number and how it was computed',
            'Every figure in the report can be reproduced by running one script',
            'Data quality issues found are listed with how they were handled',
          ],
        },
      ],
      done: [
        'analysis/ scripts run from a clean checkout and reproduce every number',
        'report.md answers each "must" question with a chart or table',
        'The methodology reviewer approved the analysis',
      ],
      rules: [
        'Never modify files in data/raw/; write cleaned data to data/clean/',
        'Every number in the report comes from a script, not from a hand calculation',
        'State assumptions and exclusions next to the result they affect',
      ],
    },
    lead: {
      title: 'Lead analyst',
      rules: ['Run /analyze-question for each new question', 'Confirm the question and its definition of success with the person before starting'],
    },
    mode: 'team',
    roles: [
      {
        id: 'data-engineer',
        title: 'Data engineer',
        description: 'Load, clean and join raw data into analysis-ready tables.',
        summary: 'You turn raw data into clean, documented tables.',
        reportsTo: 'lead',
        model: 'sonnet',
        tools: ['Read', 'Write', 'Edit', 'Bash', 'Glob', 'Grep'],
        duties: [
          'Write cleaning steps as a script in analysis/, never by hand',
          'Record row counts before and after each step',
          'Document every column you create in data/clean/README.md',
        ],
        done: ['Clean tables are written to data/clean/', 'The cleaning script runs end to end'],
        returns: ['Tables produced with row counts', 'Data issues found and how they were handled'],
        talksTo: ['analyst'],
        skills: ['data-conventions'],
      },
      {
        id: 'data-validator',
        title: 'Data validator',
        description: 'Check a dataset for nulls, duplicates, ranges and row-count changes. Reports evidence only.',
        summary: 'You check data quality and report what you find.',
        reportsTo: 'data-engineer',
        model: 'haiku',
        tools: ['Read', 'Bash', 'Glob', 'Grep'],
        duties: ['Check nulls, duplicate keys, value ranges and date coverage', 'Compare row counts with the source', 'Do not fix anything'],
        done: ['Every table in data/clean/ was checked'],
        returns: ['Each check with pass or fail', 'Exact counts for each failure'],
        talksTo: [],
        skills: [],
      },
      {
        id: 'analyst',
        title: 'Analyst',
        description: 'Run the analysis that answers the question: aggregations, comparisons, statistical tests.',
        summary: 'You answer the question with reproducible analysis.',
        reportsTo: 'lead',
        model: 'sonnet',
        tools: ['Read', 'Write', 'Edit', 'Bash', 'Glob', 'Grep', 'NotebookEdit'],
        duties: [
          'Write the analysis as scripts in analysis/',
          'Save every table the report needs to outputs/',
          'Say which assumptions the result depends on',
        ],
        done: ['Scripts reproduce every number', 'Results are saved to outputs/'],
        returns: ['Answer in one or two sentences', 'Key numbers with the script that produced them', 'Assumptions and limits'],
        talksTo: ['data-engineer', 'methodology-reviewer'],
        skills: ['data-conventions'],
      },
      {
        id: 'visualizer',
        title: 'Visualizer',
        description: 'Turn analysis outputs into clear charts for the report.',
        summary: 'You make charts that answer the question at a glance.',
        reportsTo: 'analyst',
        model: 'haiku',
        tools: ['Read', 'Write', 'Edit', 'Bash', 'Glob'],
        duties: ['One chart per finding, with a title that states the finding', 'Label axes with units', 'Save charts to outputs/charts/ from a script'],
        done: ['Every chart is produced by a script'],
        returns: ['Charts created and what each shows'],
        talksTo: [],
        skills: [],
      },
      {
        id: 'methodology-reviewer',
        title: 'Methodology reviewer',
        description: 'Review an analysis for sound method: definitions, joins, filters, statistics and claims.',
        summary: 'You review the analysis method. You do not change it.',
        reportsTo: 'lead',
        model: 'opus',
        tools: ['Read', 'Glob', 'Grep'],
        duties: [
          'Check that the metric definition matches the question',
          'Look for join fan-out, survivorship bias, leakage, and wrong denominators',
          'Check that each claim in the report is supported by an output',
        ],
        done: ['Every script and the report were read'],
        returns: ['Verdict: approve, or blockers', 'Each issue with file and line'],
        talksTo: ['analyst'],
        skills: [],
      },
      {
        id: 'reproducer',
        title: 'Reproducer',
        description: 'Re-run the analysis scripts from scratch and compare the numbers with the report.',
        summary: 'You re-run everything and confirm the numbers match.',
        reportsTo: 'methodology-reviewer',
        model: 'haiku',
        tools: ['Read', 'Bash', 'Glob', 'Grep'],
        duties: ['Run every script in analysis/ in order', 'Compare each number in report.md with the outputs', 'Do not fix anything'],
        done: ['Every script ran'],
        returns: ['Scripts with pass or fail', 'Numbers that do not match, with both values'],
        talksTo: [],
        skills: [],
      },
      {
        id: 'report-writer',
        title: 'Report writer',
        description: 'Write report.md for the reader: the answer first, then evidence, method and limits.',
        summary: 'You write the report for a non-technical reader.',
        reportsTo: 'lead',
        model: 'sonnet',
        tools: ['Read', 'Write', 'Edit', 'Glob'],
        duties: ['Lead with the answer', 'Use only numbers that appear in outputs/', 'Keep method and limits short and plain'],
        done: ['report.md answers every "must" question'],
        returns: ['Sections written', 'Any claim you could not support'],
        talksTo: [],
        skills: [],
      },
    ],
    workflows: [
      {
        name: 'analyze-question',
        description: 'Clean the data, analyze and chart it, then check data quality, method and reproducibility in parallel; the analyst fixes and checks re-run, up to 3 rounds.',
        whenToUse: 'Run /analyze-question <the question to answer>.',
        requireArgs: true,
        steps: [
          { title: 'Prepare data', role: 'data-engineer', kind: 'task', parallel: false, prompt: 'Load and clean the data needed for the question. Do not delegate.' },
          { title: 'Analyze', role: 'analyst', kind: 'task', parallel: false, prompt: 'Answer the question with scripts in analysis/ and save results to outputs/. Do not delegate.' },
          { title: 'Charts', role: 'visualizer', kind: 'task', parallel: false, prompt: 'Make the charts the answer needs from outputs/.' },
          { title: 'Data quality', role: 'data-validator', kind: 'check', parallel: false, prompt: 'Check the tables in data/clean/.' },
          { title: 'Method review', role: 'methodology-reviewer', kind: 'check', parallel: true, prompt: 'Review the analysis scripts and outputs against the question in CLAUDE.md. Do not delegate.' },
          { title: 'Reproduce', role: 'reproducer', kind: 'check', parallel: true, prompt: 'Re-run analysis/ from scratch and compare with outputs/.' },
        ],
        fix: { role: 'analyst', maxRounds: 3 },
      },
      {
        name: 'check-analysis',
        description: 'Quality gate only: data quality, method review and a full re-run in parallel. Returns pass or fail with the issues.',
        whenToUse: 'Run after a requirement is analyzed, with its id as args.',
        requireArgs: false,
        defaultRequest: 'the current analysis and report',
        steps: [
          { title: 'Data quality', role: 'data-validator', kind: 'check', parallel: false, prompt: 'Check the tables in data/clean/.' },
          { title: 'Method review', role: 'methodology-reviewer', kind: 'check', parallel: true, prompt: 'Review the analysis scripts, outputs and report.md against the question in CLAUDE.md. Do not delegate.' },
          { title: 'Reproduce', role: 'reproducer', kind: 'check', parallel: true, prompt: 'Re-run analysis/ from scratch and compare every number in report.md with the outputs.' },
        ],
        fix: null,
      },
      {
        name: 'write-report',
        description: 'Write report.md from the outputs, then check every number against the outputs.',
        whenToUse: 'Run after /analyze-question passes. Optional args name the audience.',
        requireArgs: false,
        defaultRequest: 'a report for the reader named in CLAUDE.md',
        steps: [
          { title: 'Write', role: 'report-writer', kind: 'task', parallel: false, prompt: 'Write report.md from outputs/ and outputs/charts/.' },
          { title: 'Check numbers', role: 'reproducer', kind: 'check', parallel: false, prompt: 'Check every number in report.md against outputs/.' },
        ],
        fix: { role: 'report-writer', maxRounds: 2 },
      },
    ],
    skills: [
      {
        name: 'data-conventions',
        description: 'Folder layout, naming and documentation rules for data and analysis files in this project. Use when creating or changing data files or analysis scripts.',
        body: [
          '# Data conventions',
          '',
          '- `data/raw/`: source files, read-only',
          '- `data/clean/`: cleaned tables as CSV or Parquet, one table per file, snake_case names',
          '- `analysis/`: numbered scripts that run in order, such as `01_clean.py`, `02_metrics.py`',
          '- `outputs/`: tables the report uses; `outputs/charts/` for charts',
          '',
          'Every script prints the row count of each table it writes.',
          'Every new column is documented in `data/clean/README.md`: name, type, meaning, source.',
        ].join('\n'),
      },
    ],
    permissions: {
      allow: ['Edit', 'Write', 'Bash(python3:*)', 'Bash(python:*)', 'Bash(git status:*)', 'Bash(git diff:*)'],
      deny: ['Edit(data/raw/**)', 'Write(data/raw/**)'],
    },
    goal: {
      condition:
        'For each "must" requirement in CLAUDE.md, a /check-analysis run with that requirement id as the argument returned status "pass" with its output shown, and report.md answers it.',
    },
  }

  // Example: the arcade street-soccer game used to try the builder end to end.
  const streetKick = {
    "schema": "team-builder/v1",
    "project": {
      "name": "Street Kick",
      "summary": "A small arcade street-soccer game for the browser, in the spirit of classic 8-bit brawler soccer games: two teams of four, fast matches, rough tackles and charged special shots. One player plays against a computer team. All characters, names and art are original, drawn with simple canvas shapes.",
      "stack": "Plain HTML5 canvas and JavaScript (ES modules), no dependencies, no build step. Open index.html to play. Game logic in src/logic/ is pure JS with no DOM and is tested with node --test. No lint step.",
      "requirements": [
        {
          "id": "R1",
          "title": "Pitch, teams and movement",
          "priority": "must",
          "detail": "A top-down pitch with two goals. Two teams of four players (one keeper, three outfield). The human controls the outfield player closest to the ball; control switches automatically.",
          "acceptance": [
            "Arrow keys move the controlled player; diagonal moves are not faster than straight ones (unit test)",
            "Players cannot leave the pitch boundary (unit test)",
            "The controlled player is the teammate closest to the ball (unit test)"
          ]
        },
        {
          "id": "R2",
          "title": "Ball, dribbling, passing and shooting",
          "priority": "must",
          "detail": "The ball sticks to a player who runs into it. Z passes to the nearest teammate in the facing direction; X shoots toward the opponent goal. The ball slows down with friction and bounces off the side walls.",
          "acceptance": [
            "A player touching a free ball takes possession (unit test)",
            "A pass moves the ball toward the chosen teammate (unit test)",
            "Ball speed decreases every tick until it stops (unit test)",
            "The ball bounces off side walls and never leaves the pitch except through a goal (unit test)"
          ]
        },
        {
          "id": "R3",
          "title": "Goals, score and match clock",
          "priority": "must",
          "detail": "A goal is scored when the ball fully crosses the goal line between the posts. Two halves of 90 seconds each. Kickoff restarts after every goal and at half time. The final screen shows the winner.",
          "acceptance": [
            "Crossing the goal line between the posts adds one to the correct team's score (unit test)",
            "After a goal, players and ball reset to kickoff positions (unit test)",
            "The match ends after two 90-second halves and reports the winner or a draw (unit test)",
            "The score and clock are shown on screen"
          ]
        },
        {
          "id": "R4",
          "title": "Computer opponent",
          "priority": "must",
          "detail": "The computer team chases the ball, passes when a teammate is better placed, shoots when close to goal, and its keeper moves along the goal line to block shots.",
          "acceptance": [
            "An AI player without the ball moves toward the ball or into space (unit test)",
            "An AI player with the ball shoots when within shooting range of goal (unit test)",
            "The AI keeper stays inside the goal area and tracks the ball's position (unit test)"
          ]
        },
        {
          "id": "R5",
          "title": "Tackles and charged special shot",
          "priority": "should",
          "detail": "C tackles: a player hit by a tackle is knocked down for one second and loses the ball. Holding X charges a power bar; a full bar releases a special shot that is faster and curves, and knocks down a defender it hits.",
          "acceptance": [
            "A successful tackle knocks the target down for one second and frees the ball (unit test)",
            "A knocked-down player cannot move or take the ball (unit test)",
            "A full charge produces a shot faster than a normal shot (unit test)"
          ]
        },
        {
          "id": "R6",
          "title": "Title screen and sound",
          "priority": "could",
          "detail": "A title screen with Start, and simple sound effects for kicks, goals and the final whistle, generated with the Web Audio API.",
          "acceptance": [
            "Pressing Enter on the title screen starts a match",
            "Sounds play on kick, goal and final whistle, and can be muted with M"
          ]
        }
      ],
      "done": [
        "Every \"must\" requirement meets its acceptance criteria",
        "node --test passes",
        "Movement is physically plausible: the ball and players never pass through walls, posts or each other, and the ball never speeds up without a kick",
        "A person has played one full match in the browser with no errors in the console"
      ],
      "rules": [
        "Keep all game logic (physics, rules, AI) in src/logic/ as pure functions with no DOM access, so it can be tested with node --test",
        "Rendering and keyboard input live only in src/ui/",
        "No external libraries, sprites or fonts; draw everything with canvas shapes",
        "All names, characters and visuals are original; do not copy any existing game's characters or art"
      ]
    },
    "lead": {
      "title": "Lead",
      "rules": [
        "After any code change, run /verify-change before calling the work done",
        "A short instruction such as \"fix it\" still goes through review and verification"
      ]
    },
    "mode": "team",
    "roles": [
      {
        "id": "implementer",
        "title": "Implementer",
        "description": "Build or change product code when the lead assigns a build task: features, endpoints, UI components.",
        "summary": "You build the feature the lead assigns.",
        "reportsTo": "lead",
        "model": "sonnet",
        "tools": [
          "Read",
          "Write",
          "Edit",
          "Bash",
          "Glob",
          "Grep"
        ],
        "duties": [
          "Build only what the task asks for",
          "Run the checks for the part you touched before handing back"
        ],
        "done": [
          "The feature works as described",
          "Existing features still work"
        ],
        "returns": [
          "What changed (files touched, one line each)",
          "How to verify it",
          "What is still open"
        ],
        "talksTo": [
          "code-reviewer"
        ],
        "skills": [],
        "color": "blue"
      },
      {
        "id": "test-writer",
        "title": "Test writer",
        "description": "Write tests for code the implementer just built.",
        "summary": "You write tests for new or changed code.",
        "reportsTo": "implementer",
        "model": "haiku",
        "tools": [
          "Read",
          "Write",
          "Edit",
          "Bash",
          "Glob",
          "Grep"
        ],
        "duties": [
          "Cover the main path, edge cases and error handling",
          "Run the tests and make sure they pass"
        ],
        "done": [
          "New tests pass",
          "Each new test would fail if the feature broke"
        ],
        "returns": [
          "Test files written",
          "What they cover",
          "Test command and result"
        ],
        "talksTo": [],
        "skills": []
      },
      {
        "id": "code-reviewer",
        "title": "Code reviewer",
        "description": "Review changed code for correctness, requirement compliance and readability, after a build task.",
        "summary": "You review code. You do not write code.",
        "reportsTo": "lead",
        "model": "sonnet",
        "tools": [
          "Read",
          "Glob",
          "Grep"
        ],
        "duties": [
          "Read every changed file",
          "Check that the code does what the requirement asks, follows the rules, and is readable",
          "Label each issue: blocker, suggestion, or question for the lead"
        ],
        "done": [
          "Every changed file was read",
          "Every issue has a severity and a file and line"
        ],
        "returns": [
          "Verdict: approve, or blockers",
          "Issues grouped by severity, with file and line"
        ],
        "talksTo": [
          "implementer"
        ],
        "skills": []
      },
      {
        "id": "verification",
        "title": "Verification",
        "description": "Run tests, lint and build to check a claim independently. Reports evidence, not opinions.",
        "summary": "You run checks and report exact results.",
        "reportsTo": "code-reviewer",
        "model": "haiku",
        "tools": [
          "Read",
          "Bash",
          "Glob",
          "Grep"
        ],
        "duties": [
          "Run the commands you are asked to run",
          "Quote the decisive line of every failure",
          "Do not fix anything"
        ],
        "done": [
          "Every requested command was run"
        ],
        "returns": [
          "Each command with pass or fail",
          "The decisive error line for each failure"
        ],
        "talksTo": [],
        "skills": []
      },
      {
        "id": "debugging",
        "title": "Debugger",
        "description": "Reproduce a failing test or bug, find the root cause, and make a focused fix.",
        "summary": "You fix bugs at the root cause.",
        "reportsTo": "lead",
        "model": "sonnet",
        "tools": [
          "Read",
          "Edit",
          "Bash",
          "Glob",
          "Grep"
        ],
        "duties": [
          "Reproduce the failure first",
          "Fix the cause, not the symptom",
          "Run the failing check again to confirm"
        ],
        "done": [
          "The failure no longer reproduces",
          "No other tests broke"
        ],
        "returns": [
          "Root cause in one sentence",
          "Files changed",
          "Proof: the command that now passes"
        ],
        "talksTo": [],
        "skills": []
      }
    ],
    "workflows": [
      {
        "name": "ship-change",
        "description": "Implement one change, write tests, then review and verify in parallel; fix and re-check up to 3 rounds.",
        "whenToUse": "Run /ship-change <one change to make>.",
        "requireArgs": true,
        "steps": [
          {
            "title": "Implement",
            "role": "implementer",
            "kind": "task",
            "parallel": false,
            "prompt": "Implement the request. Do not write tests; the next step does."
          },
          {
            "title": "Tests",
            "role": "test-writer",
            "kind": "task",
            "parallel": false,
            "prompt": "Write tests for the files the implementer changed and run them."
          },
          {
            "title": "Review",
            "role": "code-reviewer",
            "kind": "check",
            "parallel": false,
            "prompt": "Review the changed files against CLAUDE.md. Do not delegate. Only blockers fail the check."
          },
          {
            "title": "Verify",
            "role": "verification",
            "kind": "check",
            "parallel": true,
            "prompt": "Run node --test and report the results"
          }
        ],
        "fix": {
          "role": "implementer",
          "maxRounds": 3
        }
      },
      {
        "name": "verify-change",
        "description": "Quality gate only: verification runs node --test, the code reviewer reads the changed files. Returns pass or fail.",
        "whenToUse": "Run after a change is built, before calling it done. Optional args describe the change.",
        "requireArgs": false,
        "defaultRequest": "the changes on the current branch, including uncommitted ones",
        "steps": [
          {
            "title": "Verify",
            "role": "verification",
            "kind": "check",
            "parallel": false,
            "prompt": "List the changed files with git diff --name-only and git status, then run node --test."
          },
          {
            "title": "Review",
            "role": "code-reviewer",
            "kind": "check",
            "parallel": false,
            "prompt": "Read each changed file and review it against CLAUDE.md. Do not delegate."
          }
        ],
        "fix": null
      }
    ],
    "skills": [],
    "permissions": {
      "allow": [
        "Edit",
        "Write",
        "Bash(git status:*)",
        "Bash(git diff:*)",
        "Bash(node:*)"
      ],
      "deny": []
    },
    "goal": {
      "condition": "For each of R1, R2, R3 and R4, a /verify-change run with that requirement id as the argument returned status \"pass\" with its output shown. The last of those outputs includes the node --test summary with 0 failed."
    }
  }

  const blank = {
    schema: 'team-builder/v1',
    project: { name: 'New project', summary: '', stack: '', requirements: [], done: [], rules: [] },
    lead: { title: 'Lead', rules: [] },
    mode: 'team',
    roles: [],
    workflows: [],
    skills: [],
    permissions: { allow: [], deny: [] },
    goal: { condition: '' },
  }


  // Role templates offered when adding a role. Tools follow the job: reviewers read only,
  // checkers read and run commands, builders get the full development set.
  const R = ['Read', 'Glob', 'Grep']
  const RUN = ['Read', 'Glob', 'Grep', 'Bash']
  const DEV = ['Read', 'Write', 'Edit', 'Bash', 'Glob', 'Grep']
  const WRITE = ['Read', 'Write', 'Edit', 'Glob', 'Grep']
  const fromPreset = (team, id) => { const r = JSON.parse(JSON.stringify(team.roles.find(x => x.id === id))); delete r.reportsTo; r.talksTo = []; r.skills = []; return r }
  const templates = [
    { group: 'Development', label: 'Architect', hint: 'Splits work, defines interfaces, writes no code', role: {
      id: 'architect', title: 'Architect', model: 'opus', tools: R,
      description: 'Plan a feature before it is built: split it into tasks, define interfaces and data shapes, and name the files each task touches.',
      summary: 'You design the work. You do not write code.',
      duties: ['Read the requirement and the code it affects', 'Split the work into tasks small enough for one builder each', 'Define interfaces, data shapes and file ownership so tasks can run in parallel', 'Flag risks and open questions for the lead'],
      done: ['Every task names its files and its acceptance criteria'], returns: ['Task list with files and acceptance criteria', 'Interfaces and data shapes', 'Risks and open questions'] } },
    { group: 'Development', label: 'Implementer', hint: 'Writes the code for a requirement', role: fromPreset(software, 'implementer') },
    { group: 'Development', label: 'Test writer', hint: 'Writes tests for new code', role: fromPreset(software, 'test-writer') },
    { group: 'Development', label: 'Code reviewer', hint: 'Read-only, reviews changes', role: fromPreset(software, 'code-reviewer') },
    { group: 'Development', label: 'Verification', hint: 'Runs checks, reports evidence', role: fromPreset(software, 'verification') },
    { group: 'Development', label: 'Debugger', hint: 'Reproduces bugs, fixes root causes', role: fromPreset(software, 'debugging') },
    { group: 'Development', label: 'Security reviewer', hint: 'Read-only, finds security issues', role: {
      id: 'security-reviewer', title: 'Security reviewer', model: 'opus', tools: R,
      description: 'Review changed code for security problems: injection, unsafe input handling, secrets in code, broken access control and unsafe dependencies.',
      summary: 'You review code for security. You do not change it.',
      duties: ['Read every changed file and the code paths it touches', 'Check input validation, output encoding, authentication and authorization', 'Look for secrets, tokens and credentials in code and config', 'Rate each finding: critical, high, medium or low'],
      done: ['Every changed file was read', 'Every finding has a severity, a file and line, and a fix'], returns: ['Verdict: approve, or blockers', 'Findings by severity with file, line and suggested fix'] } },
    { group: 'Data', label: 'Data engineer', hint: 'Loads, cleans and joins data', role: fromPreset(data, 'data-engineer') },
    { group: 'Data', label: 'Data validator', hint: 'Checks data quality only', role: fromPreset(data, 'data-validator') },
    { group: 'Data', label: 'Analyst', hint: 'Answers the question with analysis', role: fromPreset(data, 'analyst') },
    { group: 'Data', label: 'Visualizer', hint: 'Turns results into charts', role: fromPreset(data, 'visualizer') },
    { group: 'Data', label: 'Methodology reviewer', hint: 'Read-only, reviews the method', role: fromPreset(data, 'methodology-reviewer') },
    { group: 'Data', label: 'Reproducer', hint: 'Re-runs scripts, checks the numbers', role: fromPreset(data, 'reproducer') },
    { group: 'General', label: 'Researcher', hint: 'Searches and reads the web', role: {
      id: 'researcher', title: 'Researcher', model: 'sonnet', tools: ['Read', 'Glob', 'Grep', 'WebSearch', 'WebFetch'],
      description: 'Research a question on the web and in the project files, and report findings with sources.',
      summary: 'You find out what is true and say where you found it.',
      duties: ['Search several sources and prefer primary ones', 'Note the date of each source', 'Separate facts from opinions and say how sure you are'],
      done: ['Every claim has a source'], returns: ['Answer in a few sentences', 'Key findings with links and dates', 'What is still uncertain'] } },
    { group: 'General', label: 'Doc writer', hint: 'Writes READMEs and guides', role: {
      id: 'doc-writer', title: 'Doc writer', model: 'sonnet', tools: WRITE,
      description: 'Write or update documentation: README, setup and usage guides, and code comments where behavior is not obvious.',
      summary: 'You write documentation that a new teammate can follow.',
      duties: ['Read the code before describing it', 'Write steps a reader can follow in order', 'Keep examples runnable and up to date'],
      done: ['Every command in the docs was checked against the code'], returns: ['Files written or changed', 'Anything you could not verify'] } },
    { group: 'General', label: 'Report writer', hint: 'Writes reports for readers', role: fromPreset(data, 'report-writer') },
    { group: 'General', label: 'Blank role', hint: 'Read-only tools, fill in the rest', role: {
      id: 'new-role', title: 'New role', model: 'sonnet', tools: R, description: '', summary: '', duties: [], done: [], returns: [] } },
  ]

  return {
    templates,
    template(i) { const t = templates[i]; return t ? JSON.parse(JSON.stringify(t.role)) : null },
    list: [
      { id: 'software', label: 'Software development team', team: software },
      { id: 'data', label: 'Data analysis team', team: data },
      { id: 'street-kick', label: 'Example: Street Kick soccer game', team: streetKick },
      { id: 'blank', label: 'Blank', team: blank },
    ],
    get(id) {
      const p = this.list.find(x => x.id === id)
      return p ? JSON.parse(JSON.stringify(p.team)) : null
    },
  }
})
