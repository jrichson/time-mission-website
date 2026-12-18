#!/usr/bin/env node
// Summarizes AI agent activity from the US and EU D1 logs: page visits by
// named AI agents and crawlers (table agent_visit_daily, written by
// functions/_middleware.js) and agent site searches (/.well-known/search,
// table agent_search_log): which agents come, what they read and ask, pages
// they could not find, and questions with weak answers. Needs
// `npx wrangler login`.
//
//   npm run report:agent-search                 text summary, last 30 days
//   npm run report:agent-search -- --days 7
//   npm run report:agent-search -- --html report.html   also write a page
import { spawnSync } from 'node:child_process';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { localWranglerBin } from './lib/cloudflare-deployment-artifact.mjs';
import { d1DatabaseId } from './lib/release-guard.mjs';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const SITES = [
  { site: 'US', origin: 'https://www.timemission.com', database: 'time-mission-forms', jurisdiction: '' },
  { site: 'EU', origin: 'https://www.timemission.eu', database: 'time-mission-forms-eu', jurisdiction: 'eu' },
];
// Our own checks (daily monitor, release, test tools) are counted apart.
const OWN_AGENTS = ['time-mission-monitor', 'test-tool'];
// Below this best semantic similarity the answer was probably off topic
// (the search drops passages under 0.45).
export const WEAK_SIMILARITY = 0.5;

function parseArgs(argv) {
  const args = { days: 30, html: '' };
  for (let i = 0; i < argv.length; i += 1) {
    if (argv[i] === '--days') args.days = Math.max(1, Number.parseInt(argv[++i], 10) || 30);
    else if (argv[i] === '--html') args.html = argv[++i] || '';
  }
  return args;
}

function wrangler(args, options = {}) {
  const result = spawnSync(localWranglerBin(root), args, { cwd: root, encoding: 'utf8', maxBuffer: 64 * 1024 * 1024, ...options });
  if (result.status !== 0) throw new Error(`wrangler ${args.slice(0, 3).join(' ')} failed:\n${result.stderr || result.stdout}`);
  return result.stdout;
}

// wrangler d1 execute only takes databases named in a config file, so write a
// throwaway config that lists both.
function writeConfig() {
  const list = wrangler(['d1', 'list', '--json']);
  const lines = ['name = "agent-search-report"', 'compatibility_date = "2026-05-09"'];
  for (const { database, site, jurisdiction } of SITES) {
    const id = d1DatabaseId(list, database, jurisdiction);
    if (!id) throw new Error(`Could not find the ${database} database with wrangler d1 list`);
    lines.push('', '[[d1_databases]]', `binding = "${site}"`, `database_name = "${database}"`, `database_id = "${id}"`);
  }
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'agent-search-report-'));
  const file = path.join(dir, 'wrangler.toml');
  fs.writeFileSync(file, lines.join('\n') + '\n');
  return { file, dir };
}

function query(config, database, sql) {
  const out = wrangler(['d1', 'execute', database, '--remote', '--json', '--config', config, '--command', sql]);
  return JSON.parse(out)[0]?.results || [];
}

// A caller that copied the address template (?q={query}) without filling it in.
// It read our published instructions but asked nothing, so it is not a question.
export function isUnfilledTemplate(query) {
  return /^\s*\{[^{}]*\}\s*$/.test(String(query ?? ''));
}

export function isWeak(row) {
  if (Number(row.result_count) === 0) return true;
  if (row.best_similarity === null || row.best_similarity === undefined) return Number(row.keyword_matches) === 0;
  return Number(row.best_similarity) < WEAK_SIMILARITY;
}

