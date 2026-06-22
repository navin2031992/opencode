# OpenCode QA Setup — Run this once to install all dependencies
# Run as: powershell -File install.ps1
# Do NOT use -ExecutionPolicy Bypass in corporate environments — use RemoteSigned policy.

Write-Host "=== OpenCode QA Automation Setup ===" -ForegroundColor Cyan

# Verify we are NOT running as Administrator (reduce blast radius)
$currentPrincipal = [Security.Principal.WindowsPrincipal][Security.Principal.WindowsIdentity]::GetCurrent()
if ($currentPrincipal.IsInRole([Security.Principal.WindowsBuiltInRole]::Administrator)) {
    Write-Host "WARNING: Running as Administrator. Installs should be done as a regular user." -ForegroundColor Red
    $cont = Read-Host "Continue anyway? (y/N)"
    if ($cont -ne 'y') { exit 1 }
}

# ── Step 1: Install OpenCode binary ───────────────────────────────────────────
# OpenCode is a standalone binary — NOT an npm package.
# Official method: curl -fsSL https://opencode.ai/install | bash   (Git Bash / WSL)
# Windows PowerShell method: download binary directly from GitHub releases.

Write-Host "`n[1/5] Installing OpenCode binary..." -ForegroundColor Yellow

$INSTALL_DIR = "$env:USERPROFILE\.opencode\bin"
New-Item -ItemType Directory -Force -Path $INSTALL_DIR | Out-Null

# Fetch latest release version from GitHub API
try {
    $release = Invoke-RestMethod -Uri "https://api.github.com/repos/anomalyco/opencode/releases/latest" -UseBasicParsing
    $VERSION  = $release.tag_name -replace '^v', ''
    $FILENAME = "opencode-windows-x64.zip"
    $URL      = "https://github.com/anomalyco/opencode/releases/download/v$VERSION/$FILENAME"

    Write-Host "  Downloading opencode v$VERSION..." -ForegroundColor Gray
    $TMP = "$env:TEMP\opencode-install"
    New-Item -ItemType Directory -Force -Path $TMP | Out-Null
    Invoke-WebRequest -Uri $URL -OutFile "$TMP\$FILENAME" -UseBasicParsing
    Expand-Archive -Path "$TMP\$FILENAME" -DestinationPath $TMP -Force
    Copy-Item "$TMP\opencode.exe" -Destination "$INSTALL_DIR\opencode.exe" -Force
    Remove-Item -Recurse -Force $TMP

    # Add install dir to user PATH if not already present
    $userPath = [System.Environment]::GetEnvironmentVariable("PATH", "User")
    if ($userPath -notlike "*$INSTALL_DIR*") {
        [System.Environment]::SetEnvironmentVariable("PATH", "$INSTALL_DIR;$userPath", "User")
        Write-Host "  Added $INSTALL_DIR to user PATH (restart terminal to take effect)" -ForegroundColor Gray
    }
    Write-Host "OK: opencode v$VERSION installed to $INSTALL_DIR\opencode.exe" -ForegroundColor Green
} catch {
    Write-Host "WARN: Auto-download failed — install manually:" -ForegroundColor Yellow
    Write-Host "  1. Go to https://github.com/anomalyco/opencode/releases/latest" -ForegroundColor White
    Write-Host "  2. Download opencode-windows-x64.zip" -ForegroundColor White
    Write-Host "  3. Extract opencode.exe to $INSTALL_DIR" -ForegroundColor White
    Write-Host "  4. Add $INSTALL_DIR to your user PATH" -ForegroundColor White
}

# ── Step 2: Install MCP npm packages ─────────────────────────────────────────
# Pinned versions — update after testing in your org
$ATLASSIAN_VERSION   = "latest"
$PLAYWRIGHT_VERSION  = "latest"
$FILESYSTEM_VERSION  = "latest"

Write-Host "`n[2/5] Installing Jira/Atlassian MCP..." -ForegroundColor Yellow
npm install -g "@sooperset/mcp-atlassian@$ATLASSIAN_VERSION" --audit
if ($?) { Write-Host "OK: @sooperset/mcp-atlassian installed" -ForegroundColor Green }

Write-Host "`n[3/5] Installing Playwright MCP + Chromium..." -ForegroundColor Yellow
npm install -g "@playwright/mcp@$PLAYWRIGHT_VERSION" --audit
npx playwright install chromium --with-deps
if ($?) { Write-Host "OK: @playwright/mcp + chromium installed" -ForegroundColor Green }

Write-Host "`n[4/5] Installing filesystem MCP..." -ForegroundColor Yellow
npm install -g "@modelcontextprotocol/server-filesystem@$FILESYSTEM_VERSION" --audit
if ($?) { Write-Host "OK: filesystem MCP installed" -ForegroundColor Green }

# ── Step 3: Install Xray MCP server dependencies ─────────────────────────────
Write-Host "`n[5/5] Installing Xray MCP server dependencies..." -ForegroundColor Yellow
$scriptDir = Split-Path -Parent $MyInvocation.MyCommand.Path
Push-Location "$scriptDir\xray-mcp"
npm install --audit
Pop-Location
if ($?) { Write-Host "OK: Xray MCP server dependencies installed" -ForegroundColor Green }

# NOTE: @agentdeskai/browser-tools-mcp (Selenium) is optional.
# Only install if your team uses Selenium Grid:
# npm install -g @agentdeskai/browser-tools-mcp --audit

# 6. Create .env from template
if (-not (Test-Path ".env")) {
    Copy-Item ".env.template" ".env"
    Write-Host "`nCreated .env from template — EDIT IT NOW with your credentials" -ForegroundColor Magenta
} else {
    Write-Host "`n.env already exists — skipping" -ForegroundColor Gray
}

# Done
Write-Host "`n=== Setup Complete ===" -ForegroundColor Cyan
Write-Host "Next steps:" -ForegroundColor White
Write-Host "  1. Edit .env with your Jira URL, email, API token, and app URL" -ForegroundColor White
Write-Host "  2. Get Anthropic API key from console.anthropic.com" -ForegroundColor White
Write-Host "  3. Run: opencode" -ForegroundColor White
Write-Host "  4. Inside opencode: /agent framework-analyser" -ForegroundColor White
Write-Host "  5. Then: /e2e-flow QA-123  (full Xray E2E flow)" -ForegroundColor White
Write-Host "  Or step by step:" -ForegroundColor White
Write-Host "     /xray-create-test QA-123  → create Xray test cases from story" -ForegroundColor White
Write-Host "     /capture-xpath https://your.app/page  → capture XPaths" -ForegroundColor White
Write-Host "     /generate-testcase QA-123  → generate Java test code" -ForegroundColor White
Write-Host "     /xray-update-result PROJ-789 PROJ-200 PASS  → push results" -ForegroundColor White
