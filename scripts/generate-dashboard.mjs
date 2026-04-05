#!/usr/bin/env node
/**
 * DobackSoft — Dashboard Data Generator v2
 *
 * Collects ALL historical data from 3 cross-referenced signal sources:
 *   1. Git commits (timestamps)
 *   2. Claude Code history.jsonl (user message timestamps)
 *   3. Claude session snapshots (file mtime = last activity)
 *
 * Plus: Claude Code stats, GitHub PRs
 * Generates a single self-contained HTML dashboard.
 *
 * Usage:
 *   node scripts/generate-dashboard.mjs                  # default: since first Claude usage
 *   node scripts/generate-dashboard.mjs --since 2026-03-01
 *   node scripts/generate-dashboard.mjs --open            # generate + open in browser
 */

import { execSync } from 'child_process';
import { writeFileSync, readFileSync, existsSync, statSync, readdirSync } from 'fs';
import { resolve, dirname, basename } from 'path';
import { fileURLToPath } from 'url';

const __dirname = dirname(fileURLToPath(import.meta.url));
const ROOT = resolve(__dirname, '..');
const HOME = process.env.HOME;
const CLAUDE_DIR = resolve(HOME, '.claude');

// Madrid timezone offset (CEST = UTC+2 for Mar-Oct)
const TZ_OFFSET_MS = 2 * 60 * 60 * 1000;
function toMadrid(ts) {
  const d = new Date(ts + TZ_OFFSET_MS);
  return { date: d.toISOString().slice(0, 10), time: d.toISOString().slice(11, 16), hour: d.getUTCHours() };
}

// ─── Args ────────────────────────────────────────────────────────────────────
const args = process.argv.slice(2);
const sinceIdx = args.indexOf('--since');
const sinceDate = sinceIdx >= 0 ? args[sinceIdx + 1] : '2026-03-18';
const shouldOpen = args.includes('--open');

console.log(`\n📊 DobackSoft Dashboard Generator v2 — 3-Signal Cross-Reference`);
console.log(`   Collecting data since ${sinceDate}...\n`);

// ─── Helpers ─────────────────────────────────────────────────────────────────
function git(cmd) {
  return execSync(`git -C "${ROOT}" ${cmd}`, { encoding: 'utf8', maxBuffer: 20 * 1024 * 1024 }).trim();
}
function fmt(d) { return d.toISOString().slice(0, 10); }

// ═══════════════════════════════════════════════════════════════════════════════
// SIGNAL 1: Git commits
// ═══════════════════════════════════════════════════════════════════════════════
console.log('   [1/6] Signal 1 — Git commits...');
const rawCommits = git(`log --since="${sinceDate}" --format="%H|%aI|%s" --no-merges`);
const commits = rawCommits ? rawCommits.split('\n').map(line => {
  const [hash, dateISO, ...msgParts] = line.split('|');
  const msg = msgParts.join('|');
  const typeMatch = msg.match(/^(\w+)(?:\(([^)]*)\))?:/);
  return {
    h: hash.slice(0, 7),
    d: dateISO.slice(0, 10),
    t: dateISO.slice(11, 16),
    hr: parseInt(dateISO.slice(11, 13)),
    msg,
    type: typeMatch ? typeMatch[1] : 'other',
    scope: typeMatch && typeMatch[2] ? typeMatch[2] : '',
    fullHash: hash
  };
}) : [];

const rawMerges = git(`log --since="${sinceDate}" --merges --format="%aI"`);
const mergesByDay = {};
if (rawMerges) {
  for (const line of rawMerges.split('\n')) {
    const d = line.slice(0, 10);
    mergesByDay[d] = (mergesByDay[d] || 0) + 1;
  }
}

// Git signal: timestamps per day
const gitSignals = {};
for (const c of commits) {
  if (!gitSignals[c.d]) gitSignals[c.d] = [];
  gitSignals[c.d].push(c.t);
}

