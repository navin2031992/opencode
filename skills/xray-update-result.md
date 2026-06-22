# Skill: /xray-update-result

## Trigger
`/xray-update-result <EXECUTION-KEY> <TEST-KEY> <STATUS> [--comment "..."] [--bug BUG-KEY]`

Examples:
- `/xray-update-result PROJ-789 PROJ-200 PASS`
- `/xray-update-result PROJ-789 PROJ-201 FAIL --comment "Error toast not shown" --bug BUG-45`
- `/xray-update-result PROJ-789 PROJ-202 BLOCKED --comment "Blocked by BUG-43"`

## What this skill does

Updates the status of a single test run inside an Xray Test Execution. Optionally attaches a comment and links a defect bug.

## Valid statuses

| Status | When to use |
|---|---|
| `PASS` | Test executed successfully — all expected results confirmed |
| `FAIL` | Test executed — at least one expected result was wrong |
| `BLOCKED` | Test could not run due to a defect, environment issue, or dependency |
| `TODO` | Test not yet executed (default state) |
| `EXECUTING` | Test is currently being run (in-progress marker) |

## Steps performed

```
1. Validate execution key + test key format
2. Find the test run ID via xray_get_test_execution_results
3. Update run status via xray_update_test_run
4. Add comment if --comment provided
5. Link defect if --bug provided
6. Print confirmation with Jira URL
```

## Bulk update mode

To update multiple tests at once, provide a JSON array:

`/xray-update-result PROJ-789 --bulk`

Then paste a JSON array:
```json
[
  { "testKey": "PROJ-200", "status": "PASS",    "comment": "Verified on Chrome 120" },
  { "testKey": "PROJ-201", "status": "FAIL",    "comment": "Error toast missing", "bug": "BUG-45" },
  { "testKey": "PROJ-202", "status": "BLOCKED", "comment": "Depends on BUG-43 fix" }
]
```

## JUnit XML import mode

To import Maven Surefire results directly:

`/xray-update-result PROJ-789 --from-xml target/surefire-reports/TEST-*.xml`

This calls `xray_import_junit_results` and maps class/method names to Xray test keys via the `@Description` annotation.

## Output

```
Result Update — PROJ-789 (Sprint 14 Execution)
─────────────────────────────────────────────────────────────
PROJ-200  →  PASS     ✓ updated
PROJ-201  →  FAIL     ✓ updated | BUG-45 linked
PROJ-202  →  BLOCKED  ✓ updated

Execution summary:
  PASS:    1 / 3
  FAIL:    1 / 3
  BLOCKED: 1 / 3

View execution: https://jira.company.com/browse/PROJ-789
```
