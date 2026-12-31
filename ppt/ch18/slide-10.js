// slide-10.js — 升级核心命令与三层业务保障
const { C, FONT, sectionTitle, codeBlock, card, calloutBar, slideFooter } = require("./common");
module.exports = {
  slideConfig: { type: "code", index: 10, title: "升级核心命令与三层业务保障" },
  createSlide(pres) {
    const s = pres.addSlide();
    sectionTitle(s, "升级核心命令与三层业务保障", C.bgWhite, "实验 12 Lab 2");

    codeBlock(s, 0.55, 1.12, 8.9, 2.02,
      "# 【主控制面 master1】\n" +
      "kubeadm upgrade plan && kubeadm upgrade apply v1.38.x   # 自动备份清单 + 续期证书\n" +
      "kubectl drain master1 --ignore-daemonsets\n" +
      "# 包管理器升 kubelet/kubectl 后：\n" +
      "sudo systemctl daemon-reload && sudo systemctl restart kubelet && kubectl uncordon master1\n\n" +
      "# 【其余控制面 / 每台 Worker node2】\n" +
      "kubectl drain node2 --ignore-daemonsets --delete-emptydir-data\n" +
      "sudo kubeadm upgrade node     # 注意：不是 upgrade apply！\n" +
      "sudo systemctl daemon-reload && sudo systemctl restart kubelet && kubectl uncordon node2",
      9.4
    );

    // 三层业务保障卡片
    const items = [
      { t: "① PDB 保护", d: "控制自愿驱逐速率，确保核心服务同时不可用副本不超上限", c: C.primary },
      { t: "② 优雅终止", d: "preStop 摘流量 + SIGTERM 排空存量请求，迁移零 502", c: C.cyan },
      { t: "③ 多副本调度", d: "Worker 逐台排空，副本自动落到其他健康节点，容量可控", c: C.accent },
    ];
    items.forEach((it, i) => {
      const x = 0.55 + i * 3.05;
      card(s, x, 3.35, 2.8, 1.15, it.c);
      s.addText(it.t, {
        x: x + 0.2, y: 3.48, w: 2.4, h: 0.3,
        fontSize: 12.5, fontFace: FONT.SANS, bold: true, color: it.c, margin: 0
      });
      s.addText(it.d, {
        x: x + 0.2, y: 3.84, w: 2.4, h: 0.58,
        fontSize: 10.5, fontFace: FONT.SANS, color: C.textBody, lineSpacingMultiple: 1.25, margin: 0
      });
    });

    calloutBar(s, "CKA 高频失分点：在 Worker 误敲 upgrade apply、忘记 daemon-reload + restart kubelet、升完忘记 uncordon。", 4.76);
    slideFooter(s, "第 14 章 · 集群维护与运维");
  }
};
