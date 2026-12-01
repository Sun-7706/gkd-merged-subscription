// 本地覆写层：上游缺失或失效的重点应用（喜马拉雅 / 扫描全能王）
// 单独成文件，改这里不会动到合并主逻辑
//
// 2026-12-01 关键修正：
// 1. 组名不再含「开屏广告」——上游全局组带 disableIfAppGroupMatch: "开屏广告"，
//    应用内一旦有这个名字的组，全局兜底就彻底失效，而全局组里专门有一条规则对付
//    "点击按钮或向上滑动 / 转动手机 跳转第三方应用" 这类互动广告，正是我们失效的那种。
// 2. 去掉全部 visibleToUser 限制 —— 广告 SDK 浮层常被 GKD 误判为不可见。
// 3. actionMaximum 提到 20、actionCd 降到 100 —— 前几次点到不可点节点也会计数，
//    等 2~3 秒后真按钮出来时次数已耗尽，是"广告出来了却不动"的主因之一。
// 4. 补 vid/id 词典（tv_skip / skip_view / tt_splash_skip_btn 等各 SDK 命名）。
// 5. 补 "文字节点 < 可点击父容器" 写法，覆盖"文案不可点、容器可点"。
// 6. 补右上角几何兜底，覆盖按钮完全自绘、无障碍树无文本的情况。
const OVERRIDES = [
  {
    appId: 'com.ximalaya.ting.android',
    appName: '喜马拉雅',
    groups: [
      {
        // 主兜底：冷启动 2~3 秒后才渲染的开屏（自绘/第三方 SDK 都有），
        // 不限定 activityIds，只靠"启动后 30 秒窗口"限定范围
        name: '启动页-跳过加强',
        matchTime: 30000,
        actionMaximum: 20,
        actionCd: 100,
        resetMatch: 'app',
        rules: [
          '[vid="xm_ad_host_count_down_click_lay"]',
          '[vid="host_splash_skip_layout"] > [clickable=true]',
          '[vid="host_splash_skip_layout"]',
          '[vid="tt_splash_skip_btn"]',
          '[vid="tv_skip"]',
          '[vid="skip_view"]',
          '[vid="skipView"]',
          '[vid="btn_skip"]',
          '[vid="splash_skip"]',
          '[vid="ad_skip"]',
          '[text^="跳过"]',
          '[text*="跳过"][text.length<=12]',
          '[text$="秒"][text.length<=4]',
          '[desc^="跳过"]',
          '[desc*="跳过"][desc.length<=12]',
          '[text^="跳过"] < [clickable=true]',
          '[desc^="跳过"] < [clickable=true]',
          '[text*="跳过"][text.length<=12] < [clickable=true]',
          '[clickable=true][top<320][left>480][width<420 && height<260]',
        ],
      },
      {
        name: '启动页-跳过兜底',
        matchTime: 25000,
        actionMaximum: 12,
        actionCd: 150,
        resetMatch: 'app',
        rules: [
          '[text="跳过广告"]',
          '[text^="跳过"][text.length<=6]',
          '[text="关闭广告"]',
          '[desc*="跳过"][desc.length<=10]',
          '[text^="跳过"][text.length<=6] < [clickable=true]',
        ],
      },
      {
        name: '全屏广告-开屏弹窗页',
        activityIds: ['.host.activity.SplashAdActivity'],
        matchTime: 15000,
        actionMaximum: 3,
        rules: [
          { matches: '[vid="main_iv_dislike"]' },
          { matches: '[vid="main_iv_close"]' },
        ],
      },
      {
        name: '全屏广告-免流提示',
        activityIds: ['.host.activity.MainActivity'],
        matchTime: 12000,
        actionMaximum: 2,
        rules: ['[vid="host_iv_close"]'],
      },
      {
        name: '全屏广告-弹窗广告',
        activityIds: ['.host.activity.MainActivity'],
        matchTime: 10000,
        actionMaximum: 2,
        rules: [
          { matches: '[!(text="定时")] + [vid="main_iv_close"]' },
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
        // 开屏是 MainActivity 内延迟渲染的浮层（工行"冬日回归礼"这类外部投放），
        // 跳过按钮文案是"跳过3"式倒计时，且常自绘，故不限定 activityIds
        name: '启动页-跳过加强',
        matchTime: 30000,
        actionMaximum: 20,
        actionCd: 100,
        resetMatch: 'app',
        rules: [
          '[id="com.intsig.camscanner:id/tv_skip_ad"]',
          '[vid="tv_skip_ad"]',
          '[vid="tv_skip"]',
          '[vid="skip_view"]',
          '[vid="skipView"]',
          '[vid="btn_skip"]',
          '[vid="tt_splash_skip_btn"]',
          '[vid="splash_skip"]',
          '[vid="ad_skip"]',
          '[vid="iv_close"]',
          '[text^="跳过"]',
          '[text*="跳过"][text.length<=12]',
          '[text$="秒"][text.length<=4]',
          '[desc^="跳过"]',
          '[desc*="跳过"][desc.length<=12]',
          '[text^="跳过"] < [clickable=true]',
          '[desc^="跳过"] < [clickable=true]',
          '[text*="跳过"][text.length<=12] < [clickable=true]',
          '[clickable=true][top<320][left>480][width<420 && height<260]',
        ],
      },
      {
        name: '全屏广告-开屏vip提示',
        activityIds: ['com.intsig.camscanner.guide.guidevideo.GuideVideoActivity'],
        matchTime: 15000,
        actionMaximum: 2,
        rules: [
          { matches: '[id="com.intsig.camscanner:id/tv_drop_cnl_close_new"]' },
          { matches: '[vid="tv_drop_cnl_close_new"]' },
        ],
      },
    ],
  },
];

module.exports = OVERRIDES;
