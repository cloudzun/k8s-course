// slide-14.js — 速写卡 10：Falco、取证五板斧与 Audit 溯源
"use strict";
const { C, FONT, sectionTitle, codeBlock, pillTag, slideFooter } = require("./common");
module.exports = {
  slideConfig: { type: "code", index: 14, title: "速写卡：Falco、取证与 Audit" },
  createSlide(pres) {
    const s = pres.addSlide();
    sectionTitle(s, "攻防速写卡：Falco、取证与 Audit 溯源", C.bgLight, "速写卡 10");

    pillTag(s, 0.55, 1.06, 2.75, "Falco 规则校验 + 节点取证五板斧", C.bgWarn, C.accentWarm);
    codeBlock(s, 0.55, 1.44, 4.35, 3.28, [
      "# ① /etc/falco/falco_rules.local.yaml 校验重启",
      "falco --validate /etc/falco/falco_rules.local.yaml",
      "systemctl restart falco",
      "journalctl -u falco -n 20 --no-pager",
      "",
      "# ② 容器 → 宿主机 PID → 进程快照",
      "crictl ps | grep <可疑容器>",
      "crictl inspect <cid> | jq '.info.pid'",
      "ls -la /proc/<PID>/exe",
      "tr '\\0' ' ' < /proc/<PID>/cmdline; echo",
      "tr '\\0' '\\n' < /proc/<PID>/environ",
      "",
      "# ③ 打开文件 / 网络连接 / 实时系统调用",
      "lsof -p <PID>",
      "strace -f -p <PID> -e trace=openat,connect -s 128",
      "# ④ 溯源属主后再止损（不直接盲删 Pod）",
    ].join("\n"), 8.0);

    pillTag(s, 5.1, 1.06, 2.75, "Audit Policy + jq 快速溯源", C.bgBlue, C.primary);
    codeBlock(s, 5.1, 1.44, 4.35, 3.28, [
      "# /etc/kubernetes/audit/audit-policy.yaml",
      "# 规则从上到下【首条匹配即止】！",
      "apiVersion: audit.k8s.io/v1",
      "kind: Policy",
      "omitStages: [\"RequestReceived\"]",
      "rules:",
      "  - level: None",
      "    verbs: [\"get\", \"watch\", \"list\"]",
      "    resources: [{group: \"\", resources: [\"events\"]}]",
      "  - level: Metadata    # secrets 禁 RequestResponse！",
      "    resources: [{group: \"\", resources: [\"secrets\"]}]",
      "  - level: RequestResponse",
      "    namespaces: [\"prod\"]",
      "    verbs: [\"create\", \"update\", \"patch\", \"delete\"]",
      "    resources: [{group: \"\", resources: [\"pods\"]}]",
      "# jq 查谁删了 prod Secret：",
      "jq -c 'select(.verb==\"delete\" and",
      "  .objectRef.resource==\"secrets\")' audit.log",
    ].join("\n"), 7.9);

    s.addText("apiserver 必配三参数：--audit-policy-file、--audit-log-path 以及 maxage / maxbackup / maxsize 轮转防爆盘。", {
      x: 0.55, y: 4.88, w: 8.9, h: 0.34, fontSize: 9.8, fontFace: FONT.SANS, color: C.textMid, valign: "middle", margin: 0,
    });
    slideFooter(s, "第 26 章 · CKS 安全专家考试指南与攻防速查");
  },
};
