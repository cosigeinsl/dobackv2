#!/usr/bin/env node
/**
 * DobackSoft — Work Report Generator
 * Generates daily, weekly, or monthly HTML reports from git + Claude Code data.
 *
 * Usage:
 *   node scripts/generate-report.mjs daily              # Today
 *   node scripts/generate-report.mjs daily 2026-04-02   # Specific day
 *   node scripts/generate-report.mjs weekly              # This week (Mon–Sun)
 *   node scripts/generate-report.mjs weekly 2026-03-31   # Week containing that date
 *   node scripts/generate-report.mjs monthly             # This month
 *   node scripts/generate-report.mjs monthly 2026-03     # Specific month
 */

import { execSync } from 'child_process';
import { writeFileSync, readFileSync, existsSync } from 'fs';
import { resolve, dirname } from 'path';
import { fileURLToPath } from 'url';

const __dirname = dirname(fileURLToPath(import.meta.url));
const ROOT = resolve(__dirname, '..');

// ─── Args ────────────────────────────────────────────────────────────────────
const [mode = 'daily', dateArg] = process.argv.slice(2);

if (!['daily', 'weekly', 'monthly'].includes(mode)) {
  console.error('Usage: node scripts/generate-report.mjs <daily|weekly|monthly> [date]');
  process.exit(1);
}

// ─── Date range helpers ──────────────────────────────────────────────────────
function getDateRange(mode, dateArg) {
  const now = dateArg ? new Date(dateArg + (dateArg.length <= 7 ? '-15' : '')) : new Date();

  if (mode === 'daily') {
    const d = dateArg ? new Date(dateArg) : new Date();
    const ds = fmt(d);
    return { since: ds, until: ds, label: formatDateLong(d), shortLabel: ds, filename: `report-daily-${ds}` };
  }

  if (mode === 'weekly') {
    const day = now.getDay();
    const mon = new Date(now);
    mon.setDate(now.getDate() - (day === 0 ? 6 : day - 1));
    const sun = new Date(mon);
    sun.setDate(mon.getDate() + 6);
    return {
      since: fmt(mon), until: fmt(sun),
      label: `Semana ${formatDateShort(mon)} — ${formatDateShort(sun)}`,
      shortLabel: `${fmt(mon)} → ${fmt(sun)}`,
      filename: `report-weekly-${fmt(mon)}`
    };
  }

  // monthly
  const year = now.getFullYear();
  const month = now.getMonth();
  const first = new Date(year, month, 1);
  const last = new Date(year, month + 1, 0);
  const monthNames = ['Enero','Febrero','Marzo','Abril','Mayo','Junio','Julio','Agosto','Septiembre','Octubre','Noviembre','Diciembre'];
  return {
    since: fmt(first), until: fmt(last),
    label: `${monthNames[month]} ${year}`,
    shortLabel: `${monthNames[month]} ${year}`,
    filename: `report-monthly-${year}-${String(month+1).padStart(2,'0')}`
  };
}

function fmt(d) {
  return d.toISOString().slice(0, 10);
}
function formatDateLong(d) {
  return d.toLocaleDateString('es-ES', { weekday: 'long', year: 'numeric', month: 'long', day: 'numeric' });
}
function formatDateShort(d) {
  return d.toLocaleDateString('es-ES', { day: 'numeric', month: 'short' });
}

const range = getDateRange(mode, dateArg);
const untilPlusOne = new Date(range.until);
untilPlusOne.setDate(untilPlusOne.getDate() + 1);
const untilGit = fmt(untilPlusOne);

console.log(`\n📊 Generating ${mode} report: ${range.label}\n`);

// ─── Git data collection ─────────────────────────────────────────────────────
function git(cmd) {
  return execSync(`git -C "${ROOT}" ${cmd}`, { encoding: 'utf8', maxBuffer: 10 * 1024 * 1024 }).trim();
}

