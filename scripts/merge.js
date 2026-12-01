// 由 GitHub Actions 每日执行：拉取四个订阅源，同类择优去重，输出 dist/gkd.json5
const fs = require('fs');
const path = require('path');

const SRC = [
  ['https://cdn.jsdelivr.net/gh/Lin-arm/GKD_subscription@main/dist/gkd.json5', 'Lin-arm'],
  ['https://cdn.jsdelivr.net/gh/Dear-Ded/gkd-subscription@main/dist/gkd.json5', '清净订阅'],
  ['https://cdn.jsdelivr.net/gh/oklazeno/gkd-subscription@main/gkd.json5', 'oklazeno'],
  ['https://cdn.jsdelivr.net/gh/MengNianxiaoyao/gkd-subscription@main/dist/gkd.json5', '梦念逍遥'],
];

const stable = (o) => (o === null || typeof o !== 'object') ? JSON.stringify(o)
  : Array.isArray(o) ? '[' + o.map(stable).join(',') + ']'
    : '{' + Object.keys(o).sort().map(k => JSON.stringify(k) + ':' + stable(o[k])).join(',') + '}';

const actsOf = (r) => typeof r === 'string' ? [] : (Array.isArray(r.activityIds) ? r.activityIds : (r.activityIds ? [r.activityIds] : []));
const hasProof = (r) => typeof r === 'object' && !!(r.exampleUrls || r.snapshotUrls);

function specificity(r) {
  const m = typeof r === 'string' ? r : String(r.matches || r.anyMatches || '');
  let s = m.length;
  s += (m.match(/!/g) || []).length * 6;
  s += (m.match(/clickable|visibleToUser/g) || []).length * 5;
  s += (m.match(/vid=|id=/g) || []).length * 4;
  s += actsOf(r).length * 3;
  if (hasProof(r)) s += 10;
  return s;
}

function groupScore(g) {
  const rules = Array.isArray(g.rules) ? g.rules : (g.rules ? [g.rules] : []).filter(Boolean);
  const acts = (g.activityIds ? 1 : 0) + rules.reduce((t, r) => t + actsOf(r).length, 0);
  const proof = rules.filter(hasProof).length;
  return acts * 25 + proof * 15 + Math.min(rules.length, 6) * 5 + (g.matchTime ? 5 : 0);
}

const parse = (txt) => Function('return (' + txt + ')')();

