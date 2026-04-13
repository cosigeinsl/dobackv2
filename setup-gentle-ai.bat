# ONE-COMMAND SETUP: Batch script for Windows users
# Usage: setup-gentle-ai.bat

@echo off
setlocal enabledelayedexpansion

echo 🚀 Setting up gentle-ai team profiles...

:: Check prerequisites
where git >nul 2>&1
if %errorlevel% neq 0 (
    echo ❌ Git is required. Install it first:
    echo   winget install Git.Git
    echo   or download from: https://git-scm.com/download/win
    pause
    exit /b 1
)

where curl >nul 2>&1
if %errorlevel% neq 0 (
    echo ❌ curl is required. Install it first:
    echo   winget install curl
    pause
    exit /b 1
)

:: Install gentle-ai if not present
gentle-ai --version >nul 2>&1
if %errorlevel% neq 0 (
    echo 📦 Installing gentle-ai...
    
    where winget >nul 2>&1
    if %errorlevel% equ 0 (
        winget install Gentleman-Programming.gentle-ai
        if !errorlevel! neq 0 (
            echo ❌ winget failed. Trying scoop...
            goto :try_scoop
        )
    ) else (
        :try_scoop
        where scoop >nul 2>&1
        if %errorlevel% equ 0 (
            scoop bucket add gentleman https://github.com/Gentleman-Programming/scoop-bucket
            scoop install gentle-ai
            if !errorlevel! neq 0 (
                echo ❌ Neither winget nor scoop found. Please install one first:
                echo   winget install winget
                echo   or scoop install scoop
                pause
                exit /b 1
            )
        ) else (
            echo ❌ Neither winget nor scoop found. Please install one first:
            echo   winget install winget
            echo   or scoop install scoop
            pause
            exit /b 1
        )
    )
)

echo ✅ gentle-ai found or installed

:: Clone the config repo into temp directory
set CONFIG_URL=https://github.com/your-company/dobackv2
set TEMP_DIR=%TEMP%\gentle-ai-setup-%RANDOM%

echo 📥 Pulling configs from %CONFIG_URL%...

git clone --depth 1 %CONFIG_URL% %TEMP_DIR% >nul 2>&1
if %errorlevel% neq 0 (
    echo ❌ Failed to clone repo. Check URL and network.
    rmdir /s /q %TEMP_DIR% >nul 2>&1
    pause
    exit /b 1
)

cd %TEMP_DIR%

:: Apply the cheap profile and phase overrides
echo ⚙️  Applying team profiles...
gentle-ai sync --profile cheap:openrouter/qwen/qwen3-30b-a3b:free
if %errorlevel% neq 0 (
    echo ❌ Failed to apply cheap profile
    rmdir /s /q %TEMP_DIR% >nul 2>&1
    pause
    exit /b 1
)

gentle-ai sync --profile-phase cheap:sdd-design:anthropic/claude-sonnet-4-20250514
if %errorlevel% neq 0 (
    echo ❌ Failed to apply sdd-design phase
    rmdir /s /q %TEMP_DIR% >nul 2>&1
    pause
    exit /b 1
)

echo ✅ Profiles applied successfully!

:: Cleanup
cd %USERPROFILE%
rmdir /s /q %TEMP_DIR% >nul 2>&1

echo 🎉 Done! Your agent is now configured with the team's profiles.
echo 💡 In OpenCode, press Tab to switch between orchestrators.
echo 💡 Use 'engram tui' to browse shared project memories.

pause