export function summarize(rows, { days, today = new Date().toISOString().slice(0, 10) }) {
  const own = new Set(OWN_AGENTS);
  const outside = rows.filter((r) => !own.has(r.agent));
  const external = outside.filter((r) => !isUnfilledTemplate(r.query));
  const dayList = [];
  for (let i = days - 1; i >= 0; i -= 1) dayList.push(new Date(Date.parse(today) - i * 86400000).toISOString().slice(0, 10));
  const perDay = dayList.map((day) => ({
    day,
    US: external.filter((r) => r.day === day && r.site === 'US').length,
    EU: external.filter((r) => r.day === day && r.site === 'EU').length,
  }));
  const count = (list, key) => [...list.reduce((m, r) => m.set(key(r), (m.get(key(r)) || 0) + 1), new Map())]
    .sort((a, b) => b[1] - a[1]);
  const agents = count(external, (r) => r.agent).map(([agent, n]) => ({ agent, searches: n }));
  const questionGroups = new Map();
  for (const r of external) {
    const key = `${r.site}|${r.query.toLowerCase()}`;
    const g = questionGroups.get(key) || { site: r.site, query: r.query, searches: 0, agents: new Set(), topPath: r.top_path, weak: isWeak(r) };
    g.searches += 1;
    g.agents.add(r.agent);
    questionGroups.set(key, g);
  }
  const questions = [...questionGroups.values()]
    .map((g) => ({ ...g, agents: [...g.agents].sort() }))
    .sort((a, b) => b.searches - a.searches || a.query.localeCompare(b.query));
  return {
    days,
    from: dayList[0],
    to: today,
    total: external.length,
    ownChecks: rows.length - outside.length,
    unfilledTemplates: outside.length - external.length,
    bySite: { US: external.filter((r) => r.site === 'US').length, EU: external.filter((r) => r.site === 'EU').length },
    perDay,
    agents,
    questions,
    weak: questions.filter((q) => q.weak),
  };
}

export const PURPOSE_LABELS = {
  user: 'AI fetching for a person',
  'ai-search': 'AI search indexing',
  training: 'AI training crawls',
  search: 'Search engines',
};
const PURPOSE_ORDER = ['user', 'ai-search', 'training', 'search'];

export function summarizeVisits(rows, { days, today = new Date().toISOString().slice(0, 10) }) {
  const dayList = [];
  for (let i = days - 1; i >= 0; i -= 1) dayList.push(new Date(Date.parse(today) - i * 86400000).toISOString().slice(0, 10));
  const hits = (list) => list.reduce((n, r) => n + Number(r.hits || 0), 0);
  const ai = rows.filter((r) => r.purpose !== 'search');
  const group = (list, keyOf, init) => {
    const map = new Map();
    for (const r of list) {
      const key = keyOf(r);
      const g = map.get(key) || { ...init(r), hits: 0, bots: new Set(), paths: new Set() };
      g.hits += Number(r.hits || 0);
      g.bots.add(r.bot);
      g.paths.add(r.path);
      map.set(key, g);
    }
    return [...map.values()]
      .map(({ bots, paths, ...g }) => ({ ...g, bots: [...bots].sort(), pages: paths.size }))
      .sort((a, b) => b.hits - a.hits);
  };
  const byBot = group(rows, (r) => r.bot, (r) => ({ bot: r.bot, operator: r.operator, purpose: r.purpose }))
    .map((b) => ({ ...b, US: hits(rows.filter((r) => r.bot === b.bot && r.site === 'US')), EU: hits(rows.filter((r) => r.bot === b.bot && r.site === 'EU')) }));
  return {
    days,
    from: dayList[0],
    to: today,
    total: hits(rows),
    aiTotal: hits(ai),
    bySite: { US: hits(ai.filter((r) => r.site === 'US')), EU: hits(ai.filter((r) => r.site === 'EU')) },
    byPurpose: PURPOSE_ORDER.map((purpose) => ({ purpose, label: PURPOSE_LABELS[purpose], hits: hits(rows.filter((r) => r.purpose === purpose)) })),
    perDay: dayList.map((day) => ({
      day,
      US: hits(ai.filter((r) => r.day === day && r.site === 'US')),
      EU: hits(ai.filter((r) => r.day === day && r.site === 'EU')),
    })),
    byBot,
    userPages: group(rows.filter((r) => r.purpose === 'user' && Number(r.status) < 400), (r) => `${r.site}|${r.path}`, (r) => ({ site: r.site, path: r.path })),
    aiPages: group(ai.filter((r) => Number(r.status) < 400), (r) => `${r.site}|${r.path}`, (r) => ({ site: r.site, path: r.path, kind: r.kind })),
    agentFiles: group(ai.filter((r) => ['llms', 'markdown', 'robots', 'sitemap'].includes(r.kind)), (r) => `${r.site}|${r.path}`, (r) => ({ site: r.site, path: r.path, kind: r.kind })),
    errors: group(ai.filter((r) => Number(r.status) >= 400), (r) => `${r.site}|${r.path}|${r.status}`, (r) => ({ site: r.site, path: r.path, status: Number(r.status) })),
  };
}

