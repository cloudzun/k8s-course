// slide-26.js — 思考题
const { C, SHAPE, FONT, sectionTitle, slideFooter } = require("./common");
module.exports = {
  slideConfig: { type: "questions", index: 26, title: "思考题" },
  createSlide(pres) {
    const s = pres.addSlide();
    s.background = { color: C.bgLight };
    sectionTitle(s, "思考题", C.bgLight, "CKA 考点");
    const qs = [
      "调度器过滤阶段和打分阶段各回答什么问题？举一个“过滤通过但打分靠后”的例子。",
      "nodeSelector 与 nodeAffinity 的本质区别是什么？什么场景必须用亲和？",
      "5 个副本配 podAntiAffinity(required, hostname) 在 3 节点集群会发生什么？改用什么方案？",
      "taint 的 NoExecute 与 NoSchedule 有何区别？tolerationSeconds: 60 代表什么？",
      "为什么 DaemonSet Pod 能跑到带 control-plane 污点的控制面节点上？",
      "PDB 能防止节点宕机导致的业务中断吗？为什么？（提示：自愿 vs 非自愿中断）",
      "相比传统 Device Plugin，DRA（v1.38 GA 增强）解决了 AI/GPU 调度的哪三大痛点？",
    ];
    qs.forEach((q, i) => {
      const y = 1.12 + i * 0.5;
      s.addShape(SHAPE.ELLIPSE, { x: 0.7, y: y + 0.04, w: 0.36, h: 0.36, fill: { color: i === 6 ? C.accent : C.primary } });
      s.addText(String(i + 1), {
        x: 0.7, y: y + 0.04, w: 0.36, h: 0.36,
        fontSize: 11.5, fontFace: FONT.SANS, color: C.textLight, bold: true,
        align: "center", valign: "middle", margin: 0
      });
      s.addText(q, {
        x: 1.22, y, w: 8.2, h: 0.44,
        fontSize: 11.2, fontFace: FONT.SANS,
        color: C.textDark, valign: "middle", margin: 0
      });
    });
    // CKA 考点条（安全底边 ≤ 5.34）
    s.addShape(SHAPE.ROUND_RECT, { x: 0.6, y: 4.72, w: 8.8, h: 0.58, rectRadius: 0.06, fill: { color: C.bgBlue }, line: { color: "BFDBFE", width: 0.75 } });
    s.addShape(SHAPE.RECT, { x: 0.6, y: 4.76, w: 0.06, h: 0.5, fill: { color: C.primary } });
    s.addText("CKA 考点（域 2：工作负载与调度 15%）：kubectl label node / taint / cordon / drain / uncordon / get pdb；两阶段调度、nodeAffinity、podAntiAffinity / topologySpreadConstraints、污点三种 effect、PDB 计算；排障：FailedScheduling → describe Events。", {
      x: 0.85, y: 4.75, w: 8.35, h: 0.52,
      fontSize: 9.2, fontFace: FONT.SANS, color: C.textDark, valign: "middle", margin: 0, lineSpacingMultiple: 1.18
    });
    slideFooter(s, "第 6 章 调度与 Pod 放置 · Kubernetes v1.38");
  }
};
