# Skill: /analyse-pipeline

## Trigger
`/analyse-pipeline <pipeline-file>`

Examples:
- `/analyse-pipeline .github/workflows/test.yml`
- `/analyse-pipeline Jenkinsfile`
- `/analyse-pipeline .gitlab-ci.yml`

## What this skill does

1. Reads the pipeline configuration file
2. Reads `pom.xml` / `build.gradle` for test plugin config
3. Activates the `pipeline-analyser` agent
4. Produces a structured health report with actionable fix list

## Output sections

```
1. Overview table (triggers, command, parallelism, cache, reporting)
2. Issues list (HIGH / MEDIUM / LOW, with exact fix suggestions)
3. Opportunities (parallelism, browser matrix, scheduling)
4. Health score (0-100)
5. Optional: auto-generate improved pipeline via /create-pipeline
```

## Example: what HIGH issues look like

```
[HIGH] No test results uploaded on failure
  Fix: Add `if: always()` to the upload-artifact step
  
[HIGH] Tests blocked if WebDriver hangs
  Fix: Add `timeout-minutes: 90` to the test job

[HIGH] No parallel execution
  Fix: Add to pom.xml Surefire plugin:
       <forkCount>2</forkCount>
       <reuseForks>true</reuseForks>
```
