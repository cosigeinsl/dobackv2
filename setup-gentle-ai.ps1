# ONE-COMMAND SETUP: PowerShell script to pull and apply gentle-ai profiles
# Usage: irm https://github.com/your-company/dobackv2/raw/main/setup-gentle-ai.ps1 | iex

param(
    [Parameter()]
    [string]$ConfigUrl = "https://github.com/your-company/dobackv2"
)

Write-Host "🚀 Setting up gentle-ai team profiles..." -ForegroundColor Green

# Detect PowerShell version
if ($PSVersionTable.PSVersion.Major -lt 7) {
    Write-Host "⚠️  PowerShell 7+ recommended, continuing with PowerShell $PSVersionTable.PSVersion..." -ForegroundColor Yellow
}

# Check prerequisites
if (-not (Get-Command git -ErrorAction SilentlyContinue)) {
    Write-Host "❌ Git is required. Install it first:" -ForegroundColor Red
    Write-Host "  winget install Git.Git"
    Write-Host "  or download from: https://git-scm.com/download/win"
    exit 1
}

if (-not (Get-Command curl -ErrorAction SilentlyContinue)) {
    Write-Host "❌ curl is required. Install it first:" -ForegroundColor Red
    Write-Host "  winget install curl"
    exit 1
}

# Install gentle-ai if not present
if (-not (Get-Command gentle-ai -ErrorAction SilentlyContinue)) {
    Write-Host "📦 Installing gentle-ai..." -ForegroundColor Yellow
    
    if (Get-Command winget -ErrorAction SilentlyContinue) {
        winget install Gentleman-Programming.gentle-ai
    } elseif (Get-Command scoop -ErrorAction SilentlyContinue) {
        scoop bucket add gentleman https://github.com/Gentleman-Programming/scoop-bucket
        scoop install gentle-ai
    } else {
        Write-Host "❌ Neither winget nor scoop found. Please install one first:" -ForegroundColor Red
        Write-Host "  winget install winget"
        Write-Host "  or scoop install scoop"
        exit 1
    }
}

Write-Host "✅ gentle-ai found or installed" -ForegroundColor Green

# Clone the config repo into temp directory
$TempDir = New-TemporaryFile | Rename-Item -NewName { $_.Name -replace '\.tmp$', '' } -PassThru | Select-Object -ExpandProperty FullName
Remove-Item $TempDir -Force -ErrorAction SilentlyContinue
New-Item -ItemType Directory -Path $TempDir | Out-Null

Write-Host "📥 Pulling configs from $ConfigUrl..." -ForegroundColor Yellow

try {
    git clone --depth 1 $ConfigUrl $TempDir | Out-Null
    if ($LASTEXITCODE -ne 0) {
        throw "Git clone failed with exit code $LASTEXITCODE"
    }
}
catch {
    Write-Host "❌ Failed to clone repo. Check URL and network." -ForegroundColor Red
    Remove-Item $TempDir -Recurse -Force -ErrorAction SilentlyContinue
    exit 1
}

Set-Location $TempDir

# Apply the cheap profile and phase overrides
Write-Host "⚙️  Applying team profiles..." -ForegroundColor Yellow
gentle-ai sync --profile cheap:openrouter/qwen/qwen3-30b-a3b:free
if ($LASTEXITCODE -ne 0) {
    Write-Host "❌ Failed to apply cheap profile" -ForegroundColor Red
    exit 1
}

gentle-ai sync --profile-phase cheap:sdd-design:anthropic/claude-sonnet-4-20250514
if ($LASTEXITCODE -ne 0) {
    Write-Host "❌ Failed to apply sdd-design phase" -ForegroundColor Red
    exit 1
}

Write-Host "✅ Profiles applied successfully!" -ForegroundColor Green

# Cleanup
Set-Location $env:USERPROFILE
Remove-Item $TempDir -Recurse -Force -ErrorAction SilentlyContinue

Write-Host "🎉 Done! Your agent is now configured with the team's profiles." -ForegroundColor Green
Write-Host "💡 In OpenCode, press Tab to switch between orchestrators." -ForegroundColor Cyan
Write-Host "💡 Use 'engram tui' to browse shared project memories." -ForegroundColor Cyan