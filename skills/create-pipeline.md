# Skill: /create-pipeline

## Trigger
`/create-pipeline <platform> [options]`

Examples:
- `/create-pipeline github-actions`
- `/create-pipeline gitlab-ci --browsers chrome,firefox`
- `/create-pipeline jenkins --parallel 4`
- `/create-pipeline azure-devops`

## What this skill does

1. Reads `.opencode/framework-profile.json` for Java version, build tool, test runner
2. Asks 3 questions (browser list, environment list, notification channel)
3. Activates the `pipeline-creator` agent
4. Generates a complete production-ready pipeline YAML
5. Saves it to the correct file path
6. Prints a secrets checklist for the user to configure

## Questions asked before generation

```
1. Which browsers? [chrome] / chrome+firefox / chrome+firefox+edge
2. Which environments? [staging] / staging+production
3. Notifications? [none] / slack / teams / email
```

## What is always included

- Triggers: push, PR, manual dispatch, nightly schedule (2am UTC)
- Maven parallel execution with Surefire `forkCount`
- Allure report published (even on failure)
- Screenshots uploaded on failure
- Test results XML published
- Secrets via environment variables (never hardcoded)
- Job timeout to prevent hung runners

## Secrets checklist (printed after generation)

```
Configure these secrets in your repository settings:
  ✓ APP_BASE_URL         — your staging URL
  ✓ JIRA_URL             — Atlassian URL
  ✓ JIRA_API_TOKEN       — from Atlassian account settings
  ✓ SLACK_WEBHOOK_URL    — from Slack app settings (if notifications enabled)
```

## File saved to

| Platform | File path |
|---|---|
| github-actions | `.github/workflows/test.yml` |
| gitlab-ci | `.gitlab-ci.yml` |
| jenkins | `Jenkinsfile` |
| azure-devops | `azure-pipelines.yml` |
| circleci | `.circleci/config.yml` |
