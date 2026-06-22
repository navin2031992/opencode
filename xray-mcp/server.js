/**
 * Xray MCP Server
 * Wraps the Xray Cloud REST API (v2) and Xray Server/DC REST API (v1).
 * Set XRAY_MODE=cloud (default) or XRAY_MODE=server in your environment.
 *
 * Cloud API docs: https://docs.getxray.app/display/XRAYCLOUD/REST+API
 * Server API docs: https://docs.getxray.app/display/XRAY/REST+API
 */

import { Server } from "@modelcontextprotocol/sdk/server/index.js";
import { StdioServerTransport } from "@modelcontextprotocol/sdk/server/stdio.js";
import {
  CallToolRequestSchema,
  ListToolsRequestSchema,
} from "@modelcontextprotocol/sdk/types.js";
import fetch from "node-fetch";

// ── Config ────────────────────────────────────────────────────────────────────

const MODE          = process.env.XRAY_MODE          || "cloud";
const CLIENT_ID     = process.env.XRAY_CLIENT_ID     || "";
const CLIENT_SECRET = process.env.XRAY_CLIENT_SECRET || "";
const JIRA_EMAIL    = process.env.JIRA_EMAIL         || "";
const JIRA_TOKEN    = process.env.JIRA_API_TOKEN     || "";

// ── Startup validation ────────────────────────────────────────────────────────

const JIRA_URL_RAW = process.env.JIRA_URL || "";

function validateJiraUrl(raw) {
  if (!raw) throw new Error("JIRA_URL env variable is required");
  let parsed;
  try { parsed = new URL(raw); } catch { throw new Error(`JIRA_URL is not a valid URL: "${raw}"`); }
  if (parsed.protocol !== "https:") throw new Error(`JIRA_URL must use https — got "${parsed.protocol}"`);
  if (parsed.username || parsed.password) throw new Error("JIRA_URL must not embed credentials");
  return parsed.origin; // strips any trailing path, query string, or fragment
}

const JIRA_URL   = validateJiraUrl(JIRA_URL_RAW);
const CLOUD_BASE = "https://xray.cloud.getxray.app/api/v2";
const SERVER_BASE = `${JIRA_URL}/rest/raven/1.0`;

if (MODE !== "cloud" && MODE !== "server") {
  throw new Error(`XRAY_MODE must be "cloud" or "server" — got "${MODE}"`);
}
if (MODE === "cloud" && (!CLIENT_ID || !CLIENT_SECRET)) {
  throw new Error("XRAY_CLIENT_ID and XRAY_CLIENT_SECRET are required in cloud mode");
}
if (MODE === "server" && (!JIRA_EMAIL || !JIRA_TOKEN)) {
  throw new Error("JIRA_EMAIL and JIRA_API_TOKEN are required in server mode");
}

// ── Input validation helpers ──────────────────────────────────────────────────

const ISSUE_KEY_RE = /^[A-Z][A-Z0-9_]{0,9}-[0-9]{1,6}$/;
const PROJ_KEY_RE  = /^[A-Z][A-Z0-9_]{0,9}$/;
const FETCH_TIMEOUT_MS = 30_000;
const MAX_COMMENT_LEN  = 5_000;
const MAX_SUMMARY_LEN  = 500;
const MAX_XML_BYTES    = 5 * 1024 * 1024; // 5 MB

function assertIssueKey(key, fieldName = "issueKey") {
  if (!key || !ISSUE_KEY_RE.test(key)) {
    throw new Error(`Invalid ${fieldName} "${key}" — expected format like QA-123`);
  }
}

function assertProjectKey(key, fieldName = "projectKey") {
  if (!key || !PROJ_KEY_RE.test(key)) {
    throw new Error(`Invalid ${fieldName} "${key}" — expected letters/digits e.g. QA`);
  }
}

function assertIssueKeys(keys, fieldName) {
  if (!Array.isArray(keys)) throw new Error(`${fieldName} must be an array`);
  keys.forEach((k, i) => assertIssueKey(k, `${fieldName}[${i}]`));
}

