# Skill: /e2e-flow

## Trigger
`/e2e-flow <JIRA-STORY-KEY> [--resume phase<N>] [--mode playwright|maven] [--env staging|prod]`

Examples:
- `/e2e-flow PROJ-123`                            — full flow, Playwright execution
- `/e2e-flow PROJ-123 --mode maven`               — generate code, run via Maven
- `/e2e-flow PROJ-123 --resume phase5`            — resume from Phase 5 (code gen)
- `/e2e-flow PROJ-123 --env staging`              — target staging environment

## What this skill does

Runs the complete 8-phase QA lifecycle for a single Jira story. This is the single command that replaces doing 7 separate steps manually.

## The 8 phases (shown as progress bar during execution)

```
[1/8] Read Requirements      ████░░░░░░░░░░░░  Fetching PROJ-123 from Jira...
[2/8] Design Test Cases      ████████░░░░░░░░  Creating 5 Xray test cases...
[3/8] Test Plan + Execution  ████████████░░░░  Creating plan PROJ-456...
[4/8] Capture XPaths         ██████████████░░  Navigating to /login...
[5/8] Generate Java Code     ████████████████  Writing LoginFunctionalTest.java...
[6/8] Execute Tests          ████████████████  Running 5 tests via Playwright...
[7/8] Push Results to Xray   ████████████████  Updating PROJ-789 execution...
[8/8] Final Report           ████████████████  Done.
```

## Confirmation gates (you will be prompted at these points)

```
Gate 1: After Phase 1  — "Found 5 acceptance criteria. Create 5 Xray tests?"
Gate 2: After Phase 2  — "5 tests created. Create Test Plan and Execution?"
Gate 3: After Phase 4  — "Found 12 XPaths. Save to LoginLocators.java?"
Gate 4: After Phase 5  — "Code generated. Save to LoginFunctionalTest.java?"
Gate 5: After Phase 6  — "2 failures detected. Raise Jira bugs?"
```

## Resume support

If the flow is interrupted, restart from where it stopped:

```
/e2e-flow PROJ-123 --resume phase4   → skips phases 1-3, restarts XPath capture
/e2e-flow PROJ-123 --resume phase6   → skips to test execution (code already generated)
/e2e-flow PROJ-123 --resume phase7   → push existing results (tests already run)
```

The flow stores its state in `.opencode/e2e-state-PROJ-123.json` so it can resume.

## Mode: maven (CI/CD-friendly)

In `--mode maven`, Phase 6 skips Playwright execution and instead:
1. Outputs the exact Maven command to run
2. Waits for the user to paste back the surefire XML content
3. Imports it via `xray_import_junit_results`

```
Run this command to execute your tests:
  mvn test -Dtest=LoginFunctionalTest -Dbrowser=chrome -Dbase.url=https://staging.app.com

Then paste the contents of:
  target/surefire-reports/TEST-com.company.tests.LoginFunctionalTest.xml
```

## Output: final sign-off decision

```
╔══════════════════════════════════════════════════════════════════╗
║  E2E FLOW COMPLETE — PROJ-123                                    ║
╠══════════════════════════════════════════════════════════════════╣
║  Feature:     User Login                                         ║
║  Story:       PROJ-123  ← https://jira.company.com/browse/PROJ-123 ║
║  Test Plan:   PROJ-456  ← https://jira.company.com/browse/PROJ-456 ║
║  Execution:   PROJ-789  ← https://jira.company.com/browse/PROJ-789 ║
╠══════════════════════════════════════════════════════════════════╣
║  PASS:    4/5   FAIL: 1/5   BLOCKED: 0/5   Coverage: 100%       ║
╠══════════════════════════════════════════════════════════════════╣
║  Files generated:                                                ║
║    src/test/java/tests/auth/LoginFunctionalTest.java             ║
║    src/test/java/pages/locators/LoginLocators.java               ║
╠══════════════════════════════════════════════════════════════════╣
║  Defects: BUG-45 raised (TC-PROJ-123-03 failed at step 3)       ║
╠══════════════════════════════════════════════════════════════════╣
║  ⚠️  CONDITIONAL SIGN-OFF — fix BUG-45 then re-run Phase 6       ║
╚══════════════════════════════════════════════════════════════════╝
```

## Pre-requisites checklist (printed before Phase 1 starts)

```
Checking pre-requisites...
  ✓ Jira MCP connected
  ✓ Xray MCP connected
  ✓ Playwright MCP connected
  ✓ Framework profile found (.opencode/framework-profile.json)
  ✓ APP_BASE_URL set (https://staging.yourapp.com)
  ✗ XRAY_CLIENT_ID missing → add to .env, then retry

Pre-requisites failed. Fix the above and re-run /e2e-flow PROJ-123.
```
