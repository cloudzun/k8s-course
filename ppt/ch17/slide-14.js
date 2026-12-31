// slide-14.js — API Server 审计日志与 jq 四大溯源模式
"use strict";
const { C, FONT, sectionTitle, archBox, arrowRight, codeBlock, warnBar, slideFooter } = require("./common");
module.exports = {
  slideConfig: { type: "code", index: 14, title: "API Server 审计日志与 jq 溯源" },
  createSlide(pres) {
    const s = pres.addSlide();
    sectionTitle(s, "API Server 审计日志与 jq 溯源模式", C.bgWhite, "跨层关联");

    // 顶部关联示意图
    archBox(s, 0.55, 1.06, 2.7, 0.72, "节点侧：Falco", "回答“容器里干了什么”\nexecve / openat / connect", "amber");
    arrowRight(s, 3.31, 1.31, 0.3, "", C.accentWarm);
    archBox(s, 3.67, 1.06, 2.66, 0.72, "5W1H 统一时间线", "UTC 时间 + Pod/SA 交叉印证\n合法 exec 还是外部 RCE？", "green");
    arrowRight(s, 6.39, 1.31, 0.3, "", C.primary);
    archBox(s, 6.75, 1.06, 2.7, 0.72, "控制面：Audit Log", "回答“谁通过 API 进来的”\nuser / sourceIPs / code", "blue");

    // 四条经典 jq 检索模式（2x2 代码块）
    const queries = [
      {
        x: 0.55, y: 1.94,
        code: "# ① 查谁进入了容器（pods/exec）\njq -c 'select(.objectRef.subresource==\"exec\") |\n {t:.requestReceivedTimestamp, u:.user.username,\n  ip:.sourceIPs, pod:.objectRef.name,\n  code:.responseStatus.code}' audit.log",
      },
      {
        x: 5.08, y: 1.94,
        code: "# ② 查谁读取/列举了 Secret\njq -c 'select(.objectRef.resource==\"secrets\" and\n (.verb==\"get\" or .verb==\"list\")) |\n {t:.requestReceivedTimestamp, u:.user.username,\n  name:.objectRef.name, code:.responseStatus.code}'",
      },
      {
        x: 0.55, y: 3.34,
        code: "# ③ 查高频越权探测（大量 403 Forbidden）\njq -r 'select(.responseStatus.code == 403) |\n \"\\(.requestReceivedTimestamp)\\t\\(.user.username)\n  \\t\\(.verb)\\t\\(.objectRef.resource)\"' audit.log\n | head -n 30",
      },
      {
        x: 5.08, y: 3.34,
        code: "# ④ 锁定可疑身份串联全部操作时间线\njq -c 'select(.user.username==\n \"system:serviceaccount:dev:ci-bot\") |\n {t:.requestReceivedTimestamp, v:.verb,\n  r:.objectRef.resource, code:.responseStatus.code}'",
      },
    ];
    queries.forEach((q) => {
      codeBlock(s, q.x, q.y, 4.37, 1.28, q.code, 8.0);
    });

    warnBar(s, "三大陷阱：① pods/exec 成功返回码是 101（非 200）；② 跨天需检索轮转 .gz 归档；③ 未配 omitStages 记得过滤 stage==\"ResponseComplete\"。", 4.76);
    slideFooter(s, "第 17 章 · 运行时威胁检测、审计溯源与应急取证");
  },
};
