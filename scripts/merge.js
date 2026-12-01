// gkd 多源合并（模拟 GKD-Merged 流程）：来源优先级 → 组去重 → key 重分配 → preKeys 同步修正
const fs = require('fs');
const path = require('path');

const SRC = [
  {
    key: 'linarm',
    label: 'Lin-arm/GKD_subscription（★7830）',
    repo: 'https://github.com/Lin-arm/GKD_subscription',
    role: '主力（社区续更，每日发布，规则字段最规范）',
    url: 'https://cdn.jsdelivr.net/gh/Lin-arm/GKD_subscription@main/dist/gkd.json5',
  },
  {
    key: 's362',
    label: '362115815/GKD_subscription（AIsouler 续更，v407）',
    repo: 'https://github.com/362115815/GKD_subscription',
    role: '主力（AIsouler 规则最新续更版，886 应用，低误触低消耗）',
    url: 'https://cdn.jsdelivr.net/gh/362115815/GKD_subscription@main/dist/AIsouler_gkd.json5',
  },
  {
    key: 'aoguai',
    label: 'aoguai/subscription（★1177）',
    repo: 'https://github.com/aoguai/subscription',
    role: '主力（官方订阅归档后的活跃维护版，610 应用）',
    url: 'https://cdn.jsdelivr.net/gh/aoguai/subscription@main/dist/gkd.json5',
  },
  {
    key: 'ganlinte',
    label: 'ganlinte/GKD-subscription（★944）',
    repo: 'https://github.com/ganlinte/GKD-subscription',
    role: '补充（个人维护精选版，610 应用）',
    url: 'https://cdn.jsdelivr.net/gh/ganlinte/GKD-subscription@main/dist/ganlin_gkd.json5',
  },
  {
    key: 'meng',
    label: 'MengNianxiaoyao/gkd-subscription（★501）',
    repo: 'https://github.com/MengNianxiaoyao/gkd-subscription',
    role: '补充（补闲鱼、喜马拉雅等）',
    url: 'https://cdn.jsdelivr.net/gh/MengNianxiaoyao/gkd-subscription@main/dist/gkd.json5',
  },
  {
    key: 'oklazeno',
    label: 'oklazeno/gkd-subscription（★36）',
    repo: 'https://github.com/oklazeno/gkd-subscription',
    role: '补充（社区整合版，1036 应用，覆盖面最广）',
    url: 'https://cdn.jsdelivr.net/gh/oklazeno/gkd-subscription@main/gkd.json5',
  },
  {
    key: 'aisouler_self',
    label: 'AIsouler/gkd-subscription（★35 自用版）',
    repo: 'https://github.com/AIsouler/gkd-subscription',
    role: '补充（作者自用精简版，76 应用）',
    url: 'https://cdn.jsdelivr.net/gh/AIsouler/gkd-subscription@main/dist/gkd.json5',
  },
  {
    key: 'jiuqianyuan',
    label: 'jiuqianyuan/GKD_subscription（★22）',
    repo: 'https://github.com/jiuqianyuan/GKD_subscription',
    role: '补充（776 应用）',
    url: 'https://cdn.jsdelivr.net/gh/jiuqianyuan/GKD_subscription@main/dist/gkd.json5',
  },
  {
    key: 'dearded',
    label: 'Dear-Ded/gkd-subscription（★11）',
    repo: 'https://github.com/Dear-Ded/gkd-subscription',
    role: '补充（开屏覆盖最全，喜马拉雅等有自有精修覆写）',
    url: 'https://cdn.jsdelivr.net/gh/Dear-Ded/gkd-subscription@main/dist/gkd.json5',
  },
  {
    key: 'aisouler_main',
    label: 'AIsouler/GKD_subscription（★12194，已归档）',
    repo: 'https://github.com/AIsouler/GKD_subscription',
    role: '兜底（历史底座 v406，内容已被 362115815 v407 覆盖）',
    url: 'https://cdn.jsdelivr.net/gh/AIsouler/GKD_subscription@main/dist/AIsouler_gkd.json5',
  },
  {
    key: 'official',
    label: 'gkd-kit/subscription（★2932，官方已归档）',
    repo: 'https://github.com/gkd-kit/subscription',
    role: '兜底（官方原版 v185，与 aoguai 内容一致）',
    url: 'https://cdn.jsdelivr.net/gh/gkd-kit/subscription@main/dist/gkd.json5',
  },
];

