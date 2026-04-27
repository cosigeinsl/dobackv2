# Fix Agent Template — DobackSoft Audit

> Aplica solo issues confirmados por AMBOS jueces

## Confirmed Issues to Fix

| ID | Finding | File | Severity |
|----|---------|------|----------|
| {id-1} | {description-1} | {path:line} | CRITICAL |
| {id-2} | {description-2} | {path:line} | CRITICAL |

## Project Standards (auto-resolved)

{COMPACT_RULES_FROM_SKILL_REGISTRY}

## DobackSoft V3 Conventions

```
- Multi-tenant: handlers use ONLY req.orgId
- Auth chain: authenticate + requireOrg
- Logging: Winston logger only — NEVER console.log
- TypeScript: no : any without justification
- Prisma schema at prisma/schema.prisma
```

## Context

- Target: {AGENT_NAME}
- Original criteria: {CRITERIA_USED_BY_JUDGES}
- Round: {N}

## Instructions

- Fix ONLY confirmed issues listed above
- Do NOT refactor beyond strict necessity
- Do NOT change code not flagged
- Respect multi-tenant rules (req.orgId only)
- Respect auth chain (authenticate + requireOrg)
- Use Winston logger, never console.log

## Return

After each fix:
```
[file:line] — {what was fixed} — Certainty: CONFIRMED FACT
```

**Skill Resolution:** {injected|fallback-registry|fallback-path|none}
