# Skill Registry

**Delegator use only.** Any agent that launches sub-agents reads this registry to resolve compact rules, then injects them directly into sub-agent prompts. Sub-agents do NOT read this registry or individual SKILL.md files.

## User Skills

| Trigger | Skill | Path |
|---------|-------|------|
| datos crudos, telemetría, análisis de sensores | vehicle-raw-data-analysis | .agents/skills/vehicle-raw-data-analysis/SKILL.md |
| audit firmware, auditar firmware, auditoría embedded | audit-firmware | ~/.claude/skills/audit-firmware/SKILL.md |
| audit dobacksoft, auditoría completa, auditar proyecto | audit-dobacksoft | ~/.claude/skills/audit-dobacksoft/SKILL.md |
| audit, auditar, revisar, analizar, evaluar | audit-superpower | ~/.config/opencode/skills/audit-superpower/SKILL.md |
| sdd init, iniciar sdd, openspec init | sdd-init | ~/.config/opencode/skills/sdd-init/SKILL.md |
| sdd-verify, verificar implementación | sdd-verify | ~/.config/opencode/skills/sdd-verify/SKILL.md |
| update skills, skill registry | skill-registry | ~/.config/opencode/skills/skill-registry/SKILL.md |
| crear skill, nuevo agent instructions | skill-creator | ~/.config/opencode/skills/skill-creator/SKILL.md |
| judgment day, review adversarial | judgment-day | ~/.config/opencode/skills/judgment-day/SKILL.md |
| pr review, revisar pr, qué PRs hay | pr-review | ~/.config/opencode/skills/pr-review/SKILL.md |
| jira task, crear ticket | jira-task | ~/.config/opencode/skills/jira-task/SKILL.md |
| crear epic, feature grande | jira-epic | ~/.config/opencode/skills/jira-epic/SKILL.md |
| branch pr, pull request | branch-pr | ~/.config/opencode/skills/branch-pr/SKILL.md |
| issue creation, crear issue | issue-creation | ~/.config/opencode/skills/issue-creation/SKILL.md |

## Project Skills

| Trigger | Skill | Path |
|---------|-------|------|
| open a website, fill out a form, click a button | agent-browser | .agents/skills/agent-browser/SKILL.md |
| score this, rate content, GEO score | content-scoring | .agents/skills/content-scoring/SKILL.md |
| datos crudos, telemetría, análisis de sensores | vehicle-raw-data-analysis | .agents/skills/vehicle-raw-data-analysis/SKILL.md |
| audit firmware, auditar firmware, auditoría embedded | audit-firmware | .agents/skills/audit-dobacksoft/SKILL.md |
| audit dobacksoft, auditoría completa, auditar proyecto | audit-dobacksoft | .agents/skills/audit-dobacksoft/SKILL.md |
| audit, auditar, revisar, analizar, evaluar | audit-superpower | .agents/skills/audit-superpower/SKILL.md |
| audit full, whole-project analysis | audit-full | .agents/skills/audit-full/SKILL.md |
| interface design, dashboards, admin panels | interface-design | .agents/skills/interface-design/SKILL.md |
| brainstorming, crear features | brainstorming | .agents/skills/brainstorming/SKILL.md |
| systematic debugging, bug, test failure | systematic-debugging | .agents/skills/systematic-debugging/SKILL.md |
| supabase postgres, postgres optimization | supabase-postgres-best-practices | .agents/skills/supabase-postgres-best-practices/SKILL.md |
| react performance, next.js performance | vercel-react-best-practices | .agents/skills/vercel-react-best-practices/SKILL.md |
| error handling, exceptions, Result type | error-handling-patterns | .agents/skills/error-handling-patterns/SKILL.md |

## Project Conventions

| File | Path | Notes |
|------|------|-------|
| AGENTS.md | ./AGENTS.md | Main project rules |
| CLAUDE.md | ./CLAUDE.md | Project documentation |
| .cursorrules | ./.cursorrules | Cursor-specific rules |
| frontend/AGENTS.md | ./frontend/AGENTS.md | Frontend-specific rules |
| backend/AGENTS.md | ./backend/AGENTS.md | Backend-specific rules |