// ===== 常用应用白名单：只保留高频 App 的规则，其余忽略（靠全局组兜底），以降低体积与误触 =====
const KEEP_APPS = [
  // 核心目标
  'com.jingdong.app.mall', 'com.xunmeng.pinduoduo', 'com.taobao.taobao', 'com.taobao.idlefish',
  'com.netease.cloudmusic', 'com.ximalaya.ting.android', 'com.phoenix.read', 'com.intsig.camscanner',
  'com.eg.android.AlipayGphone', 'com.wuba.zhuanzhuan', 'com.baidu.netdisk', 'com.autonavi.minimap',
  // 高频补充
  'com.tencent.mm', 'com.tencent.mobileqq', 'com.ss.android.ugc.aweme', 'com.ss.android.ugc.live',
  'com.xingin.xhs', 'com.sina.weibo', 'tv.danmaku.bili', 'com.kuaishou.nebula', 'com.smile.gifmaker',
  'com.sankuai.meituan', 'me.ele', 'com.dianping.v1', 'com.MobileTicket', 'com.zhihu.android',
  'com.dragon.read', 'com.tencent.qqlive', 'com.qiyi.video', 'com.youku.phone',
  'com.achievo.vipshop', 'com.shizhuang.duapp', 'com.taobao.trip', 'com.baidu.BaiduMap',
  'com.sdu.didi.psnger', 'com.alibaba.android.rimet', 'com.ss.android.lark',
];

