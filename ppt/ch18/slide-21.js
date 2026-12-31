// slide-21.js — 思考题
const { C, SHAPE, FONT, sectionTitle, calloutBar, slideFooter } = require("./common");
module.exports = {
  slideConfig: { type: "questions", index: 21, title: "思考题" },
  createSlide(pres) {
    const s = pres.addSlide();
    sectionTitle(s, "思考题", C.bgLight, "CKA 域 1 · 25%");
    const qs = [
      "为什么维护节点要“先 cordon 再 drain”？单副本误配 minAvailable: 1 会引发什么后果？",
      "kubeadm v1.37 → v1.38 升级时，主控制面与其余节点的升级命令有何区别？",
      "为什么 kubeadm 不能跨次要版本升级？版本偏斜策略对 kubelet 有何限制？",
      "etcd 快照恢复后“丢失”的是什么？为什么说它补不齐 PV 业务数据备份？",
      "4 节点 etcd 集群比 3 节点更可靠吗？堆叠 etcd 与外部 etcd 各适用于什么规模？",
      "在 AWS 与多云通用场景下，Cluster Autoscaler 与 Karpenter 应如何选型？",
    ];
    qs.forEach((q, i) => {
      const y = 1.2 + i * 0.56;
      s.addShape(SHAPE.ELLIPSE, { x: 0.65, y: y + 0.05, w: 0.36, h: 0.36, fill: { color: C.primary } });
      s.addText(String(i + 1), {
        x: 0.65, y: y + 0.05, w: 0.36, h: 0.36,
        fontSize: 11.5, fontFace: FONT.SANS, color: C.textLight, bold: true,
        align: "center", valign: "middle", margin: 0
      });
      s.addText(q, {
        x: 1.2, y, w: 8.2, h: 0.48,
        fontSize: 12.2, fontFace: FONT.SANS, color: C.textDark, valign: "middle", margin: 0
      });
    });
    calloutBar(s, "CKA 考点标注：etcdctl/etcdutl 快照恢复五步、kubeadm upgrade apply vs node、drain 参数、Raft 奇数节点。", 4.74);
    slideFooter(s, "第 18 章 · 集群维护与运维");
  }
};
