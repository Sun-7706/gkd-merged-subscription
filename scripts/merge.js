// gkd 多源合并（模拟 GKD-Merged 流程）：来源优先级 → 组去重 → key 重分配 → preKeys 同步修正
const fs = require('fs');
const path = require('path');

const SRC = [
  {
    key: 'linarm',
    label: 'Lin-arm/GKD_subscription',
    repo: 'https://github.com/Lin-arm/GKD_subscription',
    role: '主力（社区续更，每日发布，规则字段最规范）',
    url: 'https://cdn.jsdelivr.net/gh/Lin-arm/GKD_subscription@main/dist/gkd.json5',
  },
  {
    key: 's362',
    label: '362115815/GKD_subscription',
    repo: 'https://github.com/362115815/GKD_subscription',
    role: '主力（AIsouler 规则续更版，886 个应用，低误触低消耗）',
    url: 'https://cdn.jsdelivr.net/gh/362115815/GKD_subscription@main/dist/AIsouler_gkd.json5',
  },
  {
    key: 'dearded',
    label: 'Dear-Ded/gkd-subscription 清净订阅',
    repo: 'https://github.com/Dear-Ded/gkd-subscription',
    role: '补充（开屏覆盖最全，喜马拉雅等做自有精修覆写）',
    url: 'https://cdn.jsdelivr.net/gh/Dear-Ded/gkd-subscription@main/dist/gkd.json5',
  },
  {
    key: 'oklazeno',
    label: 'oklazeno/gkd-subscription',
    repo: 'https://github.com/oklazeno/gkd-subscription',
    role: '补充（社区整合版，补小众应用开屏）',
    url: 'https://cdn.jsdelivr.net/gh/oklazeno/gkd-subscription@main/gkd.json5',
  },
];

const strip = (r) => {
  if (r === null || typeof r !== 'object') return JSON.stringify(r);
  if (Array.isArray(r)) return '[' + r.map(strip).join(',') + ']';
  return '{' + Object.keys(r).sort().map(k => JSON.stringify(k) + ':' + strip(r[k])).join(',') + '}';
};
const fpRule = (r) => {
  if (typeof r === 'string') return 'S' + r;
  const c = {};
  for (const k of Object.keys(r)) if (!['key', 'preKeys', 'exampleUrls', 'snapshotUrls', 'excludeSnapshotUrls'].includes(k)) c[k] = r[k];
  return 'O' + strip(c);
};
const actsOf = (r) => typeof r === 'string' ? [] : (Array.isArray(r.activityIds) ? r.activityIds : (r.activityIds ? [r.activityIds] : []));
const hasProof = (r) => typeof r === 'object' && !!(r.exampleUrls || r.snapshotUrls);

function groupScore(g) {
  const rules = Array.isArray(g.rules) ? g.rules : [g.rules].filter(Boolean);
  const acts = (g.activityIds ? 1 : 0) + rules.reduce((t, r) => t + actsOf(r).length, 0);
  const proof = rules.filter(hasProof).length;
  return acts * 25 + proof * 15 + Math.min(rules.length, 6) * 5 + (g.matchTime ? 5 : 0);
}

function nextVersion() {
  const p = path.resolve(__dirname, '..', 'dist', 'gkd-version.txt');
  try {
    if (fs.existsSync(p)) {
      const n = Number(fs.readFileSync(p, 'utf8').trim());
      if (!Number.isNaN(n) && n > 0) return n + 1;
    }
  } catch (e) { /* 首次构建 */ }
  return 1;
}

