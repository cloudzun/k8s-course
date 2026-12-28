// slide-10.js — 控制面高可用拓扑：Stacked etcd vs External etcd（archBox + 矢量箭头重绘）
const { C, SHAPE, FONT, sectionTitle, archBox, arrowDown, pillTag, calloutBar } = require("./common");
module.exports = {
  slideConfig: { type: "diagram", index: 10, title: "控制面 HA 拓扑：Stacked vs External etcd" },
  createSlide(pres) {
    const s = pres.addSlide();
    s.background = { color: C.bgWhite };
    sectionTitle(s, "控制面 HA 拓扑：Stacked vs External etcd", C.bgWhite, "高可用架构");

    // 左侧：方案 A Stacked etcd
    s.addShape(SHAPE.ROUND_RECT, {
      x: 0.55, y: 1.08, w: 4.3, h: 3.52,
      rectRadius: 0.08, fill: { color: C.bgLight }, line: { color: C.primary, width: 1.2 },
    });
    pillTag(s, 0.72, 1.2, 3.1, "方案 A：Stacked etcd（kubeadm 默认）", C.bgBlue, C.primary);

    archBox(s, 1.45, 1.62, 2.5, 0.54, "Load Balancer / VIP :6443", "HAProxy + Keepalived", "amber");
    arrowDown(s, 1.5, 2.2, 0.24, "", C.primary);
    arrowDown(s, 2.59, 2.2, 0.24, "", C.primary);
    arrowDown(s, 3.68, 2.2, 0.24, "", C.primary);

    [0.72, 2.08, 3.44].forEach((x, i) => {
      archBox(s, x, 2.48, 1.24, 1.38, `CP-${i + 1}`, "apiserver\ncontroller\nscheduler\n────\netcd 成员", "blue");
    });

    s.addText("✓ 省机器（3 台起步），部署维护最简单\n△ 控制面与 etcd 共享故障域与磁盘 I/O\n• 适用：< 200 节点的中小规模生产集群", {
      x: 0.75, y: 3.95, w: 3.9, h: 0.58,
      fontSize: 9.8, fontFace: FONT.SANS, color: C.textBody, lineSpacingMultiple: 1.28, margin: 0,
    });

    // 右侧：方案 B External etcd
    s.addShape(SHAPE.ROUND_RECT, {
      x: 5.15, y: 1.08, w: 4.3, h: 3.52,
      rectRadius: 0.08, fill: { color: C.bgLight }, line: { color: C.accent, width: 1.2 },
    });
    pillTag(s, 5.32, 1.2, 3.25, "方案 B：External etcd（故障域隔离）", C.bgAccent, C.accent);

    archBox(s, 6.05, 1.62, 2.5, 0.5, "Load Balancer / VIP :6443", "分发至无状态控制面", "amber");
    arrowDown(s, 6.1, 2.16, 0.2, "", C.accent);
    arrowDown(s, 7.19, 2.16, 0.2, "", C.accent);
    arrowDown(s, 8.28, 2.16, 0.2, "", C.accent);

    [5.32, 6.68, 8.04].forEach((x, i) => {
      archBox(s, x, 2.4, 1.24, 0.62, `CP-${i + 1}`, "仅控制面组件", "green");
    });
    arrowDown(s, 5.83, 3.05, 0.2, "", C.cyan);
    arrowDown(s, 7.19, 3.05, 0.2, "", C.cyan);
    arrowDown(s, 8.55, 3.05, 0.2, "", C.cyan);

    [5.32, 6.68, 8.04].forEach((x, i) => {
      archBox(s, x, 3.28, 1.24, 0.58, `etcd-${i + 1}`, "独立 SSD 节点", "cyan");
    });

    s.addText("✓ 故障域彻底隔离，控制面宕机不丢存储\n△ 需 6 台以上节点，TLS 证书与运维成本更高\n• 适用：> 200 节点或高写入 I/O 核心集群", {
      x: 5.35, y: 3.95, w: 3.9, h: 0.58,
      fontSize: 9.8, fontFace: FONT.SANS, color: C.textBody, lineSpacingMultiple: 1.28, margin: 0,
    });

    calloutBar(s, "Quorum 铁律：无论哪种拓扑，etcd 均须部署奇数节点（3 或 5）——3 节点容忍挂 1 台，5 节点容忍挂 2 台。", 4.78);
  }
};