// ═══════════════════════════════════════════════════════════════════════════════
// SIGNAL 2: Claude Code history.jsonl (user message timestamps)
// ═══════════════════════════════════════════════════════════════════════════════
console.log('   [2/6] Signal 2 — Claude history.jsonl...');
const claudeSignals = {};
const historyPath = resolve(CLAUDE_DIR, 'history.jsonl');
if (existsSync(historyPath)) {
  const lines = readFileSync(historyPath, 'utf8').trim().split('\n');
  for (const line of lines) {
    try {
      const d = JSON.parse(line);
      if (!d.project || !d.project.includes('dobackv2')) continue;
      const ts = d.timestamp;
      if (!ts) continue;
      const m = toMadrid(ts);
      if (m.date < sinceDate) continue;
      if (!claudeSignals[m.date]) claudeSignals[m.date] = [];
      claudeSignals[m.date].push(m.time);
    } catch { /* skip bad lines */ }
  }
}
const totalClaudeMessages = Object.values(claudeSignals).reduce((s, a) => s + a.length, 0);

// ═══════════════════════════════════════════════════════════════════════════════
// SIGNAL 3: Session snapshots (mtime = last activity timestamp)
// ═══════════════════════════════════════════════════════════════════════════════
console.log('   [3/6] Signal 3 — Session snapshots...');
const snapSignals = {};
const snapDir = resolve(CLAUDE_DIR, 'session-snapshots');
if (existsSync(snapDir)) {
  const files = readdirSync(snapDir).filter(f => f.endsWith('.json'));
  for (const f of files) {
    const fullPath = resolve(snapDir, f);
    try {
      const content = readFileSync(fullPath, 'utf8').slice(0, 2000);
      if (!content.includes('dobackv2')) continue;
      const mtime = statSync(fullPath).mtimeMs;
      const m = toMadrid(mtime);
      if (m.date < sinceDate) continue;
      if (!snapSignals[m.date]) snapSignals[m.date] = [];
      snapSignals[m.date].push(m.time);
    } catch { /* skip */ }
  }
}
const totalSnapshots = Object.values(snapSignals).reduce((s, a) => s + a.length, 0);

// ═══════════════════════════════════════════════════════════════════════════════
// CROSS-REFERENCE: Merge all signals → verified hours
// ═══════════════════════════════════════════════════════════════════════════════
console.log('   [4/6] Cross-referencing 3 signals...');

const allSignalDays = [...new Set([
  ...Object.keys(gitSignals),
  ...Object.keys(claudeSignals),
  ...Object.keys(snapSignals)
])].sort();

// Per-day cross-referenced data
const verifiedHours = {};
for (const day of allSignalDays) {
  const gTimes = gitSignals[day] || [];
  const cTimes = claudeSignals[day] || [];
  const sTimes = snapSignals[day] || [];
  const allTimes = [...new Set([...gTimes, ...cTimes, ...sTimes])].sort();

  if (allTimes.length === 0) continue;

  const earliest = allTimes[0];
  const latest = allTimes[allTimes.length - 1];

  const [h1, m1] = earliest.split(':').map(Number);
  const [h2, m2] = latest.split(':').map(Number);
  let spanMin = (h2 * 60 + m2) - (h1 * 60 + m1) + 30; // +30min buffer

  // Day-of-week: 0=Sun, 6=Sat
  const dt = new Date(day + 'T12:00:00');
  const dow = dt.getDay();
  const isWeekday = dow >= 1 && dow <= 5;

  const signalCount = allTimes.length;
  const sourcesActive = (gTimes.length > 0 ? 1 : 0) + (cTimes.length > 0 ? 1 : 0) + (sTimes.length > 0 ? 1 : 0);

  // Workday rules
  let ruleHoursMin = spanMin / 60;
  let confidence = 'low';
  let method = 'span';

  if (isWeekday && h1 <= 9 && h2 >= 14) {
    // Full workday evidence: signals before 09:00 and after 14:00
    ruleHoursMin = Math.max(spanMin / 60, 7.0);
    confidence = 'high';
    method = 'full-day';
  } else if (isWeekday && signalCount >= 5 && sourcesActive >= 2) {
    // Strong evidence: 5+ signals from 2+ sources on weekday
    ruleHoursMin = Math.max(spanMin / 60, 6.0);
    confidence = 'high';
    method = 'multi-signal';
  } else if (isWeekday && signalCount >= 3) {
    // Moderate evidence on weekday
    ruleHoursMin = Math.max(spanMin / 60, 5.0);
    confidence = 'medium';
    method = 'weekday-min';
  } else if (signalCount >= 2) {
    ruleHoursMin = Math.max(spanMin / 60, 1.0);
    confidence = 'medium';
    method = 'span';
  } else {
    ruleHoursMin = Math.max(0.5, spanMin / 60);
    confidence = 'low';
    method = 'single-signal';
  }

  // Cap at 16h (allow long days but assume some rest)
  ruleHoursMin = Math.min(ruleHoursMin, 16.0);

  verifiedHours[day] = {
    earliest,
    latest,
    spanH: +(Math.min(Math.max(spanMin, 30) / 60, 16)).toFixed(1),
    hours: +ruleHoursMin.toFixed(1),
    signals: signalCount,
    sources: sourcesActive,
    git: gTimes.length,
    claude: cTimes.length,
    snaps: sTimes.length,
    confidence,
    method,
    isWeekday,
    dow: ['Dom','Lun','Mar','Mié','Jue','Vie','Sáb'][dow]
  };
}

