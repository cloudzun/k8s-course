// slide-15.js — 2 小时节奏、apiserver 保命铁律与 crictl 急救法
"use strict";
const { C, FONT, sectionTitle, archBox, arrowRight, codeBlock, card, pillTag, warnBar, slideFooter } = require("./common");
module.exports = {
  slideConfig: { type: "diagram", index: 15, title: "两小时节奏与控制面急救法" },
  createSlide(pres) {
    const s = pres.addSlide();
    sectionTitle(s, "考场两小时节奏与控制面急救法", C.bgWhite, "保命铁律");

    // 顶部：四阶段推进流程
    const stages = [
      { t: "① 0–2 min 初始化", d: "配 vim / alias / $do\n通览全部 15–16 题", th: "slate" },
      { t: "② 2–65 min 高把握先行", d: "NetPol / RBAC / SA / PSA\nTrivy / 校验 / 不可变性", th: "green" },
      { t: "③ 65–105 min 控制面攻坚", d: "ImagePolicyWebhook / Audit\nEncryption / CIS / Falco", th: "amber" },
      { t: "④ 105–120 min 终盘核验", d: "确认所有集群 Ready\n复查输出文件与负向验证", th: "blue" },
    ];
    stages.forEach((st, i) => {
      const x = 0.55 + i * 2.28;
      archBox(s, x, 1.06, 2.04, 0.88, st.t, st.d, st.th);
      if (i < 3) arrowRight(s, x + 2.07, 1.39, 0.18, "", C.secondary);
    });

    // 左下：crictl logs 急救三步法
    pillTag(s, 0.55, 2.1, 2.95, "apiserver 改坏 90 秒急救三步法", C.bgDanger, C.danger);
    codeBlock(s, 0.55, 2.48, 4.7, 2.1, [
      "# ① 修改前永远先备份到 /tmp/",
      "cp /etc/kubernetes/manifests/kube-apiserver.yaml \\",
      "   /tmp/apiserver.yaml.bak",
      "# ② 等待 20–40s 观察重建",
      "watch -n 2 \"crictl ps | grep kube-apiserver\"",
      "# ③ 6443 refused 时直读退出容器报错",
      "crictl ps -a | grep kube-apiserver",
      "crictl logs --tail=40 <EXITED_CONTAINER_ID>",
      "# 2 分钟内定位不了立刻回滚：",
      "cp /tmp/apiserver.yaml.bak \\",
      "   /etc/kubernetes/manifests/kube-apiserver.yaml",
    ].join("\n"), 8.1);

    // 右下：防锁死五条清单
    card(s, 5.45, 2.1, 4.0, 2.48, C.primary);
    pillTag(s, 5.68, 2.24, 2.15, "防锁死与零失误五清单", C.bgBlue, C.primary);
    const rules = [
      "1. 绝不删 RBAC 或 Node 鉴权模式（只删 AlwaysAllow）",
      "2. 谨慎给 kube-system 打 restricted PSA（防断 CNI）",
      "3. 操作前敲 hostname && kubectl config current-context",
      "4. 改完必做正向 + 负向双验证（拒绝测试 / etcdctl）",
      "5. 写入指定文件后用 cat 复核无多余提示词或换行",
    ];
    s.addText(rules.join("\n"), {
      x: 5.68, y: 2.66, w: 3.58, h: 1.78,
      fontSize: 9.7, fontFace: FONT.SANS, color: C.textBody,
      valign: "top", margin: 0, lineSpacingMultiple: 1.4,
    });

    warnBar(s, "惨痛微案例：备份文件绝对不出 /tmp/！kubelet 会全目录扫描 manifests/，留下 .bak 会拉起双胞胎死循环。", 4.76);
    slideFooter(s, "第 26 章 · CKS 安全专家考试指南与攻防速查");
  },
};