// All commits in range
const rawCommits = git(`log --after="${range.since}T00:00:00" --before="${untilGit}T00:00:00" --format="%H|%aI|%s" --no-merges`);
const commits = rawCommits ? rawCommits.split('\n').map(line => {
  const [hash, dateISO, ...msgParts] = line.split('|');
  const msg = msgParts.join('|');
  const typeMatch = msg.match(/^(\w+)(?:\(([^)]*)\))?:/);
  return {
    hash, dateISO, msg,
    date: dateISO.slice(0, 10),
    hour: parseInt(dateISO.slice(11, 13)),
    type: typeMatch ? typeMatch[1] : 'other',
    scope: typeMatch && typeMatch[2] ? typeMatch[2] : '—'
  };
}) : [];

// Merge commits (separate count)
const mergeCount = (() => {
  const raw = git(`log --after="${range.since}T00:00:00" --before="${untilGit}T00:00:00" --merges --format="%H"`);
  return raw ? raw.split('\n').length : 0;
})();

// Stats per commit (files changed, insertions, deletions)
const rawStats = git(`log --after="${range.since}T00:00:00" --before="${untilGit}T00:00:00" --format="%H" --shortstat --no-merges`);
const statsMap = {};
let currentHash = null;
for (const line of rawStats.split('\n')) {
  if (/^[0-9a-f]{40}$/.test(line.trim())) {
    currentHash = line.trim();
  } else if (line.includes('changed') && currentHash) {
    const files = (line.match(/(\d+) files? changed/) || [0, 0])[1];
    const ins = (line.match(/(\d+) insertion/) || [0, 0])[1];
    const del = (line.match(/(\d+) deletion/) || [0, 0])[1];
    statsMap[currentHash] = { files: +files, ins: +ins, del: +del };
    currentHash = null;
  }
}

// Aggregate stats
const totalFiles = Object.values(statsMap).reduce((s, v) => s + v.files, 0);
const totalIns = Object.values(statsMap).reduce((s, v) => s + v.ins, 0);
const totalDel = Object.values(statsMap).reduce((s, v) => s + v.del, 0);

// ─── Work hours estimation (from commit timestamps) ─────────────────────────
function estimateWorkHours(commits) {
  if (commits.length === 0) return { totalHours: 0, days: [], dailyBreakdown: [] };

  // Group commits by date
  const byDate = {};
  for (const c of commits) {
    if (!byDate[c.date]) byDate[c.date] = [];
    byDate[c.date].push(new Date(c.dateISO));
  }

  const dailyBreakdown = [];
  let totalMinutes = 0;

  for (const [date, timestamps] of Object.entries(byDate).sort()) {
    timestamps.sort((a, b) => a - b);
    const first = timestamps[0];
    const last = timestamps[timestamps.length - 1];
    let spanMinutes = (last - first) / 60000;

    // Add 30min buffer for work before first and after last commit
    spanMinutes += 30;

    // Minimum 30 min if only 1 commit, cap at 14h
    spanMinutes = Math.max(30, Math.min(spanMinutes, 14 * 60));

    totalMinutes += spanMinutes;
    dailyBreakdown.push({
      date,
      firstCommit: first.toTimeString().slice(0, 5),
      lastCommit: last.toTimeString().slice(0, 5),
      commits: timestamps.length,
      hours: +(spanMinutes / 60).toFixed(1)
    });
  }

  return {
    totalHours: +(totalMinutes / 60).toFixed(1),
    days: Object.keys(byDate).sort(),
    dailyBreakdown
  };
}

const workHours = estimateWorkHours(commits);

// ─── Categorization ──────────────────────────────────────────────────────────
const typeCount = {};
const scopeCount = {};
for (const c of commits) {
  typeCount[c.type] = (typeCount[c.type] || 0) + 1;
  if (c.scope !== '—') scopeCount[c.scope] = (scopeCount[c.scope] || 0) + 1;
}
const sortedTypes = Object.entries(typeCount).sort((a, b) => b[1] - a[1]);
const sortedScopes = Object.entries(scopeCount).sort((a, b) => b[1] - a[1]).slice(0, 12);

// ─── Commit classification for "what was resolved" ──────────────────────────
const fixes = commits.filter(c => c.type === 'fix');
const features = commits.filter(c => c.type === 'feat');
const docs = commits.filter(c => c.type === 'docs');
const tests = commits.filter(c => c.type === 'test');
const chores = commits.filter(c => c.type === 'chore' || c.type === 'refactor' || c.type === 'perf');