function sanitizeText(value, fieldName, maxLen) {
  if (typeof value !== "string") throw new Error(`${fieldName} must be a string`);
  const trimmed = value.trim();
  if (trimmed.length === 0) throw new Error(`${fieldName} must not be empty`);
  if (trimmed.length > maxLen) throw new Error(`${fieldName} exceeds max length of ${maxLen}`);
  return trimmed;
}

function stripXmlDoctypes(xml) {
  // Remove DOCTYPE declarations to prevent XXE attacks before sending to Xray API
  return xml
    .replace(/<!DOCTYPE[^>[]*(?:\[[^\]]*\])?>/gi, "")
    .replace(/<!ENTITY\s[^>]*>/gi, "");
}

const VALID_STATUSES = new Set(["PASS", "FAIL", "TODO", "EXECUTING", "BLOCKED"]);

// ── Auth helpers ──────────────────────────────────────────────────────────────

let cachedToken     = null;
let tokenExpiresAt  = 0;

let tokenRefreshPromise = null;

async function getCloudToken() {
  if (cachedToken && Date.now() < tokenExpiresAt) return cachedToken;
  // Collapse concurrent callers into a single refresh request (prevents token storms)
  if (!tokenRefreshPromise) {
    tokenRefreshPromise = (async () => {
      const controller = new AbortController();
      const timer = setTimeout(() => controller.abort(), FETCH_TIMEOUT_MS);
      try {
        const res = await fetch(`${CLOUD_BASE}/authenticate`, {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ client_id: CLIENT_ID, client_secret: CLIENT_SECRET }),
          signal: controller.signal,
        });
        if (!res.ok) {
          // Do NOT expose the response body — it may echo credentials back
          throw new Error(`Xray authentication failed (HTTP ${res.status})`);
        }
        cachedToken    = await res.json();
        tokenExpiresAt = Date.now() + 55 * 60 * 1000;
      } finally {
        clearTimeout(timer);
        tokenRefreshPromise = null;
      }
    })();
  }
  await tokenRefreshPromise;
  return cachedToken;
}

async function headers() {
  if (MODE === "cloud") {
    const token = await getCloudToken();
    return { Authorization: `Bearer ${token}`, "Content-Type": "application/json" };
  }
  const creds = Buffer.from(`${JIRA_EMAIL}:${JIRA_TOKEN}`).toString("base64");
  return { Authorization: `Basic ${creds}`, "Content-Type": "application/json" };
}

async function xrayFetch(path, options = {}) {
  const base = MODE === "cloud" ? CLOUD_BASE : SERVER_BASE;
  const url  = `${base}${path}`;
  const h    = await headers();
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), FETCH_TIMEOUT_MS);
  let res;
  try {
    res = await fetch(url, {
      ...options,
      headers: { ...h, ...(options.headers || {}) },
      signal: controller.signal,
    });
  } catch (err) {
    clearTimeout(timer);
    if (err.name === "AbortError") throw new Error("Xray API request timed out");
    throw new Error(`Xray API network error: ${err.message}`);
  }
  clearTimeout(timer);
  const text = await res.text();
  if (!res.ok) {
    // Log full detail for ops, return sanitised message to caller
    console.error(`[xray-mcp] API error ${res.status} for ${options.method || "GET"} ${path}: ${text}`);
    throw new Error(`Xray API returned HTTP ${res.status} — check server logs for details`);
  }
  try { return JSON.parse(text); } catch { return text; }
}

