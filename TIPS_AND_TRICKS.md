# OpenCode — Tips & Tricks
## QA Automation Edition

> Practical patterns for getting the most out of OpenCode in your daily QA work.
> Covers: session flow · prompts · agents · skills · MCPs · keyboard · debugging

---

## Table of Contents

1. [Installation & Startup](#1-installation--startup)
2. [Keyboard Shortcuts](#2-keyboard-shortcuts)
3. [Session Management](#3-session-management)
4. [Writing Better Prompts](#4-writing-better-prompts)
5. [Working with Agents](#5-working-with-agents)
6. [Working with Skills (Slash Commands)](#6-working-with-skills-slash-commands)
7. [Working with MCPs](#7-working-with-mcps)
8. [Model Selection](#8-model-selection)
9. [Context Management](#9-context-management)
10. [QA-Specific Power Patterns](#10-qa-specific-power-patterns)
11. [Config Tips](#11-config-tips)
12. [Troubleshooting](#12-troubleshooting)
13. [Daily Workflow Cheatsheet](#13-daily-workflow-cheatsheet)

---

## 1. Installation & Startup

### Always start opencode from inside your test project folder

```powershell
# BAD — starts with no project context
opencode

# GOOD — starts with your Java project as context
cd C:\Projects\YourTestProject
opencode
```

OpenCode reads your `opencode.json` from the current directory. Starting from the wrong folder means agents and skills won't find your source files.

---

### Load your .env before starting (if using Option A)

Create a one-liner PowerShell alias so you never forget:

```powershell
# Add to your PowerShell profile ($PROFILE)
function Start-QA {
    Get-Content "C:\NewInitiatives\opencode\.env" | ForEach-Object {
        if ($_ -match '^([^#=][^=]*)=(.*)$') {
            [System.Environment]::SetEnvironmentVariable($Matches[1].Trim(), $Matches[2].Trim(), "Process")
        }
    }
    Set-Location $env:WORKSPACE_ROOT
    & "$env:USERPROFILE\.opencode\bin\opencode.exe"
}
```

Then just type `Start-QA` from any terminal.

---

### Pin a specific opencode version for your team

In `install.ps1`, replace `"latest"` with a specific release tag so everyone on the team uses the same binary:

```powershell
$VERSION = "1.0.180"   # pin this after team testing
```

---

## 2. Keyboard Shortcuts

| Key | Action |
|---|---|
| `Enter` | Submit message (as configured in global config) |
| `Ctrl + C` | Cancel current generation mid-stream |
| `Ctrl + L` | Clear screen (keeps session context — history still active) |
| `Ctrl + R` | Search message history (like bash reverse search) |
| `↑ / ↓` | Navigate message history |
| `Tab` | Autocomplete skill names (type `/` then Tab to see all skills) |
| `Esc` | Cancel current input / close suggestion popup |
| `Ctrl + K` | Open command palette (model switch, MCP status, etc.) |

### Change the submit key

Default `Enter` submits immediately. Change to `Ctrl+Enter` if you want multi-line messages:

In `~/.config/opencode/config.json`:
```json
"keybinds": {
  "submit": "ctrl+enter"
}
```

---

## 3. Session Management

### Do the framework scan ONCE, not every session

The framework analyser writes `.opencode/framework-profile.json`. Run it once per project:

```
/agent framework-analyser
```

All other agents (testcase-generator, xpath-capturer, pipeline-creator) read that file. You never need to repeat the scan unless your framework changes significantly.

---

### New session ≠ lost context for files

Agent outputs are saved to your project files. A new opencode session still has access to:
- `.opencode/framework-profile.json`
- All generated `*Locators.java` files
- All generated `*Test.java` files

The AI's conversation memory resets, but the file artefacts persist.

---

### Use session context efficiently — front-load the important stuff

OpenCode processes your first message when building its working context. Start sessions with a brief orientation:

```
We're working on the QA-456 Checkout feature.
Framework profile is at .opencode/framework-profile.json.
Existing page objects: CheckoutPage.java, PaymentPage.java.
Let's capture XPaths for the payment form first.
```

This takes 5 seconds and saves multiple back-and-forth clarification rounds.

---

### Split long tasks across multiple agents rather than one giant prompt

```
# BAD — one massive prompt that tries to do everything at once
"Read ticket QA-123, create xray tests, capture xpaths, write automation, update pipeline"

# GOOD — dedicated agents, each with clear scope
/xray-create-test QA-123          # agent 1: test design
/capture-xpath https://app/login  # agent 2: xpath capture
/generate-testcase QA-123         # agent 3: automation code
/create-pipeline github-actions   # agent 4: pipeline
```

Each agent is focused, produces a clean output, and you can review before proceeding.

---

## 4. Writing Better Prompts

### Be specific about the output format you want

```
# Vague
"Write a test for the login page"

# Specific
"Write a TestNG @Test method for the login happy path using the locators
 in LoginLocators.java. Follow the Given/When/Then comment pattern.
 Use AssertJ assertions. Class extends BaseTest."
```

---

### Anchor prompts to existing files

Instead of describing your framework in words, point to the file:

```
# Describing (slow, error-prone)
"We use TestNG with BaseTest, and locators are public static String constants..."

# Anchoring (fast, accurate)
"Read LoginPage.java and CheckoutPage.java, then write a test that covers
 the AC in QA-789 using the same patterns you see in those files."
```

---

### Use negative constraints to prevent unwanted output

```
# Without constraint — may generate unwanted boilerplate
"Create a locators file for the registration page"

# With constraint — stays focused
"Create a locators file for the registration page.
 Do NOT create a Page Object class — locators only.
 Do NOT add comments unless the XPath is fragile."
```

---

### Give the agent a reference example

```
"Generate XPath constants for the checkout page.
 Match this exact format from CartLocators.java:
   public static String BTN_CHECKOUT    = \"//button[@data-testid='checkout']\";
   public static String LBL_ITEM_COUNT  = \"//span[@class='cart-count']\";
 Same alignment, same prefix convention, same grouping style."
```

---

### For multi-step tasks, number the steps explicitly

```
"Do this in order:
 1. Read QA-234 from Jira
 2. List the acceptance criteria — stop and show me the list
 3. After I confirm, create one Xray test per criterion
 4. Do not proceed to step 3 until I say 'confirmed'"
```

This prevents the agent from racing ahead and doing something you haven't approved.

---

### Ask for a plan before execution on risky tasks

```
"Before creating anything in Jira or Xray, show me the plan:
 - How many Xray tests will be created?
 - What are the test names?
 - Which acceptance criteria map to which test?
 Then wait for my go-ahead."
```

---

## 5. Working with Agents

### Agent selection guide

| Task | Best agent |
|---|---|
| First time in a project | `framework-analyser` |
| Jira ticket → test cases | `testcase-generator` |
| Capture locators from a page | `xpath-capturer` |
| Rate existing XPaths | `xpath-analyser` |
| Clean up broken tests | `test-maintenance` |
| Jira + Xray full workflow | `xray-functional-tester` |
| Full lifecycle one command | `e2e-flow-orchestrator` |
| Read a CI/CD file | `pipeline-analyser` |
| Build a CI/CD file from scratch | `pipeline-creator` |

---

### Run framework-analyser whenever you onboard a new project

```
cd C:\Projects\NewProject
opencode
/agent framework-analyser
```

The profile it writes at `.opencode/framework-profile.json` tells every other agent:
- Exact locator format (`public static String` vs `By.xpath` vs `@FindBy`)
- Assertion library (AssertJ vs TestNG vs Hamcrest)
- Base classes to extend
- Package naming convention

Without this file, generated code will need manual correction. With it, code drops in ready to run.

---

### Chain agents for complex flows

```
# Pattern: analyse → fix → validate
/agent test-maintenance          # find broken locators
# review the report, then:
/agent xpath-analyser LoginPage.java   # validate the specific file
# review fixes, then:
/agent xpath-capturer https://staging.app/login  # re-capture fresh XPaths
```

---

### Resume a partial e2e-flow without restarting

```
# If e2e-flow was interrupted after Phase 3:
/e2e-flow QA-456 --resume phase4

# State is saved in:
.opencode/e2e-state-QA-456.json
```

---

### Tell agents what NOT to invent

```
/agent testcase-generator QA-789
"Only use Page Object methods that already exist in CheckoutPage.java.
 If a method is missing, add a // TODO comment — do not invent method bodies."
```

This is critical for code that needs to actually compile.

---

## 6. Working with Skills (Slash Commands)

### Tab-complete to discover all available skills

Type `/` then `Tab` to see every configured skill:

```
/generate-testcase
/capture-xpath
/analyse-xpath
/analyse-pipeline
/create-pipeline
/xray-create-test
/xray-update-result
/e2e-flow
```

---

### Pass extra context inline with skills

Skills accept free-form text after the arguments:

```
/capture-xpath https://staging.app/checkout
"Focus on the payment form only — ignore the order summary sidebar.
 We already have CartLocators.java for those elements."
```

---

### Bulk-update Xray results after a Maven run

Instead of updating one at a time:

```
/xray-update-result PROJ-789 --bulk
```

Paste a JSON array:
```json
[
  { "testKey": "PROJ-200", "status": "PASS" },
  { "testKey": "PROJ-201", "status": "FAIL",    "comment": "Modal not dismissed", "bug": "BUG-45" },
  { "testKey": "PROJ-202", "status": "BLOCKED", "comment": "Env down — retry tomorrow" }
]
```

---

### Import Maven results directly — fastest path to Xray update

After running `mvn test`:

```
/xray-update-result PROJ-789 --from-xml target/surefire-reports/TEST-*.xml
```

This calls `xray_import_junit_results` internally and maps Surefire class/method names to your Xray test keys via `@Description` annotations.

---

## 7. Working with MCPs

### Check which MCPs are connected at session start

At the start of any session, ask:

```
Which MCP servers are currently connected and what tools do they expose?
```

The agent will list active MCPs and their available tools. Useful for diagnosing why Jira or Xray isn't responding.

---

### Jira MCP — useful JQL patterns to know

```
# All open stories in current sprint
project = QA AND sprint in openSprints() AND issuetype = Story AND status != Done

# All stories assigned to me with no linked tests
project = QA AND assignee = currentUser() AND issue not in testsWithTests()

# All failed tests from last week
project = QA AND issuetype = "Test Execution" AND updated >= -7d
```

Use these with `/agent xray-functional-tester` to batch-process tickets.

---

### Playwright MCP — navigate to authenticated pages

Some pages require login first. Add an init sequence to your prompt:

```
/capture-xpath https://staging.app/profile
"Before capturing, navigate to /login first and log in with
 username ${TEST_USER_EMAIL} and password ${TEST_USER_PASSWORD}.
 Then navigate to /profile and capture from there."
```

---

### Playwright MCP — capture XPaths from SPAs

React/Vue/Angular apps render asynchronously. Tell the agent to wait:

```
/capture-xpath https://staging.app/dashboard
"Wait for the loading spinner to disappear (//div[@data-testid='loading-spinner'])
 before capturing any elements. The dashboard loads lazily."
```

---

### Filesystem MCP — read multiple files at once

Rather than one file at a time:

```
"Read all files matching src/test/java/pages/*Page.java
 and list every public static String locator that contains
 the word 'button' or 'btn'."
```

---

### MCP tool call fails — quick diagnostics

```
# Ask directly in the session:
"The Jira MCP failed. Can you check:
 1. Is the JIRA_URL environment variable set?
 2. Can you reach JIRA_URL/rest/api/3/myself with the current credentials?"
```

---

## 8. Model Selection

### Switch models mid-session via command palette

`Ctrl + K` → type `model` → select from list

Or set in project config to override global:

```json
"model": "claude-haiku-4-5-20251001"
```

---

### Model selection guide for QA tasks

| Task | Recommended model | Why |
|---|---|---|
| Full E2E flow | `claude-sonnet-4-6` | Balance of speed + quality |
| XPath capture (many elements) | `claude-haiku-4-5-20251001` | Fast, cheap, repetitive task |
| Framework analysis | `claude-sonnet-4-6` | Needs reasoning across many files |
| Pipeline creation | `claude-sonnet-4-6` | Complex YAML generation |
| Simple test maintenance | `claude-haiku-4-5-20251001` | Pattern-based fixes |
| Xray test step writing | `claude-sonnet-4-6` | Quality matters for test documentation |

Switch to Haiku for bulk/repetitive tasks to save cost without losing quality.

---

## 9. Context Management

### Keep the framework profile current — it's the agent's source of truth

If you add a new base class, change the assertion library, or rename a package:

```
/agent framework-analyser
```

Run it again. The stale profile causes all generators to produce wrong code.

---

### Scope your prompt to one file, one page, one ticket

```
# TOO BROAD — agent will hallucinate missing context
"Fix all the broken locators in the project"

# RIGHT SIZE — agent has everything it needs
"Fix the broken locators in LoginPage.java only.
 Use the live page at ${APP_BASE_URL}/login to validate each one."
```

---

### Paste error output directly into the session

```
# Instead of describing the error:
"The test is failing"

# Paste the actual stack trace:
"This test is failing:

java.lang.NullPointerException: Cannot invoke method click() on null element
  at LoginPage.clickLogin(LoginPage.java:45)
  at LoginTest.verifyLoginSucceeds(LoginTest.java:23)

The XPath for BTN_LOGIN is: //button[@class='btn-primary']
The live page URL is: https://staging.app/login

Fix the locator."
```

---

### Use `--resume` to continue a long flow after a break

```
# Come back the next morning and continue where you left off:
/e2e-flow QA-456 --resume phase6

# The agent reads .opencode/e2e-state-QA-456.json
# and picks up from test execution without re-doing earlier phases
```

---

## 10. QA-Specific Power Patterns

### Pattern 1 — Sprint kickoff automation

At the start of every sprint, process all new stories at once:

```
"Use jira_search_issues with JQL:
 project = QA AND sprint in openSprints() AND issuetype = Story AND status = 'To Do'

 For each story returned:
 1. Print the key and summary
 2. Count the acceptance criteria
 3. Estimate: N ACs → N Xray tests needed

 Then ask me which stories to process first."
```

---

### Pattern 2 — XPath audit before a release

```
"Read all files matching src/test/java/pages/locators/*Locators.java.
 For each file, extract all XPath constants.
 Navigate to the corresponding page on ${APP_BASE_URL}.
 Validate each XPath — report only the BROKEN and FRAGILE ones.
 Output a priority fix list."
```

---

### Pattern 3 — Test gap analysis

```
"Use jira_search_issues to find all stories in the last release (fixVersion = 'v2.4').
 Then use xray_search_tests to find all Xray tests linked to those stories.
 Report any story that has:
 - Zero tests linked → untested feature
 - All tests in TODO status → planned but not executed
 - Any test in FAIL status → known regression"
```

---

### Pattern 4 — Regression pack update after a UI change

```
"The team redesigned the navigation bar. The new HTML uses data-testid attributes.
 1. Navigate to ${APP_BASE_URL}/home via Playwright
 2. Find all navigation elements and their new XPaths
 3. Read NavigationLocators.java
 4. Show me a diff: old XPath → new XPath for each constant
 5. Ask before applying changes"
```

---

### Pattern 5 — Auto-raise Jira bugs from failed tests

```
"Read target/surefire-reports/TEST-*.xml.
 For each FAILURE element, extract:
 - Test class name
 - Test method name
 - Failure message
 - Stack trace (first 5 lines)

 For each failure, use jira_create_issue to create a Bug with:
 - Summary: [AUTOMATED] <test method> failed — <one-line error>
 - Description: full stack trace
 - Priority: High
 - Labels: automated-failure, regression"
```

---

### Pattern 6 — Jira story → complete POM class in one shot

```
/e2e-flow QA-567
"At Phase 4 (XPath capture), navigate to all pages mentioned in the story.
 Combine all locators into a single file: CheckoutFlowLocators.java.
 Group constants by page with section comments.
 At Phase 5, generate one test class that covers the end-to-end checkout flow,
 not separate classes per AC."
```

---

### Pattern 7 — Daily test health dashboard

Create a session alias for a morning standup summary:

```
"Give me today's QA health report:
 1. Use xray_search_tests with JQL: project = QA AND updated >= -1d
    → How many tests were executed yesterday?
 2. What is the PASS/FAIL breakdown?
 3. Are there any BLOCKED tests? What is blocking them?
 4. Any open bugs linked to failed test runs?
 Present as a 10-line standup summary."
```

---

## 11. Config Tips

### Override model per agent (when supported)

For expensive agents (e2e-flow) use Sonnet; for cheap agents (xpath capture) use Haiku.  
Add to project `opencode.json`:

```json
"agents": {
  "xpath-capturer": {
    "path": "agents/xpath-capturer.md",
    "model": "claude-haiku-4-5-20251001",
    "tools": ["playwright", "filesystem"]
  }
}
```

---

### Add global rules to catch common mistakes

In `~/.config/opencode/config.json`, add org-wide guardrails:

```json
"rules": [
  "Never hardcode passwords, API tokens, or usernames in generated code.",
  "Always reference test credentials via TestData class constants.",
  "Never use Thread.sleep() — always use explicit WebDriverWait.",
  "All generated Java files must compile without errors — add TODOs for missing dependencies.",
  "When in doubt about a locator, use data-testid over class names."
]
```

---

### Project rules go in opencode.json — override global

```json
"rules": [
  "This project uses JUnit 5 not TestNG — use @Test from org.junit.jupiter.api.",
  "The base URL is always read from System.getProperty('base.url').",
  "Page Object methods return the same page (fluent builder pattern)."
]
```

---

### Use `description` fields — they appear in the agent picker

When you type `/agent` and Tab, opencode shows agent descriptions. Make them useful:

```json
"agents": {
  "xpath-capturer": {
    "description": "Navigate to a URL and capture XPaths → LoginLocators.java format"
  }
}
```

---

## 12. Troubleshooting

### MCP server not starting

```powershell
# Test the Jira MCP manually in PowerShell:
$env:JIRA_URL = "https://yourcompany.atlassian.net"
$env:JIRA_USERNAME = "you@yourcompany.com"
$env:JIRA_API_TOKEN = "your-token"
npx @sooperset/mcp-atlassian

# Test Xray MCP:
node C:\NewInitiatives\opencode\xray-mcp\server.js
# If it starts, you'll see: [xray-mcp] Server started (mode: cloud, jira: ...)
```

---

### Playwright MCP can't reach the app

```
# In the opencode session:
"Try browser_navigate to ${APP_BASE_URL}.
 If it fails, try http://localhost:8080.
 Report the exact error from the browser."
```

Common causes:
- VPN not connected (staging is behind VPN)
- App not running locally
- Wrong `APP_BASE_URL` in `.env`

---

### Xray authentication fails

```powershell
# Test Xray Cloud auth directly:
$body = '{"client_id":"YOUR_ID","client_secret":"YOUR_SECRET"}'
Invoke-RestMethod -Uri "https://xray.cloud.getxray.app/api/v2/authenticate" `
  -Method POST -Body $body -ContentType "application/json"
# Should return a JWT token string
```

If it returns 401: regenerate API keys at Jira → Apps → Xray → API Keys.

---

### Generated Java code has wrong imports

The framework profile is stale. Re-run:
```
/agent framework-analyser
```

Then retry the code generation. The profile is the single source of truth for import paths and class names.

---

### Locators not found on page

```
"The XPath //button[@data-testid='submit'] returns null.
 Navigate to ${APP_BASE_URL}/checkout.
 Take a browser_snapshot and show me all buttons on the page
 with their data-testid values."
```

---

### Session is getting slow / responses getting shorter

The context window is filling up. Start a fresh session:
- File outputs persist (agents saved to disk)
- Start fresh with a scoped prompt pointing to the saved files

```
# New session — re-orient in one message:
"Continuing QA-789 from last session.
 Framework profile: .opencode/framework-profile.json (already written)
 Locators done: CheckoutLocators.java (already written)
 Next task: generate the Java test class from the Xray tests in PROJ-456"
```

---

### opencode binary not found after install

```powershell
# Check install location:
Test-Path "$env:USERPROFILE\.opencode\bin\opencode.exe"

# Check PATH:
$env:PATH -split ";" | Where-Object { $_ -like "*.opencode*" }

# If missing from PATH, add it:
$p = "$env:USERPROFILE\.opencode\bin"
[System.Environment]::SetEnvironmentVariable("PATH", "$p;" + $env:PATH, "User")
# Restart terminal
```

---

## 13. Daily Workflow Cheatsheet

### New ticket workflow (30 seconds to start)

```
cd C:\Projects\YourTestProject
Start-QA                              # load env + cd + launch opencode
/xray-create-test QA-456             # story → Xray tests (with your confirmation)
/capture-xpath https://staging/login  # browser → Java locator constants
/generate-testcase QA-456            # Xray tests → Java @Test methods
/xray-update-result PROJ-789 --from-xml target/surefire-reports/*.xml
```

---

### Full E2E (one command after framework scan)

```
/e2e-flow QA-456
# Responds to confirmation gates — no other commands needed
```

---

### Morning health check

```
"Give me a standup summary:
 - Jira: any new stories assigned to me today?
 - Xray: any test executions updated yesterday with FAIL status?
 - Any BLOCKED tests I should unblock?"
```

---

### XPath maintenance sprint

```
/agent test-maintenance           # find all broken + fragile locators
# review report, then for each file:
/analyse-xpath src/test/java/pages/LoginPage.java
/analyse-xpath src/test/java/pages/CheckoutPage.java
# apply fixes per file, then validate:
/capture-xpath https://staging/login   # re-capture fresh if needed
```

---

### Release readiness check

```
"Run a release readiness report for fixVersion = 'v3.0':
 1. How many stories are in this release?
 2. How many have linked Xray tests?
 3. What is the overall PASS/FAIL/TODO breakdown?
 4. List any story with zero tests — these are untested features.
 5. List any story with FAIL tests — these are known regressions.
 Output a go/no-go recommendation."
```

---

## Quick Reference Card

```
┌─────────────────────────────────────────────────────────────────┐
│  OPENCODE QA — QUICK REFERENCE                                  │
├──────────────────────┬──────────────────────────────────────────┤
│  INSTALL             │  powershell -File install.ps1            │
│  GLOBAL CONFIG       │  %USERPROFILE%\.config\opencode\config.json │
│  PROJECT CONFIG      │  <project-root>\opencode.json            │
│  FRAMEWORK PROFILE   │  .opencode\framework-profile.json        │
├──────────────────────┼──────────────────────────────────────────┤
│  AGENTS              │  /agent <name>                           │
│  framework-analyser  │  Map project structure (run once)        │
│  xray-functional-    │  Jira story → Xray tests → results       │
│    tester            │                                          │
│  e2e-flow-           │  Full 8-phase lifecycle orchestrator     │
│    orchestrator      │                                          │
│  testcase-generator  │  Jira ticket → Java @Test methods        │
│  xpath-capturer      │  Browser → public static String locators │
│  xpath-analyser      │  Rate + fix existing XPaths (S/A/B/C/D/F)│
│  test-maintenance    │  Audit broken locators + flaky patterns  │
│  pipeline-analyser   │  CI/CD health report                     │
│  pipeline-creator    │  Generate GitHub Actions / Jenkins YAML  │
├──────────────────────┼──────────────────────────────────────────┤
│  SKILLS              │  /skill-name [args]                      │
│  /xray-create-test   │  Story key → Xray test issues            │
│  /xray-update-result │  Push PASS/FAIL/BLOCKED to Xray          │
│  /e2e-flow           │  Full lifecycle in one command           │
│  /capture-xpath      │  URL → Java locator constants            │
│  /analyse-xpath      │  Java file → XPath reliability report    │
│  /generate-testcase  │  Jira key → Java test class              │
│  /create-pipeline    │  Generate CI/CD pipeline YAML            │
│  /analyse-pipeline   │  Audit existing pipeline file            │
├──────────────────────┼──────────────────────────────────────────┤
│  KEYBOARD            │                                          │
│  Ctrl+C              │  Stop generation                         │
│  Ctrl+K              │  Command palette (model, MCP status)     │
│  Ctrl+L              │  Clear screen                            │
│  Tab after /         │  Autocomplete skills                     │
│  ↑ / ↓               │  Message history                         │
└──────────────────────┴──────────────────────────────────────────┘
```
