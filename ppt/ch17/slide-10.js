// slide-10.js — MITRE 容器攻击链与四步应急响应
"use strict";
const { C, FONT, sectionTitle, archBox, arrowRight, pillTag, warnBar, slideFooter } = require("./common");
module.exports = {
  slideConfig: { type: "diagram", index: 10, title: "MITRE 容器攻击链与四步应急响应" },
  createSlide(pres) {
    const s = pres.addSlide();
    sectionTitle(s, "容器攻击链与四步应急响应", C.bgWhite, "方法论");

    // 上排：MITRE ATT&CK for Containers 三阶段
    pillTag(s, 0.55, 1.08, 2.85, "MITRE ATT&CK for Containers 攻击链", C.bgDanger, C.danger);
    archBox(s, 0.55, 1.48, 2.7, 1.12, "1. 执行（Execution）", "利用 RCE 或滥用 kubectl exec\nWeb 进程派生 /bin/sh", "amber");
    arrowRight(s, 3.33, 1.93, 0.34, "", C.danger);
    archBox(s, 3.75, 1.48, 2.7, 1.12, "2. 凭据访问（Credential）", "读 /etc/shadow、环境变量\nSA Token 与探测 169.254.169.254", "red");
    arrowRight(s, 6.53, 1.93, 0.34, "", C.danger);
    archBox(s, 6.95, 1.48, 2.5, 1.12, "3. C2 / 持久化", "建立非白名单公网外连\n写入定时任务或篡改二进制", "red");

    // 下排：四步应急响应
    pillTag(s, 0.55, 2.88, 2.85, "标准应急响应四步法（严格按序）", C.bgBlue, C.primary);
    archBox(s, 0.55, 3.28, 2.0, 1.24, "1. 隔离 Contain", "打隔离标签脱离 Service\n命中全阻断 NetPol\n必要时 cordon 节点", "amber");
    arrowRight(s, 2.61, 3.79, 0.24, "", C.primary);
    archBox(s, 2.91, 3.28, 2.0, 1.24, "2. 保留证据 Preserve", "保留容器与 /proc 现场\n记录 PID / fd / cmdline\n保存镜像摘要与日志", "blue");
    arrowRight(s, 4.97, 3.79, 0.24, "", C.primary);
    archBox(s, 5.27, 3.28, 2.0, 1.24, "3. 溯源 Investigate", "联动 Falco 与 Audit 日志\n定位初始入口、失窃凭据\n与横向波及范围", "slate");
    arrowRight(s, 7.33, 3.79, 0.24, "", C.accent);
    archBox(s, 7.63, 3.28, 1.82, 1.24, "4. 根除 Eradicate", "缩容 / 删除恶意负载\n轮换 Secret / Token\n重建不可变镜像", "green");

    warnBar(s, "新手大忌：看到异常 Pod 切忌第一时间 kubectl delete pod！先“关进网络玻璃房”留存易失证据，再溯源与根除。", 4.76);
    slideFooter(s, "第 17 章 · 运行时威胁检测、审计溯源与应急取证");
  },
};