function visitsText(v) {
  if (!v) return ['Agent page visits: not available (the visit log table does not exist yet).'];
  const pageLine = (p) => `  ${p.site}  ${String(p.hits).padStart(5)}  ${p.path}  (${p.bots.join(', ')})`;
  return [
    `Agent page visits, ${v.from} to ${v.to}`,
    `${v.aiTotal} requests by AI agents (US ${v.bySite.US}, EU ${v.bySite.EU}); ${v.total - v.aiTotal} by search engines`,
    '',
    'By purpose:',
    ...v.byPurpose.map((p) => `  ${String(p.hits).padStart(6)}  ${p.label}`),
    '',
    'By agent (requests, US / EU, pages):',
    ...(v.byBot.length ? v.byBot.map((b) => `  ${String(b.hits).padStart(6)}  ${b.bot.padEnd(22)} ${String(b.US).padStart(5)} / ${String(b.EU).padEnd(5)} ${b.pages} pages  (${b.operator}, ${PURPOSE_LABELS[b.purpose] || b.purpose})`) : ['  none yet']),
    '',
    'Pages AI assistants fetched for people:',
    ...(v.userPages.length ? v.userPages.slice(0, 20).map(pageLine) : ['  none yet']),
    '',
    'AI files read (llms.txt, Markdown, robots, sitemap):',
    ...(v.agentFiles.length ? v.agentFiles.slice(0, 20).map(pageLine) : ['  none yet']),
    '',
    'Errors AI agents hit:',
    ...(v.errors.length ? v.errors.slice(0, 20).map((e) => `  ${e.site}  ${String(e.hits).padStart(5)}  ${e.status}  ${e.path}  (${e.bots.join(', ')})`) : ['  none']),
    '',
  ];
}

function textReport(s, v) {
  const lines = [
    ...visitsText(v),
    `Agent site search, ${s.from} to ${s.to}`,
    `${s.total} searches by agents (US ${s.bySite.US}, EU ${s.bySite.EU}); ${s.ownChecks} from our own checks, not counted`,
    ...(s.unfilledTemplates ? [`${s.unfilledTemplates} requests sent the address template ({query}) without a question, not counted`] : []),
    '',
    'By agent:',
    ...(s.agents.length ? s.agents.map((a) => `  ${String(a.searches).padStart(5)}  ${a.agent}`) : ['  none yet']),
    '',
    'Most asked (site, searches, top page):',
    ...(s.questions.length ? s.questions.slice(0, 20).map((q) => `  ${q.site}  ${String(q.searches).padStart(4)}  ${q.query}  ->  ${q.topPath || '(nothing)'}`) : ['  none yet']),
    '',
    'Weak answers (possible missing content):',
    ...(s.weak.length ? s.weak.slice(0, 20).map((q) => `  ${q.site}  ${String(q.searches).padStart(4)}  ${q.query}  ->  ${q.topPath || '(nothing)'}`) : ['  none']),
  ];
  return lines.join('\n');
}

