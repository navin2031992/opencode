# Skill: /analyse-xpath

## Trigger
`/analyse-xpath <JavaFile>`

Examples:
- `/analyse-xpath src/test/java/pages/LoginPage.java`
- `/analyse-xpath src/test/java/pages/locators/CheckoutLocators.java`

## What this skill does

1. Reads the Java file and extracts all `public static String` XPath constants
2. Navigates to the relevant page via Playwright MCP
3. Tests each XPath against the live DOM
4. Scores each XPath on the S/A/B/C/D/F reliability tier
5. Suggests improvements for D and F tier XPaths
6. Optionally applies fixes to the file

## Reliability scoring guide

| Tier | Attribute used | Example |
|---|---|---|
| S | `data-testid`, `data-qa`, `data-cy` | `//button[@data-testid='submit']` |
| A | Unique `id` | `//input[@id='username']` |
| B | `aria-label`, unique visible text | `//button[normalize-space()='Login']` |
| C | `name`, `placeholder`, combined attributes | `//input[@name='email']` |
| D | Generic class, partial match, index | `//div[contains(@class,'btn')][2]` |
| F | Positional, not found | `//div[3]/span[1]` |

## Output

```
XPath Analysis Report
File: src/test/java/pages/LoginPage.java
Live URL: https://staging.yourapp.com/login
━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━
Constant             | Tier | Match | Issue & Suggestion
─────────────────────┼──────┼───────┼──────────────────────
TXT_USERNAME         |  A   |  1    | OK
TXT_PASSWORD         |  C   |  1    | Use data-testid if available
BTN_LOGIN            |  S   |  1    | Optimal
ERR_INVALID_CREDS    |  F   |  0    | NOT FOUND — try //div[@role='alert']
LNK_FORGOT_PASSWORD  |  D   |  2    | Ambiguous — use //a[@href='/reset']

Score: 2 Stable, 1 Good, 1 Acceptable, 1 Fragile, 1 Broken
Action needed: Fix 1 broken + 1 ambiguous locator
━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━

Apply fixes? (y/n)
```