// Group by scope for narrative
function groupByScope(list) {
  const groups = {};
  for (const c of list) {
    const key = c.scope !== '—' ? c.scope : 'general';
    if (!groups[key]) groups[key] = [];
    groups[key].push(c);
  }
  return Object.entries(groups).sort((a, b) => b[1].length - a[1].length);
}

// ─── Hourly distribution ─────────────────────────────────────────────────────
const hourCounts = Array(24).fill(0);
for (const c of commits) hourCounts[c.hour]++;

// ─── Daily breakdown for charts ──────────────────────────────────────────────
const dailyCommits = {};
for (const c of commits) {
  if (!dailyCommits[c.date]) dailyCommits[c.date] = 0;
  dailyCommits[c.date]++;
}

// ─── PR data (if gh available) ───────────────────────────────────────────────
let prs = [];
try {
  const prJson = execSync(
    `gh pr list --repo hermoso92/dobackv2 --state all --limit 100 --json number,title,state,createdAt,mergedAt,additions,deletions`,
    { encoding: 'utf8', cwd: ROOT, timeout: 15000 }
  );
  const allPrs = JSON.parse(prJson);
  prs = allPrs.filter(pr => {
    const d = pr.mergedAt || pr.createdAt;
    return d && d.slice(0, 10) >= range.since && d.slice(0, 10) <= range.until;
  });
} catch { /* gh not available or no access */ }

// ─── Claude Code stats (if available) ────────────────────────────────────────
let claudeStats = null;
const statsPath = resolve(process.env.HOME, '.claude/stats-cache.json');
if (existsSync(statsPath)) {
  try {
    const raw = JSON.parse(readFileSync(statsPath, 'utf8'));
    if (raw.dailyActivity) {
      const filtered = raw.dailyActivity.filter(d => d.date >= range.since && d.date <= range.until);
      const filteredTokens = (raw.dailyModelTokens || []).filter(d => d.date >= range.since && d.date <= range.until);
      if (filtered.length > 0) {
        claudeStats = {
          messages: filtered.reduce((s, d) => s + d.messageCount, 0),
          sessions: filtered.reduce((s, d) => s + d.sessionCount, 0),
          toolCalls: filtered.reduce((s, d) => s + d.toolCallCount, 0),
          tokensOutput: filteredTokens.reduce((s, d) => {
            return s + Object.values(d.tokensByModel || {}).reduce((a, b) => a + b, 0);
          }, 0),
          daily: filtered,
          dailyTokens: filteredTokens
        };
      }
    }
  } catch { /* ignore */ }
}

// ─── Mode labels ─────────────────────────────────────────────────────────────
const modeLabels = { daily: 'Diario', weekly: 'Semanal', monthly: 'Mensual' };

// ─── Generate HTML ───────────────────────────────────────────────────────────
function esc(s) { return s.replace(/&/g,'&amp;').replace(/</g,'&lt;').replace(/>/g,'&gt;'); }
function num(n) { return n.toLocaleString('es-ES'); }

function badgeClass(type) {
  const map = { fix: 'fix', feat: 'feat', docs: 'docs', test: 'test', chore: 'chore', refactor: 'chore', perf: 'feat', merge: 'merge' };
  return map[type] || 'chore';
}

function prStateBadge(state) {
  const map = { MERGED: 'merged', OPEN: 'open', CLOSED: 'closed' };
  return map[state] || 'closed';
}

// Build sections
const sectionsHtml = [];

// ── KPI Cards ──
const kpis = [
  { value: commits.length + (mergeCount > 0 ? ` <small style="font-size:0.5em;color:var(--text-dim)">(+${mergeCount} merges)</small>` : ''), label: 'Commits', color: '' },
  { value: `${workHours.totalHours}h`, label: 'Horas Estimadas', color: 'green' },
  { value: workHours.days.length, label: 'Días Activos', color: 'orange' },
  { value: num(totalIns), label: 'Líneas Agregadas', color: 'purple' },
  { value: num(totalDel), label: 'Líneas Eliminadas', color: 'red' },
  { value: num(totalFiles), label: 'Archivos Modificados', color: 'pink' },
];
if (claudeStats) {
  kpis.push({ value: num(claudeStats.messages), label: 'Mensajes Claude', color: '' });
  kpis.push({ value: num(claudeStats.toolCalls), label: 'Tool Calls', color: 'purple' });
}

