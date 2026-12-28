// slide-02.js — 学习目标（v3.0）
const { C, FONT, sectionTitle, numBadge, slideFooter } = require("./common");
module.exports = {
  slideConfig: { type: "objectives", index: 2, title: "学习目标" },
  createSlide(pres) {
    const s = pres.addSlide();
    sectionTitle(s, "学习目标", C.bgLight, "K8s v1.38");
    const goals = [
      "说出运维的四大对象（节点 / 控制面 / 数据 / 版本）与受控流程思维",
      "执行节点维护窗口四步曲（cordon → drain → 维护 → uncordon），理解 PDB 保护",
      "掌握 kubeadm v1.37 → v1.38 升级路径、版本偏斜策略与 Addons 核对要点",
      "执行 etcd 快照备份、校验（etcdctl / etcdutl）与五步离线恢复演练",
      "对比堆叠 etcd 与外部 etcd 控制面 HA 拓扑，理解 Raft 奇数节点多数派",
      "区分 etcd 快照与 Velero 应用级灾备，掌握 Cluster Autoscaler vs Karpenter 选型",
      "落地 SRE 运维日历、命名空间配额巡检与僵尸对象清理治理",
    ];
    goals.forEach((g, i) => {
      const y = 1.2 + i * 0.56;
      numBadge(s, 0.7, y + 0.04, i + 1);
      s.addText(g, {
        x: 1.32, y, w: 8.05, h: 0.48,
        fontSize: 13, fontFace: FONT.SANS,
        color: C.textDark, valign: "middle", margin: 0
      });
    });
    slideFooter(s, "第 14 章 · 集群维护与运维");
  }
};
