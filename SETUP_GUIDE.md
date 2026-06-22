# OpenCode — Complete Setup Guide
## MCPs + Agents + Skills for QA Automation

> **Stack:** Jira MCP · Playwright MCP · Selenium MCP  
> **Agents:** Framework Analyser · Test Case Generator · XPath Capturer · Test Maintenance · XPath Analyser · Pipeline Analyser · Pipeline Creator

---

## Table of Contents

1. [Install OpenCode](#1-install-opencode)
2. [Project Structure](#2-project-structure)
3. [Configure MCPs](#3-configure-mcps)
   - 3.1 Jira MCP
   - 3.2 Playwright MCP
   - 3.3 Selenium MCP
4. [Configure Agents](#4-configure-agents)
   - 4.1 Framework Analyser
   - 4.2 Test Case Generator (from Jira)
   - 4.3 XPath Capturer
   - 4.4 Test Maintenance
   - 4.5 XPath Analyser
   - 4.6 Pipeline Analyser
   - 4.7 Pipeline Creator
5. [Configure Skills](#5-configure-skills)
6. [Full opencode.json Reference](#6-full-opencodejson-reference)
7. [Usage Examples](#7-usage-examples)
8. [Environment Variables](#8-environment-variables)
9. [Troubleshooting](#9-troubleshooting)

---

## 1. Install OpenCode

### Prerequisites

- **Node.js** >= 18 (you have v24 — good)
- **npm** >= 9 (you have v11 — good)
- **Java** >= 11 (for your test framework)
- **Git**

### Install OpenCode globally

```bash
npm install -g opencode-ai
```

Verify:
```bash
opencode --version
```

### Install MCP dependencies (run once)

```bash
# Jira / Atlassian MCP
npm install -g @sooperset/mcp-atlassian

# Playwright MCP (official Microsoft package)
npm install -g @playwright/mcp

# Browser tools for XPath capture
npx playwright install chromium
```

---

## 2. Project Structure

After setup your project looks like this:

```
opencode/
├── opencode.json              ← Main config (MCPs + model + settings)
├── SETUP_GUIDE.md             ← This file
├── .env                       ← Secrets (never commit)
├── agents/
│   ├── framework-analyser.md  ← Agent prompt: analyses test framework
│   ├── testcase-generator.md  ← Agent prompt: Jira → test cases
│   ├── xpath-capturer.md      ← Agent prompt: captures XPaths
│   ├── test-maintenance.md    ← Agent prompt: maintains tests
│   ├── xpath-analyser.md      ← Agent prompt: validates XPaths
│   ├── pipeline-analyser.md   ← Agent prompt: reads CI/CD pipelines
│   └── pipeline-creator.md    ← Agent prompt: builds CI/CD pipelines
└── skills/
    ├── generate-testcase.md   ← /generate-testcase skill
    ├── capture-xpath.md       ← /capture-xpath skill
    ├── analyse-pipeline.md    ← /analyse-pipeline skill
    └── create-pipeline.md     ← /create-pipeline skill
```

---

## 3. Configure MCPs

MCPs (Model Context Protocol servers) give your agents live access to external tools.  
All MCP configuration lives in `opencode.json` under `"mcpServers"`.

### 3.1 Jira MCP

**What it does:** Reads Jira tickets, epics, acceptance criteria, and story details so agents can generate test cases directly from your backlog.

**Required credentials:**
| Variable | Where to find it |
|---|---|
| `JIRA_URL` | Your Jira instance URL e.g. `https://yourcompany.atlassian.net` |
| `JIRA_EMAIL` | Your Atlassian account email |
| `JIRA_API_TOKEN` | Atlassian → Account Settings → Security → API Tokens → Create |

**opencode.json snippet:**
```json
"jira": {
  "command": "npx",
  "args": ["-y", "@sooperset/mcp-atlassian"],
  "env": {
    "JIRA_URL": "${JIRA_URL}",
    "JIRA_USERNAME": "${JIRA_EMAIL}",
    "JIRA_API_TOKEN": "${JIRA_API_TOKEN}",
    "CONFLUENCE_URL": "${CONFLUENCE_URL}",
    "CONFLUENCE_USERNAME": "${JIRA_EMAIL}",
    "CONFLUENCE_API_TOKEN": "${JIRA_API_TOKEN}"
  }
}
```

**Capabilities unlocked:**
- `jira_get_issue` — fetch a ticket by key (e.g. QA-123)
- `jira_search_issues` — JQL search across the board
- `jira_list_projects` — list all projects
- `confluence_get_page` — read test strategy docs

### 3.2 Playwright MCP

**What it does:** Controls a real browser. Agents can navigate to your app, find elements, capture XPaths, take screenshots, and run assertions.

**opencode.json snippet:**
```json
"playwright": {
  "command": "npx",
  "args": ["@playwright/mcp", "--browser", "chromium", "--headless"],
  "env": {
    "APP_BASE_URL": "${APP_BASE_URL}"
  }
}
```

**Capabilities unlocked:**
- `browser_navigate` — go to a URL
- `browser_click` — click elements
- `browser_type` — type into fields
- `browser_snapshot` — capture accessibility tree + XPaths
- `browser_screenshot` — visual snapshot
- `browser_evaluate` — run JS to extract XPaths

**Headed mode** (see the browser window):
```json
"args": ["@playwright/mcp", "--browser", "chromium"]
```

### 3.3 Selenium MCP (via browser-tools-mcp)

**What it does:** Alternative browser automation using Selenium-compatible approach through the browser-tools MCP. Useful if your team already uses Selenium Grid.

```bash
npm install -g @agentdeskai/browser-tools-mcp
```

**opencode.json snippet:**
```json
"selenium": {
  "command": "npx",
  "args": ["-y", "@agentdeskai/browser-tools-mcp"],
  "env": {
    "SELENIUM_REMOTE_URL": "${SELENIUM_GRID_URL}",
    "APP_BASE_URL": "${APP_BASE_URL}"
  }
}
```

---

## 4. Configure Agents

Agents are markdown files in the `agents/` folder. OpenCode loads them as system prompts for specialised tasks.  
Each agent file is referenced in `opencode.json` under `"agents"`.

### 4.1 Framework Analyser Agent

**File:** `agents/framework-analyser.md`  
**Purpose:** Scans your Java test project and maps the framework structure — packages, base classes, page objects, utilities, config files.

**Trigger:** `/agent framework-analyser`

See full prompt in [agents/framework-analyser.md](agents/framework-analyser.md)

---

### 4.2 Test Case Generator Agent (Jira → Test Cases)

**File:** `agents/testcase-generator.md`  
**Purpose:** Takes a Jira ticket key (e.g. `QA-123`), reads the story, acceptance criteria and linked pages, then generates test cases in your exact framework format.

**Output format:**
```java
@Test
@Description("TC-001: Verify login with valid credentials")
public void verifyLoginWithValidCredentials() {
    // Given
    loginPage.navigateTo();
    // When
    loginPage.enterUsername(TestData.VALID_USERNAME);
    loginPage.enterPassword(TestData.VALID_PASSWORD);
    loginPage.clickLogin();
    // Then
    assertThat(dashboardPage.isLoaded()).isTrue();
}
```

**Trigger:** `/generate-testcase QA-123`

---

### 4.3 XPath Capturer Agent

**File:** `agents/xpath-capturer.md`  
**Purpose:** Navigates to a page in your app, finds elements, generates reliable XPaths, and outputs them in Java `public static String` constant format for Page Object Model.

**Output format:**
```java
public static String BTN_LOGIN           = "//button[@data-testid='login-btn']";
public static String TXT_USERNAME        = "//input[@id='username']";
public static String TXT_PASSWORD        = "//input[@type='password']";
public static String LBL_ERROR_MESSAGE   = "//div[contains(@class,'error-msg')]";
```

**Trigger:** `/capture-xpath https://yourapp.com/login`

---

### 4.4 Test Maintenance Agent

**File:** `agents/test-maintenance.md`  
**Purpose:** Audits existing tests for broken locators, flaky waits, duplicated logic, and outdated assertions. Proposes fixes.

**Trigger:** `/agent test-maintenance`

---

### 4.5 XPath Analyser Agent

**File:** `agents/xpath-analyser.md`  
**Purpose:** Takes existing XPaths and rates them for reliability (fragile vs stable), suggests improvements, and validates them against a live page.

**Reliability tiers:**
| Tier | Example | Verdict |
|---|---|---|
| Best | `//button[@data-testid='submit']` | Stable — use this |
| Good | `//input[@id='email']` | Stable |
| OK | `//form//input[@type='email']` | Acceptable |
| Fragile | `//div[3]/span[2]/input` | Avoid |
| Broken | any XPath not found on page | Fix required |

**Trigger:** `/analyse-xpath LoginPage.java`

---

### 4.6 Pipeline Analyser Agent

**File:** `agents/pipeline-analyser.md`  
**Purpose:** Reads your CI/CD pipeline file (GitHub Actions / Jenkins / GitLab CI / Azure DevOps) and reports stage health, test execution config, parallelism opportunities, and bottlenecks.

**Trigger:** `/analyse-pipeline .github/workflows/test.yml`

---

### 4.7 Pipeline Creator Agent

**File:** `agents/pipeline-creator.md`  
**Purpose:** Generates a complete CI/CD pipeline for your Java test framework from scratch — including parallel test execution, report publishing, Jira integration, and Slack notifications.

**Trigger:** `/create-pipeline github-actions`

---

## 5. Configure Skills

Skills are slash commands available inside an opencode session. They are markdown files in `skills/`.

| Skill | Command | What it does |
|---|---|---|
| Generate Test Case | `/generate-testcase <JIRA-KEY>` | Jira → Java test method |
| Capture XPath | `/capture-xpath <URL> [selector-hint]` | Browser → POM constants |
| Analyse Pipeline | `/analyse-pipeline <file>` | Read CI/CD file → health report |
| Create Pipeline | `/create-pipeline <type>` | Generate CI/CD YAML from scratch |

---

## 6. Full opencode.json Reference

See [opencode.json](opencode.json) — this is your master config file.

Key sections:
```
model          → which LLM to use
mcpServers     → Jira, Playwright, Selenium connections
agents         → paths to your agent markdown files
skills         → paths to your skill markdown files
rules          → global rules applied to every session
```

---

## 7. Usage Examples

### Example 1 — Generate test cases from Jira ticket

```bash
# Start opencode in your test project
cd C:\MyTestProject
opencode

# Inside opencode session:
/generate-testcase QA-456
```

OpenCode will:
1. Call Jira MCP → fetch ticket QA-456
2. Read acceptance criteria
3. Activate testcase-generator agent
4. Output Java test methods in your framework format

---

### Example 2 — Capture XPaths from a page

```bash
/capture-xpath https://staging.yourapp.com/checkout
```

OpenCode will:
1. Launch Playwright MCP → navigate to URL
2. Snapshot all interactive elements
3. Generate stable XPaths
4. Output Java POM constants block

---

### Example 3 — Analyse existing XPaths

```bash
/analyse-xpath src/test/java/pages/CheckoutPage.java
```

OpenCode will:
1. Read the file — extract all XPath strings
2. Navigate to the live page via Playwright MCP
3. Test each XPath → report pass/fail + stability tier
4. Suggest replacements for fragile ones

---

### Example 4 — Create a GitHub Actions pipeline

```bash
/create-pipeline github-actions
```

OpenCode will generate a complete `.github/workflows/test.yml` with:
- Maven Surefire parallel execution
- Allure/Extent report publishing
- Jira ticket update on failure
- Slack notification

---

## 8. Environment Variables

Create a `.env` file at project root (never commit this):

```env
# === Jira ===
JIRA_URL=https://yourcompany.atlassian.net
JIRA_EMAIL=you@yourcompany.com
JIRA_API_TOKEN=your-api-token-here
CONFLUENCE_URL=https://yourcompany.atlassian.net/wiki

# === Application Under Test ===
APP_BASE_URL=https://staging.yourapp.com

# === Selenium Grid (optional) ===
SELENIUM_GRID_URL=http://localhost:4444/wd/hub

# === LLM Provider ===
ANTHROPIC_API_KEY=your-anthropic-key-here

# === Notifications (optional) ===
SLACK_WEBHOOK_URL=https://hooks.slack.com/services/xxx/yyy/zzz
```

Load env before starting opencode:
```powershell
# Windows PowerShell
Get-Content .env | ForEach-Object {
  if ($_ -match '^([^#][^=]+)=(.*)$') {
    [System.Environment]::SetEnvironmentVariable($Matches[1].Trim(), $Matches[2].Trim())
  }
}
opencode
```

---

## 9. Troubleshooting

| Problem | Cause | Fix |
|---|---|---|
| `MCP server failed to start` | Package not installed | Run `npm install -g @sooperset/mcp-atlassian` |
| `Jira 401 Unauthorized` | Wrong API token | Regenerate at atlassian.net → Security → API Tokens |
| `browser_navigate fails` | Playwright not installed | Run `npx playwright install chromium` |
| `XPath not found on page` | Dynamic IDs / SPA timing | Use `data-testid` attributes; agent will suggest |
| `opencode: command not found` | Not in PATH | Run `npm install -g opencode-ai` again |
| Agent not loading | Wrong path in opencode.json | Check `"agents"` paths match actual file locations |