const esc = (v) => String(v ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));

function visitsHtml(v) {
  if (!v) return '<section class="card"><h2>Agent page visits</h2><p class="empty">Not available: the visit log table does not exist yet.</p></section>';
  const max = Math.max(1, ...v.perDay.map((d) => d.US + d.EU));
  const bars = v.perDay.map((d) => `<div class="bar" title="${esc(d.day)}: US ${d.US}, EU ${d.EU}"><span class="eu" style="height:${(d.EU / max) * 100}%"></span><span class="us" style="height:${(d.US / max) * 100}%"></span></div>`).join('');
  const pageTable = (list, empty) => (list.length
    ? `<div class="scroll"><table><thead><tr><th>Site</th><th class="num">Requests</th><th>Path</th><th>Agents</th></tr></thead><tbody>${list.slice(0, 50).map((p) => `<tr><td>${esc(p.site)}</td><td class="num">${p.hits}</td><td><code>${esc(p.path)}</code></td><td>${esc(p.bots.join(', '))}</td></tr>`).join('')}</tbody></table></div>`
    : `<p class="empty">${empty}</p>`);
  const botRows = v.byBot.map((b) => `<tr><td>${esc(b.bot)}</td><td>${esc(b.operator)}</td><td>${esc(PURPOSE_LABELS[b.purpose] || b.purpose)}</td><td class="num">${b.US}</td><td class="num">${b.EU}</td><td class="num">${b.pages}</td></tr>`).join('');
  const errorRows = v.errors.slice(0, 50).map((e) => `<tr><td>${esc(e.site)}</td><td class="num">${e.hits}</td><td class="num">${e.status}</td><td><code>${esc(e.path)}</code></td><td>${esc(e.bots.join(', '))}</td></tr>`).join('');
  return `<div class="stats">
${v.byPurpose.map((p) => `<div class="card stat"><div class="n">${p.hits}</div><div class="l">${esc(p.label)}</div></div>`).join('\n')}
</div>
<section class="card"><h2>AI agent requests per day</h2>
<div class="chart" role="img" aria-label="AI agent requests per day, US and EU">${bars}</div>
<div class="axis"><span>${esc(v.from)}</span><span>${esc(v.to)}</span></div>
<div class="legend"><span><i style="background:var(--us)"></i>US</span><span><i style="background:var(--eu)"></i>EU</span><span>Search engines are left out of this chart.</span></div>
</section>
<section class="card"><h2>Which agents visit</h2>
${v.byBot.length ? `<div class="scroll"><table><thead><tr><th>Agent</th><th>Operator</th><th>Purpose</th><th class="num">US</th><th class="num">EU</th><th class="num">Pages</th></tr></thead><tbody>${botRows}</tbody></table></div>` : '<p class="empty">No agent visits yet.</p>'}
<p class="note" style="margin:12px 0 0">Named from the user agent, which a client can fake. GA4 never sees these visits because agents do not run JavaScript.</p>
</section>
<section class="card"><h2>Pages AI assistants fetched for people</h2>
<p class="note">Live fetches made because someone asked ChatGPT, Claude, Perplexity or another assistant a question.</p>
${pageTable(v.userPages, 'None yet.')}
</section>
<section class="card"><h2>AI files read</h2>
${pageTable(v.agentFiles, 'None yet.')}
</section>
<section class="card weak"><h2>Errors AI agents hit</h2>
${errorRows ? `<div class="scroll"><table><thead><tr><th>Site</th><th class="num">Requests</th><th class="num">Status</th><th>Path</th><th>Agents</th></tr></thead><tbody>${errorRows}</tbody></table></div>` : '<p class="empty">None.</p>'}
</section>`;
}

