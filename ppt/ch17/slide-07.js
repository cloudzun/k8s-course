// slide-07.js — Falco 规则三要素：list / macro / rule
"use strict";
const { C, FONT, sectionTitle, card, codeBlock, pillTag, slideFooter } = require("./common");
module.exports = {
  slideConfig: { type: "code", index: 7, title: "Falco 规则三要素" },
  createSlide(pres) {
    const s = pres.addSlide();
    sectionTitle(s, "Falco 规则三要素：list / macro / rule", C.bgLight, "YAML 语法");

    codeBlock(s, 0.55, 1.12, 5.15, 3.68, [
      "# /etc/falco/falco_rules.local.yaml",
      "- list: sensitive_auth_files",
      "  items: [/etc/shadow, /etc/gshadow, /etc/sudoers]",
      "",
      "- macro: open_read",
      "  condition: (evt.type in (open, openat, openat2)",
      "              and evt.is_open_read=true)",
      "",
      "- macro: in_container",
      "  condition: (container.id != host)",
      "",
      "- rule: Read Sensitive Auth File in Container",
      "  desc: 检测容器内进程读取认证敏感文件",
      "  condition: >",
      "    in_container and open_read and",
      "    fd.name in (sensitive_auth_files) and",
      "    not proc.name in (passwd, sshd)",
      "  output: >",
      "    %evt.time,%user.uid,%proc.name,",
      "    %k8s.ns.name,%k8s.pod.name,%fd.name",
      "  priority: WARNING",
      "  tags: [container, filesystem, credential_access]",
    ].join("\n"), 8.5);

    const blocks = [
      {
        tag: "list · 列表",
        color: C.cyan, bg: "ECFEFF",
        desc: "定义可复用的静态值集合（敏感路径、常见 Shell、合法维护镜像），避免多条规则重复维护。",
      },
      {
        tag: "macro · 宏",
        color: C.primary, bg: C.bgBlue,
        desc: "封装常用布尔条件片段（如“位于容器内”“打开文件读取”），提升规则可读性与复用率。",
      },
      {
        tag: "rule · 规则（5 大必填）",
        color: C.accent, bg: C.bgAccent,
        desc: "rule（唯一名）、desc（说明）、condition（条件）、output（模板）、priority（级别）；可选 enabled / tags。",
      },
    ];
    blocks.forEach((b, i) => {
      const y = 1.12 + i * 1.24;
      card(s, 5.9, y, 3.55, 1.12, b.color);
      pillTag(s, 6.12, y + 0.14, 1.85, b.tag, b.bg, b.color);
      s.addText(b.desc, {
        x: 6.12, y: y + 0.5, w: 3.16, h: 0.52,
        fontSize: 9.8, fontFace: FONT.SANS, color: C.textBody,
        valign: "middle", margin: 0, lineSpacingMultiple: 1.22,
      });
    });

    s.addText("放置铁律：自定义规则一律写入 /etc/falco/falco_rules.local.yaml（Helm 用 customRules），严禁直接修改 falco_rules.yaml。", {
      x: 0.6, y: 4.9, w: 8.8, h: 0.34,
      fontSize: 10.2, fontFace: FONT.SANS, color: C.danger, bold: true, valign: "middle", margin: 0,
    });
    slideFooter(s, "第 17 章 · 运行时威胁检测、审计溯源与应急取证");
  },
};