// ── Work hours table ──
const workHoursRows = workHours.dailyBreakdown.map(d =>
  `<tr>
    <td>${d.date}</td>
    <td class="num">${d.firstCommit}</td>
    <td class="num">${d.lastCommit}</td>
    <td class="num">${d.commits}</td>
    <td class="num"><strong>${d.hours}h</strong></td>
  </tr>`
).join('\n');

// ── What was done (narrative) ──
function renderGroup(title, items, badgeType) {
  if (items.length === 0) return '';
  const grouped = groupByScope(items);
  let html = `<h3 style="margin:1rem 0 0.5rem;color:var(--${badgeType === 'fix' ? 'red' : badgeType === 'feat' ? 'green' : 'accent'})">${title} (${items.length})</h3>`;
  html += '<ul style="margin:0;padding-left:1.5rem;line-height:2">';
  for (const [scope, scopeCommits] of grouped) {
    if (scopeCommits.length === 1) {
      html += `<li><span class="badge badge-${badgeType}">${badgeType}</span> <span class="badge badge-chore">${scope}</span> ${esc(scopeCommits[0].msg.replace(/^[^:]+:\s*/, ''))}</li>`;
    } else {
      html += `<li><span class="badge badge-${badgeType}">${badgeType}</span> <span class="badge badge-chore">${scope}</span> (${scopeCommits.length} commits)<ul style="margin:0.2rem 0">`;
      for (const c of scopeCommits) {
        html += `<li style="font-size:0.85rem">${esc(c.msg.replace(/^[^:]+:\s*/, ''))}</li>`;
      }
      html += '</ul></li>';
    }
  }
  html += '</ul>';
  return html;
}

const narrativeHtml = [
  renderGroup('Bugs Resueltos / Fixes', fixes, 'fix'),
  renderGroup('Features Nuevas', features, 'feat'),
  renderGroup('Documentación', docs, 'docs'),
  renderGroup('Tests', tests, 'test'),
  renderGroup('Mantenimiento / Refactor', chores, 'chore'),
].join('');

// ── Commit list ──
const commitListHtml = commits.map(c => {
  const s = statsMap[c.hash] || { files: 0, ins: 0, del: 0 };
  return `<tr>
    <td><code style="font-size:0.75rem">${c.hash.slice(0,7)}</code></td>
    <td>${c.dateISO.slice(0,16).replace('T',' ')}</td>
    <td><span class="badge badge-${badgeClass(c.type)}">${c.type}</span></td>
    <td>${esc(c.msg.length > 80 ? c.msg.slice(0, 77) + '...' : c.msg)}</td>
    <td class="num" style="color:var(--green)">+${s.ins}</td>
    <td class="num" style="color:var(--red)">-${s.del}</td>
  </tr>`;
}).join('\n');

// ── PRs table ──
const prTableHtml = prs.length > 0 ? prs.map(pr => `<tr>
  <td>#${pr.number}</td>
  <td>${esc(pr.title.length > 60 ? pr.title.slice(0,57)+'...' : pr.title)}</td>
  <td><span class="badge badge-${prStateBadge(pr.state)}">${pr.state}</span></td>
  <td class="num" style="color:var(--green)">+${num(pr.additions)}</td>
  <td class="num" style="color:var(--red)">-${num(pr.deletions)}</td>
</tr>`).join('\n') : '<tr><td colspan="5" style="text-align:center;color:var(--text-dim)">Sin PRs en este período</td></tr>';

// ── Chart data ──
const chartDates = [...new Set(commits.map(c => c.date))].sort();
const chartCommitsByDate = chartDates.map(d => dailyCommits[d] || 0);
const chartHoursByDate = chartDates.map(d => {
  const wb = workHours.dailyBreakdown.find(x => x.date === d);
  return wb ? wb.hours : 0;
});