(async () => {
  const appMap = new Map();
  const gMap = new Map();
  for (const [url, label] of SRC) {
    try {
      const res = await fetch(url, { headers: { 'user-agent': 'gkd-merged-bot' } });
      if (!res.ok) throw new Error('HTTP ' + res.status);
      const o = parse(await res.text());
      console.log(`${label}: ${(o.apps || []).length} 个应用`);
      for (const app of (o.apps || [])) {
        let rec = appMap.get(app.id);
        if (!rec) {
          const meta = {};
          for (const k of Object.keys(app)) if (!['groups', 'key'].includes(k)) meta[k] = app[k];
          rec = { meta, groups: new Map() };
          appMap.set(app.id, rec);
        }
        for (const g of (app.groups || [])) {
          const name = (g.name || '').trim() || ('组' + (g.key ?? ''));
          const rules = (Array.isArray(g.rules) ? g.rules : [g.rules]).filter(Boolean);
          if (!rules.length) continue;
          const cur = rec.groups.get(name);
          const sc = groupScore(g);
          const gmeta = {};
          for (const k of Object.keys(g)) if (k !== 'rules' && k !== 'key') gmeta[k] = g[k];
          if (!cur) {
            rec.groups.set(name, { meta: gmeta, rules: new Map(rules.map(r => [stable(r), r])), score: sc, from: label });
          } else if (sc > cur.score) {
            rec.groups.set(name, { meta: gmeta, rules: new Map(rules.map(r => [stable(r), r])), score: sc, from: label });
          } else {
            const seen = new Set();
            for (const r of cur.rules.values()) actsOf(r).forEach(a => seen.add(a));
            if (cur.meta.activityIds) [].concat(cur.meta.activityIds).forEach(a => seen.add(a));
            for (const r of rules) {
              const acts = actsOf(r);
              if (acts.length && acts.every(a => seen.has(a))) continue;
              const fp = stable(r);
              if (!cur.rules.has(fp)) cur.rules.set(fp, r);
            }
          }
        }
      }
      for (const g of (o.globalGroups || [])) {
        const name = (g.name || '').trim();
        const rules = (Array.isArray(g.rules) ? g.rules : [g.rules]).filter(Boolean);
        if (!rules.length) continue;
        const cur = gMap.get(name);
        const gmeta = {};
        for (const k of Object.keys(g)) if (k !== 'rules' && k !== 'key') gmeta[k] = g[k];
        if (!cur || groupScore(g) > cur.score) {
          gMap.set(name, { meta: gmeta, rules: new Map(rules.map(r => [stable(r), r])), score: groupScore(g) });
        }
      }
    } catch (e) {
      console.log(`${label}: 下载或解析失败 ${e.message}`);
    }
  }

  for (const [, rec] of appMap) {
    for (const [, ge] of rec.groups) {
      if (ge.rules.size <= 2) continue;
      const buckets = new Map();
      for (const [fp, r] of ge.rules) {
        const k = actsOf(r).join('|') || '_';
        if (!buckets.has(k)) buckets.set(k, []);
        buckets.get(k).push([fp, r, specificity(r)]);
      }
      const keep = new Map();
      for (const [, arr] of buckets) {
        arr.sort((a, c) => c[2] - a[2]);
        const n = Math.min(arr.length, 2);
        for (let i = 0; i < n; i++) keep.set(arr[i][0], arr[i][1]);
      }
      ge.rules = keep;
    }
  }

  const emit = (map) => {
    const out = [];
    for (const [, ge] of map) {
      const g = { key: out.length, name: ge.meta.name };
      for (const key of Object.keys(ge.meta)) if (key !== 'name') g[key] = ge.meta[key];
      g.rules = [...ge.rules.values()].map(r => {
        if (typeof r === 'string') return r;
        const c = {};
        for (const kk of Object.keys(r)) if (!['exampleUrls', 'snapshotUrls', 'excludeSnapshotUrls'].includes(kk)) c[kk] = r[kk];
        return Object.keys(c).length === 1 && c.matches !== undefined ? c.matches : c;
      });
      if (!g.rules.length) continue;
      out.push(g);
    }
    out.forEach((g, i) => { g.key = i; });
    return out;
  };

  const apps = [];
  for (const [id, rec] of appMap) {
    const a = { id, name: rec.meta.name, groups: emit(rec.groups) };
    for (const k of Object.keys(rec.meta)) if (!['name', 'id'].includes(k)) a[k] = rec.meta[k];
    if (a.groups.length) apps.push(a);
  }

  const d = new Date();
  const ver = Number('' + d.getUTCFullYear() + String(d.getUTCMonth() + 1).padStart(2, '0') + String(d.getUTCDate()).padStart(2, '0') + String(d.getUTCHours()).padStart(2, '0'));
  const sub = {
    id: 'merged-splash-subscription',
    name: '整合开屏订阅（Lin-arm + 清净 + oklazeno + 梦念逍遥）',
    version: ver,
    apps,
    globalGroups: emit(gMap),
  };
  const dir = path.resolve(__dirname, '..', 'dist');
  fs.mkdirSync(dir, { recursive: true });
  fs.writeFileSync(path.join(dir, 'gkd.json5'), JSON.stringify(sub, null, 1));
  const totalRules = apps.reduce((s, a) => s + a.groups.reduce((t, g) => t + g.rules.length, 0), 0);
  console.log(`完成: ${apps.length} 应用 / ${apps.reduce((s, a) => s + a.groups.length, 0)} 组 / ${totalRules} 条规则, version=${ver}`);
})();