export function htmlReport(s, generatedAt = new Date().toISOString(), v = null) {
  const max = Math.max(1, ...s.perDay.map((d) => d.US + d.EU));
  const bars = s.perDay.map((d) => {
    const us = (d.US / max) * 100;
    const eu = (d.EU / max) * 100;
    return `<div class="bar" title="${esc(d.day)}: US ${d.US}, EU ${d.EU}"><span class="eu" style="height:${eu}%"></span><span class="us" style="height:${us}%"></span></div>`;
  }).join('');
  const questionRows = (list) => list.slice(0, 50).map((q) => `<tr><td>${esc(q.site)}</td><td class="num">${q.searches}</td><td>${esc(q.query)}</td><td><code>${esc(q.topPath || '—')}</code></td><td>${esc(q.agents.join(', '))}</td></tr>`).join('');
  const table = (list, empty) => (list.length
    ? `<div class="scroll"><table><thead><tr><th>Site</th><th class="num">Searches</th><th>Question</th><th>Top page</th><th>Agents</th></tr></thead><tbody>${questionRows(list)}</tbody></table></div>`
    : `<p class="empty">${empty}</p>`);
  const agentRows = s.agents.map((a) => `<tr><td>${esc(a.agent)}</td><td class="num">${a.searches}</td></tr>`).join('');
  return `<!doctype html>
<html lang="en">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<title>Agent Activity Report</title>
<style>
:root{--bg:#f7f7f5;--card:#fff;--text:#1b1b1f;--muted:#64646e;--line:#e3e3e0;--us:#2f6fdb;--eu:#e08a1e;--weak:#b4402a}
@media (prefers-color-scheme:dark){:root:not([data-theme="light"]){--bg:#121214;--card:#1c1c20;--text:#ececef;--muted:#9a9aa5;--line:#2c2c32;--us:#6b9bf0;--eu:#f0a54a;--weak:#ef7d63}}
:root[data-theme="dark"]{--bg:#121214;--card:#1c1c20;--text:#ececef;--muted:#9a9aa5;--line:#2c2c32;--us:#6b9bf0;--eu:#f0a54a;--weak:#ef7d63}
*{box-sizing:border-box}body{margin:0;background:var(--bg);color:var(--text);font:15px/1.5 system-ui,-apple-system,"Segoe UI",sans-serif}
main{max-width:1000px;margin:0 auto;padding:32px 16px 64px}
h1{font-size:26px;margin:0 0 4px}h2{font-size:17px;margin:0 0 12px}.sub{color:var(--muted);margin:0 0 24px}
.stats{display:grid;grid-template-columns:repeat(auto-fit,minmax(150px,1fr));gap:12px;margin-bottom:16px}
.card{background:var(--card);border:1px solid var(--line);border-radius:12px;padding:16px;margin-bottom:16px}
.stat .n{font-size:28px;font-weight:650;font-variant-numeric:tabular-nums}.stat .l{color:var(--muted);font-size:13px}
.chart{display:flex;align-items:flex-end;gap:3px;height:140px;border-bottom:1px solid var(--line)}
.bar{flex:1;height:100%;display:flex;flex-direction:column;justify-content:flex-end;min-width:2px}
.bar .us{background:var(--us);border-radius:2px 2px 0 0}.bar .eu{background:var(--eu);order:2}
.axis{display:flex;justify-content:space-between;color:var(--muted);font-size:12px;margin-top:6px}
.legend{display:flex;gap:16px;font-size:13px;color:var(--muted);margin-top:8px}.legend i{display:inline-block;width:10px;height:10px;border-radius:2px;margin-right:6px;vertical-align:-1px}
.scroll{overflow-x:auto}table{width:100%;border-collapse:collapse;font-size:14px}
th,td{text-align:left;padding:8px 10px;border-bottom:1px solid var(--line);vertical-align:top}th{color:var(--muted);font-weight:550;font-size:13px}
.num{text-align:right;font-variant-numeric:tabular-nums}code{font-size:13px}.empty{color:var(--muted);margin:0}
.weak h2{color:var(--weak)}h2.part{font-size:20px;margin:32px 0 12px}.note{color:var(--muted);font-size:13px;margin:-4px 0 12px}
</style>
</head>
<body>
<main>
<h1>Agent activity</h1>
<p class="sub">AI agents and crawlers on timemission.com and timemission.eu, ${esc(s.from)} to ${esc(s.to)}. Generated ${esc(generatedAt.slice(0, 16).replace('T', ' '))} UTC.</p>
${visitsHtml(v)}
<h2 class="part">Agent site search</h2>
<div class="stats">
<div class="card stat"><div class="n">${s.total}</div><div class="l">Searches by agents</div></div>
<div class="card stat"><div class="n">${s.bySite.US}</div><div class="l">US site</div></div>
<div class="card stat"><div class="n">${s.bySite.EU}</div><div class="l">EU site</div></div>
<div class="card stat"><div class="n">${s.weak.length}</div><div class="l">Questions with weak answers</div></div>
</div>
<section class="card"><h2>Searches per day</h2>
<div class="chart" role="img" aria-label="Searches per day, US and EU">${bars}</div>
<div class="axis"><span>${esc(s.from)}</span><span>${esc(s.to)}</span></div>
<div class="legend"><span><i style="background:var(--us)"></i>US</span><span><i style="background:var(--eu)"></i>EU</span><span>Our own checks (${s.ownChecks}) are left out.${s.unfilledTemplates ? ` So are ${s.unfilledTemplates} requests that sent the address template without a question.` : ''}</span></div>
</section>
<section class="card"><h2>Which agents search</h2>
${s.agents.length ? `<table><thead><tr><th>Agent</th><th class="num">Searches</th></tr></thead><tbody>${agentRows}</tbody></table>` : '<p class="empty">No agent searches yet.</p>'}
<p class="note" style="margin:12px 0 0">Named from the user agent. "browser" and "script" are people or tools calling the endpoint directly.</p>
</section>
<section class="card weak"><h2>Weak answers</h2>
<p class="note">Questions where no page matched well. These point to content the site may be missing.</p>
${table(s.weak, 'None so far.')}
</section>
<section class="card"><h2>Most asked</h2>
${table(s.questions, 'No questions yet.')}
</section>
</main>
</body>
</html>
`;
}