(async () => {
  const appMap = new Map();
  const gGlobal = new Map();
  const stats = { 收录: {}, 替换: 0, 补充规则: 0, 去重: 0, preKeys改写: 0, preKeys丢弃: 0 };

  for (const s of SRC) {
    let o;
    try {
      const res = await fetch(s.url, { headers: { 'user-agent': 'gkd-merge-bot' } });
      if (!res.ok) throw new Error('HTTP ' + res.status);
      o = Function('return (' + (await res.text()) + ')')();
    } catch (e) {
      console.log(`${s.label}: 拉取失败 ${e.message}`);
      continue;
    }
    stats.收录[s.label] = 0;
    for (const app of (o.apps || [])) {
      let rec = appMap.get(app.id);
      if (!rec) {
        const meta = {};
        for (const k of Object.keys(app)) if (!['groups', 'key'].includes(k)) meta[k] = app[k];
        rec = { meta, groups: new Map() };
        appMap.set(app.id, rec);
      }
      for (const g of (app.groups || [])) {
        const name = (g.name || '').trim() || ('未命名组' + (g.key ?? ''));
        const rules = (Array.isArray(g.rules) ? g.rules : [g.rules]).filter(Boolean);
        if (!rules.length) continue;
        const cur = rec.groups.get(name);
        const sc = groupScore(g);
        const mk = (list, origin) => list.map(r => ({
          rule: typeof r === 'string' ? r : { ...r },
          origin,
          oldKey: typeof r === 'object' ? r.key : undefined,
        }));
        const gmeta = {};
        for (const k of Object.keys(g)) if (k !== 'rules' && k !== 'key') gmeta[k] = g[k];
        if (!cur) {
          rec.groups.set(name, { meta: gmeta, rules: mk(rules, s.key), score: sc, origin: s.key });
          stats.收录[s.label] += 1;
        } else if (sc >= cur.score + 30) {
          rec.groups.set(name, { meta: gmeta, rules: mk(rules, s.key), score: sc, origin: s.key });
          stats.替换 += 1;
        } else {
          const seen = new Set();
          for (const it of cur.rules) actsOf(it.rule).forEach(a => seen.add(a));
          if (cur.meta.activityIds) [].concat(cur.meta.activityIds).forEach(a => seen.add(a));
          const seenFp = new Set(cur.rules.map(it => fpRule(it.rule)));
          for (const raw of rules) {
            const fpr = fpRule(raw);
            if (seenFp.has(fpr)) { stats.去重++; continue; }
            const acts = actsOf(raw);
            if (acts.length && acts.every(a => seen.has(a))) { stats.去重++; continue; }
            cur.rules.push({ rule: typeof raw === 'string' ? raw : { ...raw }, origin: s.key, oldKey: typeof raw === 'object' ? raw.key : undefined });
            seenFp.add(fpr);
            stats.补充规则++;
          }
        }
      }
    }
    for (const g of (o.globalGroups || [])) {
      const name = (g.name || '').trim();
      if (gGlobal.has(name)) continue;
      const rules = (Array.isArray(g.rules) ? g.rules : [g.rules]).filter(Boolean);
      if (!rules.length) continue;
      const gmeta = {};
      for (const k of Object.keys(g)) if (k !== 'rules' && k !== 'key') gmeta[k] = g[k];
      gGlobal.set(name, {
        meta: gmeta,
        rules: rules.map(r => ({ rule: typeof r === 'string' ? r : { ...r }, origin: s.key, oldKey: typeof r === 'object' ? r.key : undefined })),
        origin: s.key,
      });
    }
  }

  const RULE_KEEP = ['matches', 'anyMatches', 'activityIds', 'excludeActivityIds', 'excludeMatches', 'excludeActions', 'action', 'actionMaximum', 'actionCd', 'actionDelay', 'resetMatch', 'resetMatchTime', 'position', 'matchesType', 'preKeys'];

  const emitGroup = (ge, newKey) => {
    const g = { key: newKey, name: ge.meta.name };
    for (const k of Object.keys(ge.meta)) if (k !== 'name') g[k] = ge.meta[k];

    const map = new Map();
    const byFp = new Map();
    ge.rules.forEach((it, i) => {
      const fp = fpRule(it.rule);
      if (!byFp.has(fp)) byFp.set(fp, i);
      if (typeof it.rule === 'object' && it.oldKey !== undefined) map.set(it.origin + '#' + it.oldKey, i);
    });

    g.rules = ge.rules.map((it, i) => {
      if (typeof it.rule === 'string') return it.rule;
      const src = it.rule;
      const out = { key: i };
      for (const k of RULE_KEEP) if (src[k] !== undefined) out[k] = src[k];
      if (src.preKeys !== undefined) {
        const pks = [].concat(src.preKeys).map(p => {
          const hit = map.get(it.origin + '#' + p);
          if (hit !== undefined) { stats.preKeys改写++; return hit; }
          const f = byFp.get(it.origin + '#' + p);
          if (f !== undefined) { stats.preKeys改写++; return f; }
          stats.preKeys丢弃++;
          return null;
        }).filter(v => v !== null);
        if (pks.length) out.preKeys = pks; else delete out.preKeys;
      }
      return out;
    });
    return g;
  };

  const apps = [];
  for (const [id, rec] of appMap) {
    const groups = [];
    let gi = 0;
    for (const [, ge] of rec.groups) {
      const g = emitGroup(ge, gi);
      if (!g.rules.length) continue;
      gi++;
      groups.push(g);
    }
    if (!groups.length) continue;
    groups.forEach((g, i) => { g.key = i; });
    const a = { id, name: rec.meta.name, groups };
    for (const k of Object.keys(rec.meta)) if (!['name', 'id'].includes(k)) a[k] = rec.meta[k];
    apps.push(a);
  }

  const gg = [];
  for (const [, ge] of gGlobal) {
    const g = emitGroup(ge, gg.length);
    if (g.rules.length) gg.push(g);
  }
  gg.forEach((g, i) => { g.key = i; });

  const ver = nextVersion();
  const totalGroups = apps.reduce((s, a) => s + a.groups.length, 0);
  const totalRules = apps.reduce((s, a) => s + a.groups.reduce((t, g) => t + g.rules.length, 0), 0);
  const head = [
    '// ============================================================',
    '// GKD 多源合并订阅',
    '// 合并来源（按优先级从高到低）：',
    ...SRC.map((s, i) => `//   ${i + 1}. ${s.label} —— ${s.role}\n//      ${s.repo}`),
    '//',
    '// 合并处理：',
    '//   1. 同一应用同名规则组按来源优先级保留，低优先级仅补充其独有的界面覆盖；',
    '//      若低优先级版本质量明显更高（activityIds 限定更多 / 带官方快照实证）则整组替换。',
    '//   2. 规则级 key 与组级 key 全部重新分配，保证应用内唯一、连续。',
    '//   3. 重分配后同步改写所有 preKeys 引用；引用已失效的项被剔除，空数组则删除该字段。',
    '//   4. 规则指纹去重（忽略 key / preKeys / 快照字段），跨源完全重复的规则被合并。',
    '//   5. 全局规则组只保留一套，按来源优先级取首次出现的版本，不叠加过宽的 matches。',
    '//',
    `// 生成时间：${new Date().toISOString()}`,
    `// 规模：${apps.length} 个应用 / ${totalGroups} 个规则组 / ${totalRules} 条规则`,
    '// ============================================================',
    '',
  ].join('\n');

  const sub = {
    id: '20261201',
    name: 'GKD 多源合并订阅（开屏广告优先）',
    version: ver,
    author: 'Sun-7706',
    updateUrl: 'https://cdn.jsdelivr.net/gh/Sun-7706/gkd-merged-subscription@main/dist/gkd.json5',
    globalGroups: gg,
    apps,
  };

  const tail = [
    '',
    '// ============================================================',
    '// 上传后的订阅链接格式：',
    '//   https://raw.githubusercontent.com/你的用户名/仓库名/main/dist/gkd.json5',
    '// 本项目实际地址：',
    '//   https://raw.githubusercontent.com/Sun-7706/gkd-merged-subscription/main/dist/gkd.json5',
    '//   https://cdn.jsdelivr.net/gh/Sun-7706/gkd-merged-subscription@main/dist/gkd.json5',
    '// ============================================================',
  ].join('\n');

  const text = head + JSON.stringify(sub, null, 1) + tail;
  const dir = path.resolve(__dirname, '..', 'dist');
  fs.mkdirSync(dir, { recursive: true });
  fs.writeFileSync(path.join(dir, 'gkd.json5'), text);
  fs.writeFileSync(path.join(dir, 'gkd-version.txt'), String(ver));

  console.log('来源收录：');
  Object.entries(stats.收录).forEach(([k, v]) => console.log('  ' + k + ': ' + v + ' 组'));
  console.log(`整组替换 ${stats.替换} / 补充规则 ${stats.补充规则} / 指纹去重 ${stats.去重} / preKeys 改写 ${stats.preKeys改写} / preKeys 丢弃 ${stats.preKeys丢弃}`);
  console.log(`完成 version=${ver} apps=${apps.length} 组=${totalGroups} 规则=${totalRules} 全局组=${gg.length} 体积=${(Buffer.byteLength(text) / 1024 / 1024).toFixed(2)}MB`);
})();
