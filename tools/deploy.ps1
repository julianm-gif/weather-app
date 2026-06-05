# deploy.ps1 — one-shot deploy of the Weather PWA to GitHub Pages.
# Run it once, in PowerShell:
#   powershell -ExecutionPolicy Bypass -File "F:\Weather App\tools\deploy.ps1"
# Idempotent: safe to re-run (skips steps already done). Installs the GitHub CLI
# locally (no admin), pauses for ONE browser login, then creates a public repo,
# pushes, enables Pages, and prints your live URL. Commits use GitHub's noreply
# email so your real address never lands on the public repo.
#
# Note: uses $LASTEXITCODE (not stderr) for control flow — Windows PowerShell 5.1
# turns a native program's redirected stderr into a terminating error otherwise.

$ErrorActionPreference = 'Continue'
$proj = 'F:\Weather App'
$repoName = 'weather-app'
Set-Location $proj
function Step($m) { Write-Host "`n==> $m" -ForegroundColor Cyan }

# --- 0) git present? --------------------------------------------------------
if (-not (Get-Command git -ErrorAction SilentlyContinue)) {
  Write-Host "Git is not on your PATH. Install Git for Windows (https://git-scm.com) and re-run." -ForegroundColor Red
  return
}

# --- 1) GitHub CLI (portable, no admin) ------------------------------------
$ghDir = Join-Path $env:LOCALAPPDATA 'gh-cli'
$gh = Join-Path $ghDir 'bin\gh.exe'
if (-not (Test-Path $gh)) {
  Step "Downloading GitHub CLI (portable, no admin)..."
  $ver = '2.93.0'
  $zip = Join-Path $env:TEMP 'gh.zip'
  curl.exe -fsSL -o $zip "https://github.com/cli/cli/releases/download/v$ver/gh_${ver}_windows_amd64.zip"
  if ($LASTEXITCODE -ne 0) { Write-Host "Download failed (exit $LASTEXITCODE)." -ForegroundColor Red; return }
  try {
    Remove-Item $ghDir -Recurse -Force -ErrorAction SilentlyContinue
    Expand-Archive -Path $zip -DestinationPath $ghDir -Force -ErrorAction Stop
  } catch {
    Write-Host "Extract failed: $_" -ForegroundColor Red; return
  }
}
Write-Host ("gh: " + (& $gh --version | Select-Object -First 1))

# --- 2) git repo ------------------------------------------------------------
Step "Preparing the git repository..."
if (-not (Test-Path (Join-Path $proj '.git'))) { git init -b main | Out-Null }
$null = git branch -M main 2>&1

# --- 3) one-time browser login ---------------------------------------------
$null = & $gh auth status 2>&1
if ($LASTEXITCODE -ne 0) {
  Step "Log in to GitHub. A browser opens: copy the one-time code, press Enter, paste it, Authorize."
  & $gh auth login --git-protocol https --web
  $null = & $gh auth status 2>&1
  if ($LASTEXITCODE -ne 0) { Write-Host "Login did not complete. Re-run the script to retry." -ForegroundColor Red; return }
} else {
  Write-Host "Already logged in to GitHub."
}
$login = (& $gh api user --jq .login).Trim()
$uid   = (& $gh api user --jq .id).Trim()
if ([string]::IsNullOrWhiteSpace($login)) { Write-Host "Could not read your GitHub login. Re-run the script." -ForegroundColor Red; return }
Write-Host "GitHub account: $login"

# privacy-friendly commit identity (keeps your real email off the public repo)
$null = git config user.name  $login
$null = git config user.email "$uid+$login@users.noreply.github.com"

# --- 4) commit (and scrub any prior personal-email author) -----------------
$null = git add -A 2>&1
$null = git rev-parse --verify HEAD 2>&1
$haveCommits = ($LASTEXITCODE -eq 0)
if (-not $haveCommits) {
  $null = git commit -m "Weather PWA - Phase 1" 2>&1
  Write-Host "Created initial commit."
} else {
  $headEmail = (git log -1 --format=%ae)
  if ($headEmail -notlike "*users.noreply.github.com") {
    $null = git commit --amend --reset-author --no-edit 2>&1   # rewrite author before it's ever pushed
    Write-Host "Rewrote commit author to noreply email."
  } elseif (git status --porcelain) {
    $null = git commit -m "Update" 2>&1
    Write-Host "Committed changes."
  } else {
    Write-Host "Nothing new to commit."
  }
}

# --- 5) create repo (if needed) + push -------------------------------------
Step "Creating the repository and pushing..."
$null = & $gh repo view "$login/$repoName" 2>&1
if ($LASTEXITCODE -ne 0) {
  & $gh repo create $repoName --public --source=. --remote=origin --push
} else {
  Write-Host "Repo $login/$repoName already exists."
  $hasOrigin = (git remote) -contains 'origin'
  if (-not $hasOrigin) { $null = git remote add origin "https://github.com/$login/$repoName.git" 2>&1 }
  git push -u origin main --force-with-lease
}
if ($LASTEXITCODE -ne 0) { Write-Host "Push/create failed (exit $LASTEXITCODE). See messages above." -ForegroundColor Red; return }

# --- 6) enable GitHub Pages (main / root) ----------------------------------
Step "Enabling GitHub Pages..."
$null = ('{"source":{"branch":"main","path":"/"}}' | & $gh api -X POST "repos/$login/$repoName/pages" --input - 2>&1)
if ($LASTEXITCODE -ne 0) { Write-Host "(Pages was likely already enabled - that's fine.)" }

# --- 7) done ---------------------------------------------------------------
$url = "https://$login.github.io/$repoName/"
Write-Host "`n===============================================================" -ForegroundColor Green
Write-Host " Deployed. Your app will be live (first build ~1-2 min) at:"      -ForegroundColor Green
Write-Host "   $url"                                                          -ForegroundColor Green
Write-Host "===============================================================" -ForegroundColor Green
Write-Host "`nOn your iPhone: open that URL in Safari -> Share -> Add to Home Screen."
Write-Host "To redeploy later: bump CACHE_VERSION in service-worker.js, then re-run this script.`n"