// The visit table arrives with migration 0004; until it is applied the
// report still shows searches.
function queryOptional(config, database, sql) {
  try {
    return query(config, database, sql);
  } catch (error) {
    if (/no such table/i.test(error.message)) return null;
    throw error;
  }
}

async function main() {
  const args = parseArgs(process.argv.slice(2));
  const { file, dir } = writeConfig();
  const rows = [];
  let visitRows = [];
  try {
    const since = new Date(Date.now() - (args.days - 1) * 86400000).toISOString().slice(0, 10);
    for (const { site, database } of SITES) {
      const sql = `SELECT day, agent, query, result_count, top_path, keyword_matches, best_similarity FROM agent_search_log WHERE day >= '${since}' ORDER BY at`;
      for (const row of query(file, database, sql)) rows.push({ ...row, site });
      const visits = queryOptional(file, database, `SELECT day, bot, operator, purpose, path, kind, status, hits FROM agent_visit_daily WHERE day >= '${since}'`);
      if (visits === null) visitRows = null;
      else if (visitRows) for (const row of visits) visitRows.push({ ...row, site });
    }
  } finally {
    fs.rmSync(dir, { recursive: true, force: true });
  }
  const summary = summarize(rows, { days: args.days });
  const visits = visitRows ? summarizeVisits(visitRows, { days: args.days }) : null;
  console.log(textReport(summary, visits));
  if (args.html) {
    fs.writeFileSync(path.resolve(args.html), htmlReport(summary, undefined, visits));
    console.log(`\nWrote ${args.html}`);
  }
}

if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  main().catch((error) => {
    console.error(error.message);
    process.exit(1);
  });
}
