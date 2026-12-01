// 本地覆写层：上游缺失或失效的重点应用（喜马拉雅 / 扫描全能王）
// 单独成文件，改这里不会动到合并主逻辑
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
          '[text^="跳过"][text.length<=6][width<400 && height<200][visibleToUser=true]',
          // 跳过两个字是文字节点、真正可点的是外层容器时，点父节点
          '@[text^="跳过"][text.length<=6][visibleToUser=true]',
          '[text*="跳 过"][text.length<=8][visibleToUser=true]',
        ],
      },
      {
        // 社区三源（meng / oklazeno / jiuqianyuan）对喜马拉雅开屏都在用这条最克制的写法，
        // 这里作为最后一道兜底：不限 activity、不限尺寸，只认"含跳过且很短"的可视文本
        name: '开屏广告-文本兜底',
        matchTime: 25000,
        actionMaximum: 3,
        resetMatch: 'app',
        actionCd: 200,
        rules: [
          '[text*="跳过"][text.length<=10][visibleToUser=true]',
          // 广告 SDK 有时把跳过写成 contentDescription，而无障碍 text 为空
          '[desc*="跳过"][desc.length<=10][visibleToUser=true]',
          // 文字节点自身不可点、可点的是外层容器
          '@[text*="跳过"][text.length<=10][visibleToUser=true]',
          '@[desc*="跳过"][desc.length<=10][visibleToUser=true]',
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
        // 外部第三方开屏（工行"冬日回归礼"那种）：跳过按钮是右上角"跳过3"式的倒计时文本，
        // 点击区常在文字节点的父容器上，且渲染在 MainActivity 内的浮层，故不做 activityIds 限定
        name: '开屏广告-倒计时跳过',
        matchTime: 25000,
        actionMaximum: 3,
        resetMatch: 'app',
        actionCd: 200,
        rules: [
          '[text^="跳过"][text.length<=4][width<400 && height<200][visibleToUser=true]',
          '@[text^="跳过"][text.length<=4][visibleToUser=true]',
          '[text*="跳 过"][text.length<=8][visibleToUser=true]',
          '[text="跳过"][visibleToUser=true]',
          // 广告 SDK 用 contentDescription 承载跳过文案时
          '[desc*="跳过"][desc.length<=10][visibleToUser=true]',
          '@[desc*="跳过"][desc.length<=10][visibleToUser=true]',
          // 与喜马拉雅同款兜底：不限尺寸，只认含"跳过"的短可视文本
          '[text*="跳过"][text.length<=10][visibleToUser=true]',
        ],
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

module.exports = OVERRIDES;
