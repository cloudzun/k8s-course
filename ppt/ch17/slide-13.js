// slide-13.js — 审计存量高危容器与不可变基线
"use strict";
const { C, FONT, sectionTitle, card, codeBlock, pillTag, slideFooter } = require("./common");
module.exports = {
  slideConfig: { type: "code", index: 13, title: "审计存量高危容器与防篡改" },
  createSlide(pres) {
    const s = pres.addSlide();
    sectionTitle(s, "审计存量高危容器与防篡改基线", C.bgLight, "基线扫描");

    codeBlock(s, 0.55, 1.12, 5.15, 3.68, [
      "# 一键筛出特权、未开只读根或以 root 运行的 Pod",
      "kubectl get pods -A -o json | jq -r '",
      "  .items[] | .metadata.namespace as $ns",
      "  | .metadata.name as $pod",
      "  | .spec.containers[] |",
      "  select(",
      "    (.securityContext.privileged == true) or",
      "    (.securityContext.readOnlyRootFilesystem != true)",
      "    or (.securityContext.runAsNonRoot != true)",
      "  ) |",
      "  [$ns, $pod, .name,",
      "   \"priv=\\(.securityContext.privileged // false)\",",
      "   \"ro=\\(.securityContext.readOnlyRootFilesystem // false)\",",
      "   \"nonRoot=\\(.securityContext.runAsNonRoot // false)\"",
      "  ] | @tsv'",
    ].join("\n"), 8.6);

    const cards = [
      {
        tag: "消灭“自带工具箱”",
        color: C.primary, bg: C.bgBlue,
        text: "移除 curl/wget/nc 与 apt/apk/dnf；Go/Rust 静态二进制优选 Distroless 或 scratch，严禁把 emptyDir 挂到 /usr/local/bin。",
      },
      {
        tag: "权限分离与摘要锁定",
        color: C.accent, bg: C.bgAccent,
        text: "二进制属主设为 root（0:0）权限 0555/0444，进程用 UID 10001 运行；镜像引用锁定 @sha256:... 摘要防止 tag 覆写漂移。",
      },
      {
        tag: "准入入口防回流",
        color: C.accentWarm, bg: C.bgWarn,
        text: "先豁免 CNI/CSI/Falco 等系统 DaemonSet，再为全部业务命名空间启用 PSA restricted（v1.38），从源头杜绝可变容器回流。",
      },
    ];
    cards.forEach((c, i) => {
      const y = 1.12 + i * 1.24;
      card(s, 5.9, y, 3.55, 1.12, c.color);
      pillTag(s, 6.12, y + 0.14, 1.85, c.tag, c.bg, c.color);
      s.addText(c.text, {
        x: 6.12, y: y + 0.5, w: 3.16, h: 0.54,
        fontSize: 9.5, fontFace: FONT.SANS, color: C.textBody,
        valign: "middle", margin: 0, lineSpacingMultiple: 1.22,
      });
    });

    s.addText("提示：Nginx / Java / Python 启动需写 /tmp、/var/cache 时，不要关掉 readOnlyRootFilesystem，按最小清单挂独立 emptyDir。", {
      x: 0.55, y: 4.92, w: 8.9, h: 0.34,
      fontSize: 9.6, fontFace: FONT.SANS, color: C.textMid, valign: "middle", margin: 0,
    });
    slideFooter(s, "第 17 章 · 运行时威胁检测、审计溯源与应急取证");
  },
};
