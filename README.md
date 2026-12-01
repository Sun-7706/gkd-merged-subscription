# gkd-merged-subscription

把四份仍在维护的 GKD 订阅合并成一份，**同类规则择优保留**，去掉重复，每日北京时间 0 点自动重建。

## 订阅源

- Lin-arm/GKD_subscription（每日更新，规则最规范）
- Dear-Ded/gkd-subscription 清净订阅（开屏覆盖最全，喜马拉雅精修）
- oklazeno/gkd-subscription（社区整合版）
- MengNianxiaoyao/gkd-subscription（补充闲鱼、喜马拉雅等）

## 订阅链接

国内可直接访问（jsDelivr）：

```
https://cdn.jsdelivr.net/gh/Sun-7706/gkd-merged-subscription@main/dist/gkd.json5
```

GitHub 原始地址：

```
https://raw.githubusercontent.com/Sun-7706/gkd-merged-subscription/main/dist/gkd.json5
```

## 合并策略

1. 同一个应用的同名规则组，只保留质量最高的一套：activityIds 限定越多、带官方快照实证越多、规则越全的优先。
2. 质量较低来源里，只补它独有的界面覆盖，同一界面不再重复。
3. 组内规则按 activityIds 分桶，每桶最多保留 2 条特异性最高的，避免重复点击。
4. 去掉 exampleUrls、snapshotUrls 等不影响运行的字段，减小体积。

## 安装

GKD → 订阅 → `+` → 粘贴上面的 jsDelivr 链接 → 允许未知来源。
