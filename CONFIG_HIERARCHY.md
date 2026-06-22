# OpenCode Configuration Hierarchy

## Where configs live on Windows

```
C:\Users\Admin\
│
├── .opencode\
│   └── bin\
│       └── opencode.exe          ← binary (installed by install.ps1)
│
└── .config\
    └── opencode\
        └── config.json           ← GLOBAL CONFIG (you are here)
                                     Applies to EVERY project on this machine

C:\NewInitiatives\opencode\
└── opencode.json                 ← PROJECT CONFIG (what we built)
                                     Applies only when opencode runs in this folder
                                     or a subfolder

C:\Projects\YourTestProject\
└── opencode.json                 ← PROJECT CONFIG (per test repo)
                                     Agents and skills specific to that Java project
```

---

## Rule: Project overrides Global

When opencode starts, it merges configs in this order:

```
Global config  (~/.config/opencode/config.json)   ← loaded first
     +
Project config (./opencode.json)                   ← loaded second, wins on conflict
     =
Effective config (what the session uses)
```

If a key exists in both, **project wins**.  
If a key exists only in global, it is inherited automatically.

---

## What belongs in GLOBAL config

**One-time setup, shared across ALL projects.**

| Setting | Why global |
|---|---|
| `provider` + `model` | Your preferred LLM for all work |
| `ANTHROPIC_API_KEY` | One API key for the whole machine |
| Jira MCP | Your company uses Jira across all projects |
| Xray MCP | Xray is company-wide |
| `keybinds` | Personal keyboard preferences |
| Slack webhook | Single webhook for all notifications |

**Global config file:**
`C:\Users\Admin\.config\opencode\config.json`

```json
{
  "provider": "anthropic",
  "model": "claude-sonnet-4-6",
  "autoshare": false,

  "mcpServers": {
    "jira": { ... },
    "jira": { ... },
    "xray": { ... }
  }
}
```

---

## What belongs in PROJECT config

**Per-project config in the project root as `opencode.json`.**

| Setting | Why project |
|---|---|
| `agents` | Different agents per project type |
| `skills` | Slash commands specific to this project |
| `rules` | Coding style rules for this codebase |
| `filesystem` MCP | Points to THIS project's source root |
| `playwright` MCP | Points to THIS app's base URL |
| `model` override | Use a faster model for a specific project |

---

## Environment variables — where they are set

### Option A — `.env` file (recommended for local dev)

Create `C:\NewInitiatives\opencode\.env` (copy from `.env.template`).

Load before starting opencode:

```powershell
# Load .env into current session (run this in terminal before `opencode`)
Get-Content "C:\NewInitiatives\opencode\.env" | ForEach-Object {
    if ($_ -match '^([^#][^=]+)=(.*)$') {
        [System.Environment]::SetEnvironmentVariable($Matches[1].Trim(), $Matches[2].Trim(), "Process")
    }
}
opencode
```

### Option B — Windows User Environment Variables (persistent, no .env needed)

Set once in System Properties → Advanced → Environment Variables → User variables:

```
JIRA_URL             = https://yourcompany.atlassian.net
JIRA_EMAIL           = you@yourcompany.com
JIRA_API_TOKEN       = your-token
CONFLUENCE_URL       = https://yourcompany.atlassian.net/wiki
XRAY_MODE            = cloud
XRAY_CLIENT_ID       = your-client-id
XRAY_CLIENT_SECRET   = your-client-secret
JIRA_PROJECT_KEY     = QA
APP_BASE_URL         = https://staging.yourapp.com
WORKSPACE_ROOT       = C:\Projects\YourTestProject
OPENCODE_ROOT        = C:\NewInitiatives\opencode
ANTHROPIC_API_KEY    = sk-ant-...
```

These are picked up by both global and project configs via `${VAR_NAME}` syntax.

**PowerShell shortcut to set them all at once:**
```powershell
[System.Environment]::SetEnvironmentVariable("JIRA_URL",           "https://yourcompany.atlassian.net", "User")
[System.Environment]::SetEnvironmentVariable("JIRA_EMAIL",         "you@yourcompany.com",               "User")
[System.Environment]::SetEnvironmentVariable("JIRA_API_TOKEN",     "your-token-here",                   "User")
[System.Environment]::SetEnvironmentVariable("CONFLUENCE_URL",     "https://yourcompany.atlassian.net/wiki", "User")
[System.Environment]::SetEnvironmentVariable("XRAY_MODE",          "cloud",                             "User")
[System.Environment]::SetEnvironmentVariable("XRAY_CLIENT_ID",     "your-client-id",                   "User")
[System.Environment]::SetEnvironmentVariable("XRAY_CLIENT_SECRET", "your-client-secret",               "User")
[System.Environment]::SetEnvironmentVariable("JIRA_PROJECT_KEY",   "QA",                               "User")
[System.Environment]::SetEnvironmentVariable("APP_BASE_URL",       "https://staging.yourapp.com",      "User")
[System.Environment]::SetEnvironmentVariable("WORKSPACE_ROOT",     "C:\Projects\YourTestProject",      "User")
[System.Environment]::SetEnvironmentVariable("OPENCODE_ROOT",      "C:\NewInitiatives\opencode",       "User")
[System.Environment]::SetEnvironmentVariable("ANTHROPIC_API_KEY",  "sk-ant-your-key",                  "User")
```

Restart your terminal after running this. No .env file needed.

### Option B is better for a corporate machine because:
- No `.env` file that could be accidentally committed
- Variables survive terminal restarts
- Available in all terminals (PowerShell, Git Bash, CMD)
- IT / MDM can manage them centrally via Group Policy

---

## Full install + first-run sequence

```
Step 1 — Install opencode binary
  powershell -File C:\NewInitiatives\opencode\install.ps1

Step 2 — Set environment variables (choose Option A or B above)

Step 3 — Install Xray MCP dependencies
  cd C:\NewInitiatives\opencode\xray-mcp
  npm install

Step 4 — Verify global config exists
  C:\Users\Admin\.config\opencode\config.json   ← already created

Step 5 — Start opencode in your test project
  cd C:\Projects\YourTestProject
  opencode

Step 6 — Inside opencode, run framework analysis once:
  /agent framework-analyser

Step 7 — Start the full E2E flow:
  /e2e-flow QA-123
```

---

## Multiple projects — how to structure

```
C:\Users\Admin\.config\opencode\config.json
  provider, model, API keys, Jira MCP, Xray MCP
  (shared across all projects)

C:\Projects\ProjectA\opencode.json
  agents: framework-analyser, testcase-generator, xpath-capturer
  rules: "Use TestNG not JUnit 5"
  filesystem MCP → C:\Projects\ProjectA\src\test

C:\Projects\ProjectB\opencode.json
  agents: framework-analyser, testcase-generator
  rules: "Use Cucumber BDD format"
  model: "claude-haiku-4-5"   ← faster/cheaper model for this project
  filesystem MCP → C:\Projects\ProjectB\src\test
```

Each project inherits Jira and Xray from global automatically — no duplication needed.

---

## Verify your setup

```powershell
# Check binary is installed
& "$env:USERPROFILE\.opencode\bin\opencode.exe" --version

# Check global config is valid JSON
Get-Content "$env:USERPROFILE\.config\opencode\config.json" | ConvertFrom-Json

# Check env vars are set
[System.Environment]::GetEnvironmentVariable("JIRA_URL", "User")
[System.Environment]::GetEnvironmentVariable("ANTHROPIC_API_KEY", "User")
```