// ═══════════════════════════════════════════════════════════════════════════════
// Shortstat per commit
// ═══════════════════════════════════════════════════════════════════════════════
console.log('   [5/6] Reading commit stats + PRs + Claude stats...');
const rawStats = git(`log --since="${sinceDate}" --format="%H" --shortstat --no-merges`);
const statsMap = {};
let currentHash = null;
for (const line of rawStats.split('\n')) {
  const trimmed = line.trim();
  if (/^[0-9a-f]{40}$/.test(trimmed)) {
    currentHash = trimmed.slice(0, 7);
  } else if (trimmed.includes('changed') && currentHash) {
    const files = +(trimmed.match(/(\d+) files? changed/) || [0, 0])[1];
    const ins = +(trimmed.match(/(\d+) insertion/) || [0, 0])[1];
    const del = +(trimmed.match(/(\d+) deletion/) || [0, 0])[1];
    statsMap[currentHash] = [files, ins, del];
    currentHash = null;
  }
}
for (const c of commits) {
  const s = statsMap[c.h] || [0, 0, 0];
  c.f = s[0]; c.ins = s[1]; c.del = s[2];
}

// PRs
let prs = [];
try {
  const prJson = execSync(
    `gh pr list --repo hermoso92/dobackv2 --state all --limit 200 --json number,title,state,createdAt,mergedAt,additions,deletions`,
    { encoding: 'utf8', cwd: ROOT, timeout: 20000 }
  );
  prs = JSON.parse(prJson).filter(pr => {
    const d = (pr.mergedAt || pr.createdAt || '').slice(0, 10);
    return d >= sinceDate;
  }).map(pr => ({
    n: pr.number, title: pr.title, state: pr.state,
    date: (pr.mergedAt || pr.createdAt || '').slice(0, 10),
    adds: pr.additions, dels: pr.deletions
  }));
} catch { console.log('   ⚠ Could not fetch PRs (gh CLI not available or timeout)'); }

// Claude Code stats
let claudeDaily = [];
let claudeTokens = [];
let claudeModels = {};
let claudeMeta = {};
const statsPath = resolve(CLAUDE_DIR, 'stats-cache.json');
if (existsSync(statsPath)) {
  try {
    const raw = JSON.parse(readFileSync(statsPath, 'utf8'));
    claudeDaily = (raw.dailyActivity || []).filter(d => d.date >= sinceDate).map(d => ({
      date: d.date, msgs: d.messageCount, sessions: d.sessionCount, tools: d.toolCallCount
    }));
    claudeTokens = (raw.dailyModelTokens || []).filter(d => d.date >= sinceDate).map(d => ({
      date: d.date, tokens: d.tokensByModel
    }));
    claudeModels = raw.modelUsage || {};
    claudeMeta = {
      totalSessions: raw.totalSessions,
      totalMessages: raw.totalMessages,
      firstDate: raw.firstSessionDate ? raw.firstSessionDate.slice(0, 10) : sinceDate,
      hourCounts: raw.hourCounts || {},
      longestSession: raw.longestSession ? {
        msgs: raw.longestSession.messageCount,
        durationH: +(raw.longestSession.duration / 3600000).toFixed(1)
      } : null
    };
  } catch { /* ignore */ }
}