// Claude daily data for charts
const claudeDailyMessages = claudeStats ? chartDates.map(d => {
  const entry = claudeStats.daily.find(x => x.date === d);
  return entry ? entry.messageCount : 0;
}) : [];

const typeLabels = sortedTypes.map(([t]) => t);
const typeValues = sortedTypes.map(([, v]) => v);
const typeColors = sortedTypes.map(([t]) => {
  const map = { fix: '#f85149', feat: '#3fb950', docs: '#58a6ff', test: '#bc8cff', chore: '#8b949e', refactor: '#d29922', perf: '#f778ba', merge: '#d29922' };
  return map[t] || '#484f58';
});

const scopeLabels = sortedScopes.map(([s]) => s);
const scopeValues = sortedScopes.map(([, v]) => v);

const html = `<!DOCTYPE html>
<html lang="es">
<head>
  <meta charset="UTF-8">
  <meta name="viewport" content="width=device-width, initial-scale=1.0">
  <title>DobackSoft — Reporte ${modeLabels[mode]} · ${range.shortLabel}</title>
  <script src="https://cdn.jsdelivr.net/npm/chart.js@4.4.7/dist/chart.umd.min.js"><\/script>
  <style>
    :root {
      --bg: #0d1117; --card: #161b22; --border: #30363d;
      --text: #e6edf3; --text-dim: #8b949e; --accent: #58a6ff;
      --green: #3fb950; --red: #f85149; --orange: #d29922;
      --purple: #bc8cff; --pink: #f778ba;
    }
    * { box-sizing: border-box; margin: 0; padding: 0; }
    body { font-family: -apple-system, BlinkMacSystemFont, 'Segoe UI', Helvetica, Arial, sans-serif; background: var(--bg); color: var(--text); line-height: 1.6; padding: 2rem; }
    .container { max-width: 1400px; margin: 0 auto; }
    @media print {
      body { background: #fff; color: #1a1a1a; padding: 1rem; }
      .container { max-width: 100%; }
      :root { --bg: #fff; --card: #f6f8fa; --border: #d0d7de; --text: #1a1a1a; --text-dim: #656d76; --accent: #0969da; --green: #1a7f37; --red: #cf222e; --orange: #9a6700; --purple: #8250df; --pink: #bf3989; }
      .no-print { display: none !important; }
      .section { break-inside: avoid; }
    }

    .header { text-align: center; margin-bottom: 2rem; padding: 2rem; background: linear-gradient(135deg, #1a1e2e 0%, #0d1117 100%); border: 1px solid var(--border); border-radius: 12px; }
    .header h1 { font-size: 2rem; background: linear-gradient(90deg, var(--accent), var(--purple)); -webkit-background-clip: text; -webkit-text-fill-color: transparent; margin-bottom: 0.3rem; }
    .header .subtitle { color: var(--text-dim); font-size: 1rem; }
    .header .period { margin-top: 0.8rem; display: inline-block; padding: 0.3rem 1rem; background: rgba(88,166,255,0.1); border: 1px solid rgba(88,166,255,0.3); border-radius: 20px; color: var(--accent); font-size: 0.85rem; }
    .header .mode-badge { display: inline-block; padding: 0.3rem 1rem; background: rgba(63,185,80,0.15); border: 1px solid rgba(63,185,80,0.3); border-radius: 20px; color: var(--green); font-size: 0.85rem; margin-left: 0.5rem; font-weight: 600; }

    .kpi-grid { display: grid; grid-template-columns: repeat(auto-fit, minmax(180px, 1fr)); gap: 0.8rem; margin-bottom: 1.5rem; }
    .kpi-card { background: var(--card); border: 1px solid var(--border); border-radius: 10px; padding: 1.2rem; text-align: center; }
    .kpi-card .value { font-size: 1.8rem; font-weight: 700; color: var(--accent); }
    .kpi-card .label { font-size: 0.8rem; color: var(--text-dim); margin-top: 0.2rem; }
    .kpi-card.green .value { color: var(--green); }
    .kpi-card.orange .value { color: var(--orange); }
    .kpi-card.purple .value { color: var(--purple); }
    .kpi-card.pink .value { color: var(--pink); }
    .kpi-card.red .value { color: var(--red); }

    .section { background: var(--card); border: 1px solid var(--border); border-radius: 12px; padding: 1.5rem; margin-bottom: 1.5rem; }
    .section h2 { font-size: 1.2rem; margin-bottom: 1rem; padding-bottom: 0.6rem; border-bottom: 1px solid var(--border); }

    .chart-container { position: relative; width: 100%; max-height: 350px; margin-bottom: 0.8rem; }
    .chart-row { display: grid; grid-template-columns: 1fr 1fr; gap: 1.5rem; }
    @media (max-width: 900px) { .chart-row { grid-template-columns: 1fr; } }

    table { width: 100%; border-collapse: collapse; font-size: 0.85rem; }
    th, td { padding: 0.5rem 0.8rem; text-align: left; border-bottom: 1px solid var(--border); }
    th { color: var(--text-dim); font-weight: 600; font-size: 0.75rem; text-transform: uppercase; letter-spacing: 0.5px; }
    tr:hover { background: rgba(88,166,255,0.05); }
    .num { text-align: right; font-variant-numeric: tabular-nums; }
    .badge { display: inline-block; padding: 0.1rem 0.5rem; border-radius: 12px; font-size: 0.7rem; font-weight: 600; }
    .badge-fix { background: rgba(248,81,73,0.15); color: var(--red); }
    .badge-feat { background: rgba(63,185,80,0.15); color: var(--green); }
    .badge-docs { background: rgba(88,166,255,0.15); color: var(--accent); }
    .badge-chore { background: rgba(139,148,158,0.15); color: var(--text-dim); }
    .badge-test { background: rgba(188,140,255,0.15); color: var(--purple); }
    .badge-merge { background: rgba(210,153,34,0.15); color: var(--orange); }
    .badge-merged { background: rgba(63,185,80,0.15); color: var(--green); }
    .badge-open { background: rgba(63,185,80,0.15); color: var(--green); }
    .badge-closed { background: rgba(139,148,158,0.15); color: var(--text-dim); }

    .highlight-box { background: rgba(88,166,255,0.08); border: 1px solid rgba(88,166,255,0.2); border-radius: 8px; padding: 1rem; margin: 0.8rem 0; }
    .footer { text-align: center; padding: 1.5rem; color: var(--text-dim); font-size: 0.8rem; }
    .two-col { display: grid; grid-template-columns: 1fr 1fr; gap: 1.5rem; }
    @media (max-width: 900px) { .two-col { grid-template-columns: 1fr; } }
  </style>
</head>
<body>
  <div class="container">

    <!-- HEADER -->
    <div class="header">
      <h1>DobackSoft V3 — Work Report</h1>
      <div class="subtitle">Antonio Hermoso · Reporte de Actividad</div>
      <div class="period">${range.label}</div>
      <div class="mode-badge">${modeLabels[mode].toUpperCase()}</div>
    </div>

    <!-- KPIs -->
    <div class="kpi-grid">
      ${kpis.map(k => `<div class="kpi-card ${k.color}"><div class="value">${k.value}</div><div class="label">${k.label}</div></div>`).join('\n')}
    </div>

    <!-- HORAS DE TRABAJO -->
    <div class="section">
      <h2>Horas de Trabajo Estimadas</h2>
      ${workHours.dailyBreakdown.length > 0 ? `
      <div class="chart-row">
        <div class="chart-container"><canvas id="hoursChart"></canvas></div>
        <div>
          <table>
            <thead><tr><th>Fecha</th><th class="num">Inicio</th><th class="num">Fin</th><th class="num">Commits</th><th class="num">Horas</th></tr></thead>
            <tbody>${workHoursRows}</tbody>
            <tfoot><tr style="border-top:2px solid var(--accent)"><th>TOTAL</th><th></th><th></th><th class="num">${commits.length}</th><th class="num"><strong>${workHours.totalHours}h</strong></th></tr></tfoot>
          </table>
        </div>
      </div>
      <div class="highlight-box">
        <strong>Metodología:</strong> Las horas se estiman desde el primer commit hasta el último de cada día + 30 min de buffer. Mínimo 30 min por día activo, máximo 14h.
      </div>` : '<p style="color:var(--text-dim);text-align:center;padding:2rem">Sin commits en este período</p>'}
    </div>

    <!-- QUÉ SE HIZO -->
    <div class="section">
      <h2>Resumen de Actividad — Qué se Hizo</h2>
      ${commits.length > 0 ? `
      <div class="chart-row" style="margin-bottom:1.5rem">
        <div class="chart-container"><canvas id="typesChart"></canvas></div>
        <div class="chart-container"><canvas id="scopesChart"></canvas></div>
      </div>
      ${narrativeHtml}` : '<p style="color:var(--text-dim);text-align:center;padding:2rem">Sin actividad en este período</p>'}
    </div>

    <!-- DISTRIBUCIÓN HORARIA -->
    ${commits.length > 0 ? `<div class="section">
      <h2>Distribución Horaria de Commits</h2>
      <div class="chart-container"><canvas id="hourChart"></canvas></div>
    </div>` : ''}

    <!-- PULL REQUESTS -->
    <div class="section">
      <h2>Pull Requests</h2>
      <table>
        <thead><tr><th>#</th><th>Título</th><th>Estado</th><th class="num">+Adds</th><th class="num">-Dels</th></tr></thead>
        <tbody>${prTableHtml}</tbody>
      </table>
    </div>

    ${claudeStats ? `<!-- CLAUDE CODE STATS -->
    <div class="section">
      <h2>Uso de Claude Code</h2>
      <div class="kpi-grid">
        <div class="kpi-card"><div class="value">${num(claudeStats.messages)}</div><div class="label">Mensajes</div></div>
        <div class="kpi-card green"><div class="value">${num(claudeStats.sessions)}</div><div class="label">Sesiones</div></div>
        <div class="kpi-card purple"><div class="value">${num(claudeStats.toolCalls)}</div><div class="label">Tool Calls</div></div>
        <div class="kpi-card orange"><div class="value">${num(claudeStats.tokensOutput)}</div><div class="label">Tokens Output</div></div>
      </div>
      ${claudeStats.daily.length > 1 ? `<div class="chart-container"><canvas id="claudeChart"></canvas></div>` : ''}
    </div>` : ''}

    <!-- DETALLE DE COMMITS -->
    <div class="section">
      <h2>Detalle de Commits (${commits.length})</h2>
      <div style="max-height:500px;overflow-y:auto">
      <table>
        <thead><tr><th>Hash</th><th>Fecha</th><th>Tipo</th><th>Mensaje</th><th class="num">+</th><th class="num">-</th></tr></thead>
        <tbody>${commitListHtml}</tbody>
      </table>
      </div>
    </div>

    <div class="footer">
      Generado automáticamente · <code>node scripts/generate-report.mjs ${mode}${dateArg ? ' ' + dateArg : ''}</code> · ${new Date().toISOString().slice(0,16).replace('T',' ')}
    </div>
  </div>

  <script>
    Chart.defaults.color = '#8b949e';
    Chart.defaults.borderColor = '#30363d';
    Chart.defaults.font.family = '-apple-system, BlinkMacSystemFont, Segoe UI, Helvetica, Arial';

    ${workHours.dailyBreakdown.length > 0 ? `
    // Hours chart
    new Chart(document.getElementById('hoursChart'), {
      type: 'bar',
      data: {
        labels: ${JSON.stringify(chartDates)},
        datasets: [
          { label: 'Horas', data: ${JSON.stringify(chartHoursByDate)}, backgroundColor: '#3fb95080', borderColor: '#3fb950', borderWidth: 1, yAxisID: 'y' },
          { label: 'Commits', data: ${JSON.stringify(chartCommitsByDate)}, type: 'line', borderColor: '#58a6ff', backgroundColor: '#58a6ff20', fill: true, tension: 0.3, pointRadius: 4, pointBackgroundColor: '#58a6ff', yAxisID: 'y1' }
        ]
      },
      options: {
        responsive: true, maintainAspectRatio: false,
        interaction: { mode: 'index', intersect: false },
        plugins: { title: { display: true, text: 'Horas de Trabajo + Commits por Día' } },
        scales: {
          y: { position: 'left', title: { display: true, text: 'Horas' }, beginAtZero: true },
          y1: { position: 'right', title: { display: true, text: 'Commits' }, grid: { drawOnChartArea: false }, beginAtZero: true }
        }
      }
    });` : ''}

    ${commits.length > 0 ? `
    // Types donut
    new Chart(document.getElementById('typesChart'), {
      type: 'doughnut',
      data: {
        labels: ${JSON.stringify(typeLabels.map((t, i) => `${t} (${typeValues[i]})`))},
        datasets: [{ data: ${JSON.stringify(typeValues)}, backgroundColor: ${JSON.stringify(typeColors)}, borderWidth: 0 }]
      },
      options: { responsive: true, maintainAspectRatio: false, plugins: { title: { display: true, text: 'Por Tipo' }, legend: { position: 'bottom' } } }
    });

    // Scopes bar
    ${sortedScopes.length > 0 ? `new Chart(document.getElementById('scopesChart'), {
      type: 'bar',
      data: {
        labels: ${JSON.stringify(scopeLabels)},
        datasets: [{ label: 'Commits', data: ${JSON.stringify(scopeValues)}, backgroundColor: '#58a6ff80', borderWidth: 0 }]
      },
      options: { indexAxis: 'y', responsive: true, maintainAspectRatio: false, plugins: { title: { display: true, text: 'Por Scope/Módulo' }, legend: { display: false } } }
    });` : ''}

    // Hour chart
    new Chart(document.getElementById('hourChart'), {
      type: 'bar',
      data: {
        labels: ${JSON.stringify(Array.from({length:24}, (_, i) => String(i).padStart(2,'0') + ':00'))},
        datasets: [{ label: 'Commits', data: ${JSON.stringify(hourCounts)},
          backgroundColor: ${JSON.stringify(hourCounts)}.map(v => v >= 10 ? '#f8514990' : v >= 5 ? '#d2992290' : '#58a6ff60'),
          borderWidth: 0, borderRadius: 3
        }]
      },
      options: { responsive: true, maintainAspectRatio: false, plugins: { legend: { display: false } }, scales: { y: { beginAtZero: true } } }
    });` : ''}

    ${claudeStats && claudeStats.daily.length > 1 ? `
    // Claude usage chart
    new Chart(document.getElementById('claudeChart'), {
      type: 'bar',
      data: {
        labels: ${JSON.stringify(claudeStats.daily.map(d => d.date))},
        datasets: [
          { label: 'Mensajes', data: ${JSON.stringify(claudeStats.daily.map(d => d.messageCount))}, backgroundColor: '#58a6ff80' },
          { label: 'Tool Calls', data: ${JSON.stringify(claudeStats.daily.map(d => d.toolCallCount))}, backgroundColor: '#bc8cff80' }
        ]
      },
      options: { responsive: true, maintainAspectRatio: false, plugins: { title: { display: true, text: 'Claude Code — Mensajes y Tool Calls' } } }
    });` : ''}
  </script>
</body>
</html>`;

// ─── Write output ────────────────────────────────────────────────────────────
const outDir = resolve(ROOT, 'docs/reports');
execSync(`mkdir -p "${outDir}"`);
const outPath = resolve(outDir, `${range.filename}.html`);
writeFileSync(outPath, html, 'utf8');

console.log(`✅ Report generated: docs/reports/${range.filename}.html`);
console.log(`\n📋 Summary:`);
console.log(`   Commits: ${commits.length} (+ ${mergeCount} merges)`);
console.log(`   Hours:   ${workHours.totalHours}h across ${workHours.days.length} days`);
console.log(`   Lines:   +${num(totalIns)} / -${num(totalDel)}`);
console.log(`   Files:   ${num(totalFiles)} changed`);
if (claudeStats) {
  console.log(`   Claude:  ${num(claudeStats.messages)} msgs, ${num(claudeStats.toolCalls)} tool calls`);
}
if (prs.length > 0) {
  console.log(`   PRs:     ${prs.length} (${prs.filter(p=>p.state==='MERGED').length} merged)`);
}
console.log(`\n🌐 Open with: open "${outPath}"\n`);
