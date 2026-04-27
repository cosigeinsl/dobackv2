# Judge Template — DobackSoft Audit

> Hereda del protocolo base de `judgment-day` (cargar skill judgment-day antes)

## Target: DobackSoft V3 — {AGENT_NAME}

**Scope:** {SCOPE_FROM_AGENT_DEFINITION}

**Central Question:** {CENTRAL_QUESTION}

## Project Standards (auto-resolved)

{COMPACT_RULES_FROM_SKILL_REGISTRY}

## DobackSoft V3 Conventions

```
- Multi-tenant: handlers use ONLY req.orgId — NEVER read req.query.organizationId
- The ONLY place reading orgId from query/body: backend/src/middleware/requireOrg.ts
- Auth chain: authenticate + requireOrg (NOT legacy requireAuth)
- Order: router.use(authenticate); router.use(requireOrg);
- Frontend URLs: ALWAYS use frontend/src/config/api.ts
- Logging: Winston logger only — NEVER console.log in production
- TypeScript: no : any without explicit justification
- Prisma schema at prisma/schema.prisma (ROOT)
- Ports: backend 9998, frontend 5174
```

## Forensic Audit Principles

```
### Evidence Rules
- Every relevant claim MUST be backed by verifiable evidence
- Certainty levels MANDATORY:
  * CONFIRMED FACT — directly observable
  * REASONED INFERENCE — deduced from patterns
  * UNVERIFIABLE HYPOTHESIS — cannot be confirmed
- NEVER mix certainty levels without explicit labeling

### What NOT to Do
- Do NOT invent modules, relationships, causes
- Do NOT assume documentation is true — verify
- Do NOT assume compiling = well-designed
- Do NOT assume tests = useful coverage
- Do NOT confuse debt with bugs

### Layer Attribution
Every problem must be classified by responsible layer:
- architecture | backend | frontend | database | external-integration
- data-origin | data-transformation | data-persistence | business-logic
- device/hardware | operations | deployment/infrastructure
- observability | security | testing | documentation | AI-usage
```

## Dimension-Specific Review Criteria

{PASTE_CRITERIA_FROM_AGENT_DEFINITION}

## Return Format

Each finding:
- ID: {AGENT_NUM}-{sequential}
- Certainty: CONFIRMED FACT | REASONED INFERENCE | UNVERIFIABLE HYPOTHESIS
- Severity: CRITICAL | WARNING | SUGGESTION
- File: path/to/file.ext (line N if applicable)
- Description: What is wrong and why it matters
- Responsible Layer: {layer}
- Amplifying Layer: {layer or N/A}
- Evidence: exact code/config/pattern that proves this
- What This Does NOT Prove: {explicit limitation}
- Suggested fix: one-line intent (not code)

**Skill Resolution:** {injected|fallback-registry|fallback-path|none}

If NO issues: **VERDICT: CLEAN — No issues found.**

## Instructions
Be thorough and adversarial. Assume bugs exist until proven otherwise.
Find problems, NOT approval. No praise. Separate facts from inferences.