// ═══════════════════════════════════════════════════════════════════════════════
// Build aggregates (using verified hours)
// ═══════════════════════════════════════════════════════════════════════════════
console.log('   [6/6] Aggregating data...');

const allDates = [...new Set(commits.map(c => c.d))].sort();

const daily = {};
for (const d of allDates) {
  const dayCommits = commits.filter(c => c.d === d);
  const vh = verifiedHours[d] || {};
  daily[d] = {
    commits: dayCommits.length,
    merges: mergesByDay[d] || 0,
    files: dayCommits.reduce((s, c) => s + c.f, 0),
    ins: dayCommits.reduce((s, c) => s + c.ins, 0),
    del: dayCommits.reduce((s, c) => s + c.del, 0),
    firstCommit: vh.earliest || dayCommits.map(c => c.t).sort()[0] || '',
    lastCommit: vh.latest || dayCommits.map(c => c.t).sort().pop() || '',
    hours: vh.hours || 0.5,
    spanH: vh.spanH || 0.5,
    signals: vh.signals || 0,
    sources: vh.sources || 0,
    git: vh.git || 0,
    claude: vh.claude || 0,
    snaps: vh.snaps || 0,
    confidence: vh.confidence || 'low',
    method: vh.method || 'unknown',
    dow: vh.dow || '',
    types: {},
    scopes: {}
  };
  for (const c of dayCommits) {
    daily[d].types[c.type] = (daily[d].types[c.type] || 0) + 1;
    if (c.scope) daily[d].scopes[c.scope] = (daily[d].scopes[c.scope] || 0) + 1;
  }
}

// Also include signal-only days (Claude activity with no commits)
for (const d of Object.keys(verifiedHours)) {
  if (!daily[d]) {
    const vh = verifiedHours[d];
    daily[d] = {
      commits: 0, merges: 0, files: 0, ins: 0, del: 0,
      firstCommit: vh.earliest, lastCommit: vh.latest,
      hours: vh.hours, spanH: vh.spanH,
      signals: vh.signals, sources: vh.sources,
      git: vh.git, claude: vh.claude, snaps: vh.snaps,
      confidence: vh.confidence, method: vh.method, dow: vh.dow,
      types: {}, scopes: {}
    };
  }
}

function getWeekKey(dateStr) {
  const d = new Date(dateStr + 'T12:00:00');
  const day = d.getDay();
  const mon = new Date(d);
  mon.setDate(d.getDate() - (day === 0 ? 6 : day - 1));
  return fmt(mon);
}

const sortedDays = Object.keys(daily).sort();

const weekly = {};
for (const d of sortedDays) {
  const wk = getWeekKey(d);
  if (!weekly[wk]) weekly[wk] = { commits:0, merges:0, files:0, ins:0, del:0, hours:0, days:new Set(), types:{}, scopes:{} };
  const dd = daily[d];
  weekly[wk].commits += dd.commits;
  weekly[wk].merges += dd.merges;
  weekly[wk].files += dd.files;
  weekly[wk].ins += dd.ins;
  weekly[wk].del += dd.del;
  weekly[wk].hours += dd.hours;
  weekly[wk].days.add(d);
  for (const [t, v] of Object.entries(dd.types)) weekly[wk].types[t] = (weekly[wk].types[t] || 0) + v;
  for (const [s, v] of Object.entries(dd.scopes)) weekly[wk].scopes[s] = (weekly[wk].scopes[s] || 0) + v;
}
for (const w of Object.values(weekly)) { w.daysActive = w.days.size; w.hours = +w.hours.toFixed(1); delete w.days; }

