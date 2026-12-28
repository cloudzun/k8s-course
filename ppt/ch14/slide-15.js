// slide-15.js — 控制面 HA 拓扑对比（Stacked vs External etcd，archBox + 矢量箭头重绘）
const { C, SHAPE, FONT, sectionTitle, archBox, arrowDown, calloutBar, slideFooter } = require("./common");
module.exports = {
  slideConfig: { type: "diagram", index: 15, title: "控制面 HA 拓扑：Stacked vs External etcd" },
  createSlide(pres) {
    const s = pres.addSlide();
    sectionTitle(s, "控制面 HA 拓扑：堆叠 etcd vs 外部 etcd", C.bgLight, "生产架构");

    // 左容器：Stacked etcd
    s.addShape(SHAPE.ROUND_RECT, {
      x: 0.55, y: 1.08, w: 4.3, h: 3.5, rectRadius: 0.08,
      fill: { color: C.bgWhite }, line: { color: C.primary, width: 1.25 }
    });
    s.addText("方案 A：堆叠 etcd（默认推荐 · ≥ 3 台）", {
      x: 0.7, y: 1.16, w: 4.0, h: 0.28,
      fontSize: 11.5, fontFace: FONT.SANS, bold: true, color: C.primaryDark, align: "center", margin: 0
    });
    archBox(s, 0.95, 1.52, 3.5, 0.48, "负载均衡 VIP :6443", "", "amber");
    arrowDown(s, 1.32, 2.04, 0.24, "", C.primary);
    arrowDown(s, 2.59, 2.04, 0.24, "", C.primary);
    arrowDown(s, 3.86, 2.04, 0.24, "", C.primary);
    archBox(s, 0.75, 2.34, 1.2, 1.12, "master1", "API/CM/Sched\n+ etcd-1\n(Raft)", "blue");
    archBox(s, 2.1, 2.34, 1.2, 1.12, "master2", "API/CM/Sched\n+ etcd-2\n(Raft)", "blue");
    archBox(s, 3.45, 2.34, 1.2, 1.12, "master3", "API/CM/Sched\n+ etcd-3\n(Raft)", "blue");
    s.addText("◀─── Raft 多数派同步（同机部署）───▶", {
      x: 0.75, y: 3.52, w: 3.9, h: 0.24,
      fontSize: 9, fontFace: FONT.SANS, bold: true, color: C.primary, align: "center", margin: 0
    });
    s.addText("优点：kubeadm 原生集成、省一半机器\n取舍：挂 1 台同时损失 API 与 1 个 etcd 成员", {
      x: 0.75, y: 3.82, w: 3.9, h: 0.62,
      fontSize: 9.8, fontFace: FONT.SANS, color: C.textBody, align: "center", lineSpacingMultiple: 1.28, margin: 0
    });

    // 右容器：External etcd
    s.addShape(SHAPE.ROUND_RECT, {
      x: 5.15, y: 1.08, w: 4.3, h: 3.5, rectRadius: 0.08,
      fill: { color: C.bgWhite }, line: { color: C.accent, width: 1.25 }
    });
    s.addText("方案 B：外部 etcd（大规模隔离 · ≥ 6 台）", {
      x: 5.3, y: 1.16, w: 4.0, h: 0.28,
      fontSize: 11.5, fontFace: FONT.SANS, bold: true, color: C.accent, align: "center", margin: 0
    });
    archBox(s, 5.55, 1.52, 3.5, 0.48, "负载均衡 VIP :6443", "", "amber");
    arrowDown(s, 5.92, 2.04, 0.22, "", C.primary);
    arrowDown(s, 7.19, 2.04, 0.22, "", C.primary);
    arrowDown(s, 8.46, 2.04, 0.22, "", C.primary);
    archBox(s, 5.35, 2.3, 1.2, 0.62, "master1", "无状态控制面", "blue");
    archBox(s, 6.7, 2.3, 1.2, 0.62, "master2", "无状态控制面", "blue");
    archBox(s, 8.05, 2.3, 1.2, 0.62, "master3", "无状态控制面", "blue");
    arrowDown(s, 7.19, 2.95, 0.24, "TLS :2379", C.accent);
    archBox(s, 5.35, 3.24, 1.2, 0.56, "etcd-1", "独立 SSD", "green");
    archBox(s, 6.7, 3.24, 1.2, 0.56, "etcd-2", "独立 SSD", "green");
    archBox(s, 8.05, 3.24, 1.2, 0.56, "etcd-3", "独立 SSD", "green");
    s.addText("优点：计算与存储彻底隔离、故障耦合度低\n取舍：运维复杂度高，需单独维护 etcd 集群", {
      x: 5.35, y: 3.88, w: 3.9, h: 0.58,
      fontSize: 9.8, fontFace: FONT.SANS, color: C.textBody, align: "center", lineSpacingMultiple: 1.28, margin: 0
    });

    calloutBar(s, "所有 kubectl / Worker 只连统一 --control-plane-endpoint (VIP:6443)；CM/Scheduler 靠 Leader 选举主备切换。", 4.76);
    slideFooter(s, "第 14 章 · 集群维护与运维");
  }
};