async function jiraFetch(path, options = {}) {
  const url  = `${JIRA_URL}${path}`;
  const h    = await headers();
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), FETCH_TIMEOUT_MS);
  let res;
  try {
    res = await fetch(url, {
      ...options,
      headers: { ...h, ...(options.headers || {}) },
      signal: controller.signal,
    });
  } catch (err) {
    clearTimeout(timer);
    if (err.name === "AbortError") throw new Error("Jira API request timed out");
    throw new Error(`Jira API network error: ${err.message}`);
  }
  clearTimeout(timer);
  if (!res.ok) {
    console.error(`[xray-mcp] Jira error ${res.status} for ${options.method || "GET"} ${path}: ${await res.text()}`);
    throw new Error(`Jira API returned HTTP ${res.status} — check server logs for details`);
  }
  const text = await res.text();
  try { return JSON.parse(text); } catch { return text; }
}

// ── Tool definitions ──────────────────────────────────────────────────────────

const TOOLS = [
  {
    name: "xray_get_test",
    description: "Get an Xray Test issue by Jira issue key (e.g. QA-42)",
    inputSchema: {
      type: "object",
      properties: { issueKey: { type: "string", description: "Jira issue key e.g. QA-42" } },
      required: ["issueKey"],
    },
  },
  {
    name: "xray_search_tests",
    description: "Search Xray Tests using JQL. Returns test list with steps.",
    inputSchema: {
      type: "object",
      properties: {
        jql: { type: "string", description: "JQL query e.g. 'project = QA AND labels = login'" },
        limit: { type: "number", description: "Max results (default 50)" },
      },
      required: ["jql"],
    },
  },
  {
    name: "xray_create_test",
    description: "Create a new Xray Test issue linked to a Jira story",
    inputSchema: {
      type: "object",
      properties: {
        projectKey:    { type: "string", description: "Jira project key e.g. QA" },
        summary:       { type: "string", description: "Test summary / title" },
        description:   { type: "string", description: "Test description" },
        testType:      { type: "string", enum: ["Manual", "Generic", "Cucumber"], description: "Test type" },
        steps:         {
          type: "array",
          description: "Test steps (for Manual tests)",
          items: {
            type: "object",
            properties: {
              action:         { type: "string" },
              data:           { type: "string" },
              expectedResult: { type: "string" },
            },
            required: ["action", "expectedResult"],
          },
        },
        labels:        { type: "array", items: { type: "string" }, description: "Labels e.g. ['regression','login']" },
        priority:      { type: "string", enum: ["Highest","High","Medium","Low","Lowest"] },
        storyKey:      { type: "string", description: "Jira story key to link this test to (creates 'tests' link)" },
      },
      required: ["projectKey", "summary", "testType"],
    },
  },
  {
    name: "xray_update_test_steps",
    description: "Replace all steps on an existing Manual Xray Test",
    inputSchema: {
      type: "object",
      properties: {
        issueKey: { type: "string" },
        steps: {
          type: "array",
          items: {
            type: "object",
            properties: {
              action:         { type: "string" },
              data:           { type: "string" },
              expectedResult: { type: "string" },
            },
            required: ["action", "expectedResult"],
          },
        },
      },
      required: ["issueKey", "steps"],
    },
  },
  {
    name: "xray_create_test_plan",
    description: "Create an Xray Test Plan and optionally add tests to it",
    inputSchema: {
      type: "object",
      properties: {
        projectKey:  { type: "string" },
        summary:     { type: "string", description: "Test plan title" },
        description: { type: "string" },
        testKeys:    { type: "array", items: { type: "string" }, description: "Test issue keys to add to this plan" },
        version:     { type: "string", description: "Fix version / sprint name" },
      },
      required: ["projectKey", "summary"],
    },
  },
  {
    name: "xray_create_test_execution",
    description: "Create an Xray Test Execution (a test run) under a Test Plan",
    inputSchema: {
      type: "object",
      properties: {
        projectKey:   { type: "string" },
        summary:      { type: "string", description: "Execution title e.g. 'Regression Run — Sprint 14'" },
        testPlanKey:  { type: "string", description: "Test Plan issue key" },
        testKeys:     { type: "array", items: { type: "string" }, description: "Specific test keys to execute (subset of plan)" },
        environment:  { type: "string", description: "Test environment e.g. 'Staging'" },
        assignee:     { type: "string", description: "Jira user account ID" },
      },
      required: ["projectKey", "summary"],
    },
  },
  {
    name: "xray_update_test_run",
    description: "Update the status of a test run inside a Test Execution",
    inputSchema: {
      type: "object",
      properties: {
        testExecutionKey: { type: "string", description: "Test Execution issue key e.g. QA-99" },
        testKey:          { type: "string", description: "Test issue key e.g. QA-42" },
        status:           { type: "string", enum: ["PASS", "FAIL", "TODO", "EXECUTING", "BLOCKED"], description: "New status" },
        comment:          { type: "string", description: "Comment / failure note" },
        defects:          { type: "array", items: { type: "string" }, description: "Bug issue keys to link e.g. ['BUG-12']" },
        evidencePaths:    { type: "array", items: { type: "string" }, description: "Local screenshot paths to attach" },
      },
      required: ["testExecutionKey", "testKey", "status"],
    },
  },
  {
    name: "xray_import_junit_results",
    description: "Import JUnit/Surefire XML test results into an Xray Test Execution",
    inputSchema: {
      type: "object",
      properties: {
        xmlContent:       { type: "string", description: "Content of the JUnit XML file" },
        testExecutionKey: { type: "string", description: "Existing Test Execution key to update (optional — creates new if omitted)" },
        projectKey:       { type: "string", description: "Project key (required when creating new execution)" },
        testPlanKey:      { type: "string", description: "Test Plan key to associate" },
      },
      required: ["xmlContent"],
    },
  },
  {
    name: "xray_get_test_execution_results",
    description: "Get all test run results from a Test Execution",
    inputSchema: {
      type: "object",
      properties: {
        testExecutionKey: { type: "string" },
      },
      required: ["testExecutionKey"],
    },
  },
  {
    name: "xray_get_test_plan_tests",
    description: "List all tests in a Test Plan with their last run status",
    inputSchema: {
      type: "object",
      properties: {
        testPlanKey: { type: "string" },
      },
      required: ["testPlanKey"],
    },
  },
  {
    name: "xray_link_test_to_requirement",
    description: "Create a Jira 'Tests' issue link between a test and a story/requirement",
    inputSchema: {
      type: "object",
      properties: {
        testKey:        { type: "string", description: "Xray Test issue key" },
        requirementKey: { type: "string", description: "Story/requirement issue key" },
      },
      required: ["testKey", "requirementKey"],
    },
  },
];

