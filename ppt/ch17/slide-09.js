// slide-09.js — 规则覆盖调优：override 机制与降噪
"use strict";
const { C, FONT, sectionTitle, card, codeBlock, warnBar, slideFooter } = require("./common");
module.exports = {
  slideConfig: { type: "code", index: 9, title: "规则覆盖调优与降噪" },
  createSlide(pres) {
    const s = pres.addSlide();
    sectionTitle(s, "规则覆盖调优：override 机制与降噪", C.bgLight, "生产避坑");

    codeBlock(s, 0.55, 1.12, 5.2, 3.45, [
      "# /etc/falco/falco_rules.local.yaml",
      "# 示例 1：仅替换 output 与 priority",
      "- rule: Terminal shell in container",
      "  override:",
      "    output: replace",
      "    priority: replace",
      "  output: \"%evt.time,%user.uid,%proc.name,",
      "           %k8s.ns.name,%k8s.pod.name,%container.id\"",
      "  priority: WARNING",
      "",
      "# 示例 2：在现有条件上追加精准白名单",
      "- rule: Read sensitive file untrusted",
      "  override:",
      "    condition: append",
      "  condition: >",
      "    and not (k8s.ns.name = \"monitoring\"",
      "             and proc.name = \"node_exporter\")",
      "",
      "# 修改后先校验语法，再重启服务！",
      "falco -V /etc/falco/falco_rules.yaml \\",
      "      -V /etc/falco/falco_rules.local.yaml",
    ].join("\n"), 8.5);

    const tips = [
      {
        title: "先校验再重启",
        color: C.primary,
        text: "一个 YAML 缩进错误就能让 Falco 静默启动失败、留下监控真空！务必先跑 falco -V 或 falco --validate。",
      },
      {
        title: "拒绝粗暴 disabled",
        color: C.danger,
        text: "切忌把整条规则设成 enabled: false。应按“命名空间 + 进程/镜像”做窄范围 override: append 白名单收敛。",
      },
      {
        title: "警惕告警风暴假阴性",
        color: C.accentWarm,
        text: "若每天 5,000 条未调优 NOTICE 淹没群聊，值班人员会直接静音，真正的 CRITICAL 告警反而被彻底无视。",
      },
    ];
    tips.forEach((t, i) => {
      const y = 1.12 + i * 1.18;
      card(s, 5.95, y, 3.5, 1.06, t.color);
      s.addText(t.title, {
        x: 6.18, y: y + 0.14, w: 3.05, h: 0.28,
        fontSize: 12, fontFace: FONT.SANS, bold: true, color: C.textDark, margin: 0,
      });
      s.addText(t.text, {
        x: 6.18, y: y + 0.44, w: 3.08, h: 0.54,
        fontSize: 9.7, fontFace: FONT.SANS, color: C.textBody,
        valign: "middle", margin: 0, lineSpacingMultiple: 1.22,
      });
    });

    warnBar(s, "新版本使用 override: 替代早期已弃用的 append: true；默认文件 falco_rules.yaml 在升级或 falcoctl 更新时会被整体覆盖。", 4.76);
    slideFooter(s, "第 17 章 · 运行时威胁检测、审计溯源与应急取证");
  },
};
