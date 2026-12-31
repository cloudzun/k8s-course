// slide-12.js — 容器运行时不可变性：四层防线
"use strict";
const { C, FONT, sectionTitle, archBox, arrowDown, codeBlock, calloutBar, slideFooter } = require("./common");
module.exports = {
  slideConfig: { type: "diagram", index: 12, title: "容器运行时不可变性四层防线" },
  createSlide(pres) {
    const s = pres.addSlide();
    sectionTitle(s, "容器运行时不可变性：四层防线", C.bgWhite, "Immutability");

    // 左侧：四层防线叠加图
    const layers = [
      { t: "1. 镜像裁剪层（无工具箱）", d: "移除 Shell / apt / apk / curl / nc · Distroless + @sha256", th: "blue" },
      { t: "2. 文件系统只读层（不可篡改）", d: "readOnlyRootFilesystem: true + 最小带 sizeLimit 的 emptyDir", th: "amber" },
      { t: "3. 最小权限运行层（防提权）", d: "runAsNonRoot · privileged: false · drop ALL Caps", th: "red" },
      { t: "4. 运维与变更闭环层（零热修补）", d: "禁止 exec 改线上代码 · 排障改用 kubectl debug 临时容器", th: "green" },
    ];
    layers.forEach((l, i) => {
      const y = 1.12 + i * 0.91;
      archBox(s, 0.55, y, 4.45, 0.68, l.t, l.d, l.th);
      if (i < 3) arrowDown(s, 2.66, y + 0.7, 0.19, "", C.secondary);
    });

    // 右侧：securityContext + emptyDir 最小配置
    codeBlock(s, 5.2, 1.12, 4.25, 3.44, [
      "securityContext:",
      "  allowPrivilegeEscalation: false",
      "  readOnlyRootFilesystem: true",
      "  runAsNonRoot: true",
      "  runAsUser: 10001",
      "  capabilities:",
      "    drop: [\"ALL\"]",
      "  seccompProfile:",
      "    type: RuntimeDefault",
      "volumeMounts:",
      "  - name: tmp-dir",
      "    mountPath: /tmp     # 仅开放必需目录",
      "volumes:",
      "  - name: tmp-dir",
      "    emptyDir:",
      "      sizeLimit: 64Mi   # 防写满临时盘",
    ].join("\n"), 8.8);

    calloutBar(s, "排障无 Shell 容器：平时保持极简镜像干净无工具，故障时临时挂载 kubectl debug 共享命名空间，查完即毁。", 4.76);
    slideFooter(s, "第 17 章 · 运行时威胁检测、审计溯源与应急取证");
  },
};
