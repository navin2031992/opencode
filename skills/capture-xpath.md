# Skill: /capture-xpath

## Trigger
`/capture-xpath <URL> [page-name]`

Examples:
- `/capture-xpath https://staging.yourapp.com/login`
- `/capture-xpath https://staging.yourapp.com/checkout CheckoutPage`

## What this skill does

1. Launches Playwright MCP and navigates to the URL
2. Captures all interactive elements and their XPaths
3. Names each constant using the `TYPE_DESCRIPTION` convention
4. Validates every XPath exists on the live page
5. Outputs a complete Java locators class

## Steps performed

```
Step 1: Launch browser via Playwright MCP
Step 2: Navigate to the provided URL
Step 3: Wait for page load (network idle)
Step 4: Snapshot accessibility tree
Step 5: Identify all interactive elements
Step 6: Build stable XPaths (prefer data-testid > id > aria-label > text)
Step 7: Validate each XPath with browser_evaluate
Step 8: Name each constant: BTN_ TXT_ LBL_ DDL_ LNK_ CHK_ etc.
Step 9: Output Java class AND save to src/test/java/pages/locators/
```

## Output format

```java
package com.company.pages.locators;

/**
 * XPaths for: Login Page
 * URL: https://staging.yourapp.com/login
 * Captured: 2026-06-22
 * Agent: xpath-capturer
 */
public class LoginPageLocators {

    // ── Authentication Form ───────────────────────────────────────────────────
    public static String TXT_USERNAME         = "//input[@id='username']";
    public static String TXT_PASSWORD         = "//input[@type='password']";
    public static String BTN_LOGIN            = "//button[@data-testid='login-submit']";
    public static String BTN_GOOGLE_SIGNIN    = "//button[@aria-label='Sign in with Google']";

    // ── Validation Messages ───────────────────────────────────────────────────
    public static String ERR_INVALID_CREDS    = "//div[@data-testid='login-error']";
    public static String ERR_REQUIRED_FIELD   = "//span[contains(@class,'field-error')]";

    // ── Navigation ────────────────────────────────────────────────────────────
    public static String LNK_FORGOT_PASSWORD  = "//a[@href='/reset-password']";
    public static String LNK_CREATE_ACCOUNT   = "//a[@href='/register']";

}
```

## Reliability indicators

After output, a summary table is shown:
```
XPATH VALIDATION REPORT
Total captured:  12
Stable (S/A):    8
Acceptable (B/C): 3  
Fragile (D):     1   ← Review these
Broken (F):      0
```

## Notes

- Run `/analyse-xpath <File>` afterwards to get a full reliability report
- If page requires login, set session cookies in `.env` as `APP_SESSION_COOKIE`
- For SPAs, the agent waits for Vue/React to finish rendering before capturing