// ===== 本地覆写层：上游缺失或失效的重点应用（喜马拉雅 / 扫描全能王） =====
// 在上述来源合并完成后强制应用，保证每日构建时不被上游版本回退
const OVERRIDES = [
  {
    appId: 'com.ximalaya.ting.android',
    appName: '喜马拉雅',
    groups: [
      {
        name: '开屏广告',
        activityIds: ['.host.activity.MainActivity', '.host.activity.WelComeActivity'],
        matchTime: 15000,
        actionMaximum: 2,
        resetMatch: 'app',
        rules: [
          // 倒计时区域的可点击热区：上游只点不可点击的 xm_ad_host_count_down_text，实际点不动
          { matches: '[vid="xm_ad_host_count_down_click_lay"][clickable=true][visibleToUser=true]', activityIds: ['.host.activity.MainActivity', '.host.activity.WelComeActivity'] },
          { matches: '[vid="host_splash_skip_layout"] > [clickable=true][visibleToUser=true][width<500 && height<300][(text^="跳过" || desc^="跳过" || text*="跳 过")][vid!="xm_ad_host_count_down_click_lay_no_click_view"][vid!="xm_ad_host_shake_click_view"]', activityIds: ['.host.activity.MainActivity', '.host.activity.WelComeActivity'] },
          // 穿山甲 SDK 跳过按钮
          { matches: '[vid="tt_splash_skip_btn"][visibleToUser=true]' },
          // 兜底：短文本跳过按钮（含"跳过广告"这类 4 字以上文案）
          { matches: '[text^="跳过"][text.length<=10][width<400 && height<200][visibleToUser=true]', activityIds: ['.host.activity.MainActivity', '.host.activity.WelComeActivity'] },
          { matches: '[text="跳过广告"][visibleToUser=true]', activityIds: ['.host.activity.MainActivity', '.host.activity.WelComeActivity'] },
        ],
      },
      {
        // 冷启动 2~3 秒后才弹出的全屏开屏（外部投放，底部带"转动手机 跳转详情页"），
        // 跳过按钮文案是"跳过广告"而非"跳过"，所在 activity 不固定，故不做 activityIds 限定
        name: '开屏广告-延迟兜底',
        matchTime: 20000,
        actionMaximum: 2,
        resetMatch: 'app',
        actionCd: 300,
        rules: [
          '[text="跳过广告"][visibleToUser=true]',
          '[text^="跳过"][text.length<=10][width<400 && height<200][visibleToUser=true]',
        ],
      },
      {
        name: '全屏广告-开屏弹窗页',
        activityIds: ['.host.activity.SplashAdActivity'],
        matchTime: 10000,
        actionMaximum: 2,
        rules: [
          { matches: '[vid="main_iv_dislike"][visibleToUser=true]' },
          { matches: '[vid="main_iv_close"][visibleToUser=true]' },
        ],
      },
      {
        name: '全屏广告-免流提示',
        activityIds: ['.host.activity.MainActivity'],
        matchTime: 10000,
        actionMaximum: 1,
        rules: ['[vid="host_iv_close"][visibleToUser=true]'],
      },
      {
        name: '全屏广告-弹窗广告',
        activityIds: ['.host.activity.MainActivity'],
        matchTime: 8000,
        actionMaximum: 1,
        rules: [
          { matches: '[!(text="定时")] + [vid="main_iv_close"][visibleToUser=true]' },
          { matches: '@[vid="host_close_firework"] +2 [vid="host_firework_ad_tag"]' },
        ],
      },
    ],
  },
  {
    appId: 'com.intsig.camscanner',
    appName: '扫描全能王',
    groups: [
      {
        // 开屏广告不是独立启动页，是 MainActivity 里延迟渲染，所以把匹配窗口拉到 20 秒
        name: '开屏广告-延迟弹出',
        activityIds: ['com.intsig.camscanner.mainmenu.mainactivity.MainActivity'],
        matchTime: 20000,
        actionMaximum: 1,
        resetMatch: 'app',
        rules: [
          { matches: '[id="com.intsig.camscanner:id/tv_skip_ad"][visibleToUser=true]' },
          { matches: '[vid="tv_skip_ad"][visibleToUser=true]' },
          { matches: '[text^="跳过"][text.length<=8][width<400 && height<200][visibleToUser=true]', activityIds: ['com.intsig.camscanner.mainmenu.mainactivity.MainActivity'] },
        ],
      },
      {
        // 穿山甲插屏在主界面随时弹出，尺寸与文本双重约束避免误触
        name: '开屏广告-插屏兜底',
        matchTime: 20000,
        actionMaximum: 2,
        resetMatch: 'app',
        rules: ['[text*="跳过"][text.length<=6][width<400 && height<200][visibleToUser=true]'],
      },
      {
        name: '全屏广告-开屏vip提示',
        activityIds: ['com.intsig.camscanner.guide.guidevideo.GuideVideoActivity'],
        matchTime: 15000,
        actionMaximum: 1,
        rules: [
          { matches: '[id="com.intsig.camscanner:id/tv_drop_cnl_close_new"]' },
          { matches: '[vid="tv_drop_cnl_close_new"]' },
        ],
      },
    ],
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
// 提取选择器里的属性值（vid/id/text/desc），去掉包名前缀后归一，用于识别"同一个按钮的不同写法"
const attrsOf = (r) => {
  const m = typeof r === 'string' ? r : (r.matches || r.anyMatches || '');
  const s = Array.isArray(m) ? m.join('') : String(m);
  const vals = (s.match(/"[^"]*"/g) || []).map(v => v.slice(1, -1).split(':').pop()).filter(Boolean).sort();
  return vals.join('§');
};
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
  const stats = { 收录: {}, 替换: 0, 补充规则: 0, 去重: 0, 跨组去重: 0, 跨组去重组: 0, 整组去重: 0, preKeys改写: 0, preKeys丢弃: 0, 覆写: 0 };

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
          const seenAttr = new Set(cur.rules.map(it => attrsOf(it.rule)).filter(Boolean));
          for (const raw of rules) {
            const fpr = fpRule(raw);
            if (seenFp.has(fpr)) { stats.去重++; continue; }
            const at = attrsOf(raw);
            if (at && seenAttr.has(at)) { stats.去重++; continue; }
            const acts = actsOf(raw);
            if (acts.length && acts.every(a => seen.has(a)) && seenAttr.size > 0 && at && [...seenAttr].some(x => x.includes(at) || at.includes(x))) { stats.去重++; continue; }
            cur.rules.push({ rule: typeof raw === 'string' ? raw : { ...raw }, origin: s.key, oldKey: typeof raw === 'object' ? raw.key : undefined });
            seenFp.add(fpr);
            if (at) seenAttr.add(at);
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

  // ---- 应用本地覆写层：覆写组直接接管同名组，优先级最高 ----
  for (const ov of OVERRIDES) {
    let rec = appMap.get(ov.appId);
    if (!rec) {
      rec = { meta: { id: ov.appId, name: ov.appName }, groups: new Map() };
      appMap.set(ov.appId, rec);
    }
    for (const g of ov.groups) {
      const gmeta = { name: g.name };
      for (const k of Object.keys(g)) if (k !== 'rules' && k !== 'name') gmeta[k] = g[k];
      const rules = (Array.isArray(g.rules) ? g.rules : [g.rules]).filter(Boolean)
        .map(r => ({ rule: typeof r === 'string' ? r : { ...r }, origin: 'override', oldKey: typeof r === 'object' ? r.key : undefined }));
      rec.groups.set(g.name, { meta: gmeta, rules, score: 1e6, origin: 'override' });
      stats.覆写 += 1;
    }
  }

  // ---- 跨组重复规则清理：同一应用内，有效 activityIds + matches 完全相同的规则只保留首条 ----
  for (const [, rec] of appMap) {
    const seen = new Set();
    for (const [name, ge] of [...rec.groups]) {
      const gActs = ge.meta.activityIds ? JSON.stringify([].concat(ge.meta.activityIds).sort()) : '[]';
      ge.rules = ge.rules.filter(it => {
        const acts = actsOf(it.rule).length ? JSON.stringify(actsOf(it.rule).slice().sort()) : gActs;
        const at = attrsOf(it.rule);
        const m = typeof it.rule === 'string' ? it.rule : (it.rule.matches || it.rule.anyMatches || '');
        const key = acts + '|' + (at || (Array.isArray(m) ? m.join('') : String(m)));
        if (seen.has(key)) { stats.跨组去重++; return false; }
        seen.add(key);
        return true;
      });
      if (!ge.rules.length) { rec.groups.delete(name); stats.跨组去重组++; }
    }
    // 整组指纹去重：名称不同但规则内容等价的组，只保留排在前面（高优先级）的那一组
    const seenGrp = new Map();
    for (const [name, ge] of rec.groups) {
      const fp = ge.rules.map(it => attrsOf(it.rule) || (typeof it.rule === 'string' ? it.rule : JSON.stringify(it.rule.matches || '')).slice(0, 200)).filter(Boolean).sort().join('||');
      if (!fp) continue;
      if (seenGrp.has(fp)) { rec.groups.delete(name); stats.整组去重++; }
      else seenGrp.set(fp, name);
    }
    // 同义组名去重：如"弹窗广告"与"全屏广告-弹窗广告"，保留规则更全的一组
    const normName = n => String(n).replace(/^[^-]{2,8}-/, '').replace(/\[[^\]]*\]/g, '').replace(/[（(][^)）]*[)）]/g, '').replace(/\s/g, '').trim();
    const seenByName = new Map();
    for (const [name, ge] of rec.groups) {
      const nn = normName(name);
      if (!nn) continue;
      const prev = seenByName.get(nn);
      if (!prev) { seenByName.set(nn, name); continue; }
      const pg = rec.groups.get(prev);
      if (ge.origin === 'override') { rec.groups.delete(prev); seenByName.set(nn, name); stats.整组去重++; continue; }
      if (pg && pg.origin === 'override') { rec.groups.delete(name); stats.整组去重++; continue; }
      const curCnt = ge.rules.length, prevCnt = pg.rules.length;
      if (curCnt > prevCnt) { rec.groups.delete(prev); seenByName.set(nn, name); }
      else rec.groups.delete(name);
      stats.整组去重++;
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
    if (!KEEP_APPS.includes(id)) continue;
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
    '//   6. 只收录常用应用（白名单 37 个），其余应用不展开规则，由全局组兜底，以降低体积和误触。',
    '//   7. 本地覆写层：喜马拉雅、扫描全能王在上游缺失或失效，合并后强制接管同名组。',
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