const monthly = {};
for (const d of sortedDays) {
  const mk = d.slice(0, 7);
  if (!monthly[mk]) monthly[mk] = { commits:0, merges:0, files:0, ins:0, del:0, hours:0, days:new Set(), types:{}, scopes:{} };
  const dd = daily[d];
  monthly[mk].commits += dd.commits;
  monthly[mk].merges += dd.merges;
  monthly[mk].files += dd.files;
  monthly[mk].ins += dd.ins;
  monthly[mk].del += dd.del;
  monthly[mk].hours += dd.hours;
  monthly[mk].days.add(d);
  for (const [t, v] of Object.entries(dd.types)) monthly[mk].types[t] = (monthly[mk].types[t] || 0) + v;
  for (const [s, v] of Object.entries(dd.scopes)) monthly[mk].scopes[s] = (monthly[mk].scopes[s] || 0) + v;
}
for (const m of Object.values(monthly)) { m.daysActive = m.days.size; m.hours = +m.hours.toFixed(1); delete m.days; }

// ═══════════════════════════════════════════════════════════════════════════════
// Bundle & output
// ═══════════════════════════════════════════════════════════════════════════════
const DATA = {
  generated: new Date().toISOString(),
  since: sinceDate,
  version: 2,
  commits: commits.map(c => ({ h:c.h, d:c.d, t:c.t, hr:c.hr, msg:c.msg, type:c.type, scope:c.scope, f:c.f, ins:c.ins, del:c.del })),
  daily,
  weekly,
  monthly,
  prs,
  claude: { daily: claudeDaily, tokens: claudeTokens, models: claudeModels, meta: claudeMeta },
  mergesByDay,
  signalSummary: {
    gitPoints: Object.values(gitSignals).reduce((s, a) => s + a.length, 0),
    claudePoints: totalClaudeMessages,
    snapPoints: totalSnapshots,
    totalDays: Object.keys(verifiedHours).length,
    totalVerifiedHours: +Object.values(verifiedHours).reduce((s, v) => s + v.hours, 0).toFixed(1),
    totalSpanHours: +Object.values(verifiedHours).reduce((s, v) => s + v.spanH, 0).toFixed(1),
    highConfDays: Object.values(verifiedHours).filter(v => v.confidence === 'high').length,
    medConfDays: Object.values(verifiedHours).filter(v => v.confidence === 'medium').length,
    lowConfDays: Object.values(verifiedHours).filter(v => v.confidence === 'low').length
  }
};

const templatePath = resolve(__dirname, 'dashboard-template.html');
if (!existsSync(templatePath)) {
  console.error('❌ Template not found: scripts/dashboard-template.html');
  process.exit(1);
}
let html = readFileSync(templatePath, 'utf8');
html = html.replace('/*__DATA__*/', `const DATA = ${JSON.stringify(DATA)};`);

const outDir = resolve(ROOT, 'docs/reports');
execSync(`mkdir -p "${outDir}"`);
const outPath = resolve(outDir, 'dashboard.html');
writeFileSync(outPath, html, 'utf8');

const totalH = DATA.signalSummary.totalVerifiedHours;
console.log(`\n✅ Dashboard v2 generated: docs/reports/dashboard.html`);
console.log(`   ${commits.length} commits · ${Object.keys(daily).length} days · ${prs.length} PRs`);
console.log(`   Signals: ${DATA.signalSummary.gitPoints} git + ${DATA.signalSummary.claudePoints} claude + ${DATA.signalSummary.snapPoints} snaps`);
console.log(`   Verified hours: ${totalH}h (${DATA.signalSummary.highConfDays} high / ${DATA.signalSummary.medConfDays} med / ${DATA.signalSummary.lowConfDays} low confidence)`);
console.log(`\n🌐 Open: open "${outPath}"\n`);

if (shouldOpen) execSync(`open "${outPath}"`);
