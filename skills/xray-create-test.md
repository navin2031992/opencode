# Skill: /xray-create-test

## Trigger
`/xray-create-test <JIRA-STORY-KEY> [--type Manual|Generic|Cucumber]`

Examples:
- `/xray-create-test PROJ-123`
- `/xray-create-test PROJ-123 --type Manual`
- `/xray-create-test PROJ-123 --type Generic`

## What this skill does

Reads a Jira story and creates fully-detailed Xray Test issues — one per acceptance criterion — with step-by-step test steps in Action / Data / Expected Result format.

## Pre-requisites

- Jira MCP configured with valid credentials
- Xray MCP configured (`xray-mcp/server.js` running)
- `.env` contains `XRAY_CLIENT_ID` + `XRAY_CLIENT_SECRET` (Cloud) or `JIRA_API_TOKEN` (Server)

## Steps performed

```
1. Fetch story via jira_get_issue
2. Parse acceptance criteria (numbered list or "Acceptance Criteria" section)
3. Identify test types: happy path / negative / edge case / permission
4. Print scenario plan — ask for confirmation
5. Create Xray Test issue per scenario via xray_create_test
6. Add test steps (Action / Data / Expected Result)
7. Link each test back to the parent story
8. Print created test keys + direct Jira URLs
```

## Output

```
Created Xray Tests for PROJ-123: User Login Feature
─────────────────────────────────────────────────────────────
TC-PROJ-123-01  Happy Path   Login succeeds with valid creds    → PROJ-200
TC-PROJ-123-02  Negative     Login fails with wrong password     → PROJ-201
TC-PROJ-123-03  Edge Case    Login fails with empty username     → PROJ-202
TC-PROJ-123-04  Negative     Locked account shows error          → PROJ-203
TC-PROJ-123-05  Happy Path   Forgot password link works          → PROJ-204
─────────────────────────────────────────────────────────────
5 tests created and linked to PROJ-123

Next steps:
  /xray-create-test PROJ-123  → already done ✓
  Add to plan:  /agent xray-functional-tester → Phase 3
  Run e2e:      /e2e-flow PROJ-123
```

## Manual test step format enforced

Each test always has at least these columns:

| # | Action | Test Data | Expected Result |
|---|---|---|---|
| 1 | Navigate to login page | `${APP_BASE_URL}/login` | Login page loads with all fields visible |
| 2 | Enter valid username | `${TEST_USER_EMAIL}` — from test data config, never hardcode real credentials in Jira | Field accepts input without error |
| 3 | Enter valid password | `${TEST_USER_PASSWORD}` — from test data config | Field accepts input, characters are masked |
| 4 | Click the Login button | — | User is redirected to `/dashboard` |
| 5 | Verify page heading | — | "Welcome back" heading is visible |

## Notes

- Each acceptance criterion becomes exactly one test — do not combine
- Negative tests include the specific error message that should appear
- Edge case tests specify the exact boundary value being tested
- Use `--type Generic` for tests that will be fully automated (no manual steps needed)