// ── Tool handlers ─────────────────────────────────────────────────────────────

async function handleTool(name, args) {
  switch (name) {

    case "xray_get_test": {
      assertIssueKey(args.issueKey);
      // Use URLSearchParams so the key is always properly encoded — prevents JQL injection
      const jql = new URLSearchParams({ jql: `issue = ${args.issueKey}` });
      if (MODE === "cloud") return xrayFetch(`/tests?${jql}`);
      return xrayFetch(`/api/test?${new URLSearchParams({ keys: args.issueKey })}`);
    }

    case "xray_search_tests": {
      const rawJql = sanitizeText(args.jql, "jql", 1000);
      const limit  = Math.min(Math.max(1, args.limit || 50), 200);
      const params = new URLSearchParams({ jql: rawJql, limit: String(limit) });
      if (MODE === "cloud") return xrayFetch(`/tests?${params}`);
      return xrayFetch(`/api/test?${params}`);
    }

    case "xray_create_test": {
      assertProjectKey(args.projectKey);
      const summary     = sanitizeText(args.summary, "summary", MAX_SUMMARY_LEN);
      const description = args.description ? sanitizeText(args.description, "description", 5000) : "";
      if (args.storyKey) assertIssueKey(args.storyKey, "storyKey");
      if (args.labels) {
        if (!Array.isArray(args.labels)) throw new Error("labels must be an array");
        args.labels.forEach((l, i) => {
          if (!/^[\w\-\.]+$/.test(l)) throw new Error(`labels[${i}] contains invalid characters`);
        });
      }

      const issueBody = {
        fields: {
          project:     { key: args.projectKey },
          summary,
          description,
          issuetype:   { name: "Test" },
          priority:    args.priority ? { name: args.priority } : { name: "Medium" },
          labels:      args.labels || [],
        },
      };
      const issue    = await jiraFetch("/rest/api/3/issue", { method: "POST", body: JSON.stringify(issueBody) });
      const issueKey = issue.key;
      assertIssueKey(issueKey, "created issueKey"); // sanity-check the key Jira returned

      if (args.testType === "Manual" && args.steps?.length) {
        const stepsPayload = {
          steps: args.steps.map((s, i) => ({
            index:          i + 1,
            action:         sanitizeText(s.action, `steps[${i}].action`, 2000),
            data:           s.data ? s.data.trim().slice(0, 2000) : "",
            expectedResult: sanitizeText(s.expectedResult, `steps[${i}].expectedResult`, 2000),
          })),
        };
        if (MODE === "cloud") {
          await xrayFetch(`/tests/${encodeURIComponent(issueKey)}/steps`, {
            method: "POST", body: JSON.stringify(stepsPayload),
          });
        } else {
          await xrayFetch(`/api/test/${encodeURIComponent(issueKey)}/step`, {
            method: "POST", body: JSON.stringify(stepsPayload.steps[0]),
          });
        }
      }

      if (args.storyKey) {
        await jiraFetch("/rest/api/3/issueLink", {
          method: "POST",
          body: JSON.stringify({
            type:         { name: "Tests" },
            inwardIssue:  { key: issueKey },
            outwardIssue: { key: args.storyKey },
          }),
        });
      }

      return { issueKey, url: `${JIRA_URL}/browse/${issueKey}`, status: "created" };
    }

    case "xray_update_test_steps": {
      assertIssueKey(args.issueKey);
      const steps = args.steps.map((s, i) => ({
        index:          i + 1,
        action:         sanitizeText(s.action, `steps[${i}].action`, 2000),
        data:           s.data ? s.data.trim().slice(0, 2000) : "",
        expectedResult: sanitizeText(s.expectedResult, `steps[${i}].expectedResult`, 2000),
      }));
      const encodedKey = encodeURIComponent(args.issueKey);
      if (MODE === "cloud") {
        await xrayFetch(`/tests/${encodedKey}/steps`, { method: "DELETE" });
        return xrayFetch(`/tests/${encodedKey}/steps`, { method: "POST", body: JSON.stringify({ steps }) });
      }
      return xrayFetch(`/api/test/${encodedKey}/step`, { method: "PUT", body: JSON.stringify(steps) });
    }

    case "xray_create_test_plan": {
      assertProjectKey(args.projectKey);
      const summary = sanitizeText(args.summary, "summary", MAX_SUMMARY_LEN);
      if (args.testKeys) assertIssueKeys(args.testKeys, "testKeys");

      const body = {
        fields: {
          project:   { key: args.projectKey },
          summary,
          issuetype: { name: "Test Plan" },
          ...(args.description ? { description: sanitizeText(args.description, "description", 5000) } : {}),
          ...(args.version ? { fixVersions: [{ name: args.version.slice(0, 100) }] } : {}),
        },
      };
      const plan    = await jiraFetch("/rest/api/3/issue", { method: "POST", body: JSON.stringify(body) });
      const planKey = plan.key;
      assertIssueKey(planKey, "created planKey");

      if (args.testKeys?.length) {
        if (MODE === "cloud") {
          await xrayFetch(`/testplans/${encodeURIComponent(planKey)}/tests`, {
            method: "POST", body: JSON.stringify({ add: args.testKeys }),
          });
        } else {
          await xrayFetch(`/api/testplan/${encodeURIComponent(planKey)}/test`, {
            method: "POST", body: JSON.stringify({ add: args.testKeys }),
          });
        }
      }

      return { planKey, url: `${JIRA_URL}/browse/${planKey}`, testCount: args.testKeys?.length || 0 };
    }

    case "xray_create_test_execution": {
      assertProjectKey(args.projectKey);
      const summary = sanitizeText(args.summary, "summary", MAX_SUMMARY_LEN);
      if (args.testPlanKey) assertIssueKey(args.testPlanKey, "testPlanKey");
      if (args.testKeys) assertIssueKeys(args.testKeys, "testKeys");

      const fields = {
        project:   { key: args.projectKey },
        summary,
        issuetype: { name: "Test Execution" },
        ...(args.assignee ? { assignee: { id: String(args.assignee).slice(0, 128) } } : {}),
      };
      if (args.testPlanKey) fields["Test Plan"] = [{ key: args.testPlanKey }];

      const exec    = await jiraFetch("/rest/api/3/issue", { method: "POST", body: JSON.stringify({ fields }) });
      const execKey = exec.key;
      assertIssueKey(execKey, "created execKey");

      if (args.testKeys?.length) {
        if (MODE === "cloud") {
          await xrayFetch(`/testexecutions/${encodeURIComponent(execKey)}/tests`, {
            method: "POST", body: JSON.stringify({ add: args.testKeys }),
          });
        } else {
          await xrayFetch(`/api/testexec/${encodeURIComponent(execKey)}/test`, {
            method: "POST", body: JSON.stringify({ add: args.testKeys }),
          });
        }
      }

      return { execKey, url: `${JIRA_URL}/browse/${execKey}` };
    }

    case "xray_update_test_run": {
      assertIssueKey(args.testExecutionKey, "testExecutionKey");
      assertIssueKey(args.testKey, "testKey");
      if (!VALID_STATUSES.has(args.status)) {
        throw new Error(`status must be one of: ${[...VALID_STATUSES].join(", ")}`);
      }
      const comment = args.comment ? sanitizeText(args.comment, "comment", MAX_COMMENT_LEN) : undefined;
      if (args.defects) assertIssueKeys(args.defects, "defects");

      if (MODE === "cloud") {
        const params  = new URLSearchParams({ testIssueKey: args.testKey });
        const runsRes = await xrayFetch(
          `/testexecutions/${encodeURIComponent(args.testExecutionKey)}/testruns?${params}`
        );
        const runId = runsRes?.results?.[0]?.id;
        if (!runId) throw new Error(`No test run found for ${args.testKey} in ${args.testExecutionKey}`);

        await xrayFetch(`/testruns/${encodeURIComponent(String(runId))}/status`, {
          method: "PUT", body: JSON.stringify({ status: args.status }),
        });
        if (comment) {
          await xrayFetch(`/testruns/${encodeURIComponent(String(runId))}/comment`, {
            method: "PUT", body: JSON.stringify({ comment }),
          });
        }
        if (args.defects?.length) {
          await xrayFetch(`/testruns/${encodeURIComponent(String(runId))}/defects`, {
            method: "POST", body: JSON.stringify({ add: args.defects }),
          });
        }
        return { runId, status: args.status, updated: true };
      }

      return xrayFetch(`/api/testrun`, {
        method: "PUT",
        body: JSON.stringify({
          testExecIssueKey: args.testExecutionKey,
          testIssueKey:     args.testKey,
          status:           args.status,
          comment:          comment || "",
          defects:          args.defects || [],
        }),
      });
    }

    case "xray_import_junit_results": {
      if (typeof args.xmlContent !== "string" || args.xmlContent.trim().length === 0) {
        throw new Error("xmlContent must be a non-empty string");
      }
      if (Buffer.byteLength(args.xmlContent, "utf8") > MAX_XML_BYTES) {
        throw new Error(`xmlContent exceeds maximum allowed size of ${MAX_XML_BYTES / 1024 / 1024} MB`);
      }
      const safeXml = stripXmlDoctypes(args.xmlContent);

      const params = new URLSearchParams();
      if (args.testExecutionKey) { assertIssueKey(args.testExecutionKey, "testExecutionKey"); params.append("testExecKey", args.testExecutionKey); }
      if (args.projectKey)       { assertProjectKey(args.projectKey);                         params.append("projectKey",  args.projectKey); }
      if (args.testPlanKey)      { assertIssueKey(args.testPlanKey, "testPlanKey");           params.append("testPlanKey", args.testPlanKey); }

      const base = MODE === "cloud" ? CLOUD_BASE : SERVER_BASE;
      const path = `/import/execution/junit?${params}`;
      const h    = await headers();

      const controller = new AbortController();
      const timer = setTimeout(() => controller.abort(), FETCH_TIMEOUT_MS);
      let res;
      try {
        res = await fetch(`${base}${path}`, {
          method: "POST",
          headers: { ...h, "Content-Type": "text/xml" },
          body: safeXml,
          signal: controller.signal,
        });
      } catch (err) {
        clearTimeout(timer);
        if (err.name === "AbortError") throw new Error("JUnit import request timed out");
        throw new Error(`JUnit import network error: ${err.message}`);
      }
      clearTimeout(timer);
      const text = await res.text();
      if (!res.ok) {
        console.error(`[xray-mcp] JUnit import error ${res.status}: ${text}`);
        throw new Error(`JUnit import failed with HTTP ${res.status} — check server logs`);
      }
      try { return JSON.parse(text); } catch { return { raw: text }; }
    }

    case "xray_get_test_execution_results": {
      assertIssueKey(args.testExecutionKey, "testExecutionKey");
      if (MODE === "cloud") return xrayFetch(`/testexecutions/${encodeURIComponent(args.testExecutionKey)}/testruns`);
      return xrayFetch(`/api/testexec/${encodeURIComponent(args.testExecutionKey)}/test`);
    }

    case "xray_get_test_plan_tests": {
      assertIssueKey(args.testPlanKey, "testPlanKey");
      if (MODE === "cloud") return xrayFetch(`/testplans/${encodeURIComponent(args.testPlanKey)}/tests`);
      return xrayFetch(`/api/testplan/${encodeURIComponent(args.testPlanKey)}/test`);
    }

    case "xray_link_test_to_requirement": {
      assertIssueKey(args.testKey, "testKey");
      assertIssueKey(args.requirementKey, "requirementKey");
      await jiraFetch("/rest/api/3/issueLink", {
        method: "POST",
        body: JSON.stringify({
          type:         { name: "Tests" },
          inwardIssue:  { key: args.testKey },
          outwardIssue: { key: args.requirementKey },
        }),
      });
      return { linked: true, testKey: args.testKey, requirementKey: args.requirementKey };
    }

    default:
      throw new Error(`Unknown tool: ${name}`);
  }
}

// ── MCP server wiring ─────────────────────────────────────────────────────────

const server = new Server(
  { name: "xray-mcp-server", version: "1.0.0" },
  { capabilities: { tools: {} } }
);

server.setRequestHandler(ListToolsRequestSchema, async () => ({ tools: TOOLS }));

server.setRequestHandler(CallToolRequestSchema, async (request) => {
  const { name, arguments: args } = request.params;
  try {
    const result = await handleTool(name, args || {});
    return {
      content: [{ type: "text", text: JSON.stringify(result, null, 2) }],
    };
  } catch (err) {
    // Log full error internally; return a message that cannot leak credentials or stack traces
    console.error(`[xray-mcp] Tool "${name}" failed: ${err.message}`);
    return {
      content: [{ type: "text", text: `Error in ${name}: ${err.message}` }],
      isError: true,
    };
  }
});

const transport = new StdioServerTransport();
await server.connect(transport);
// Log mode only — never log credentials or URLs at startup
console.error(`[xray-mcp] Server started (mode: ${MODE}, jira: ${new URL(JIRA_URL).hostname})`);
