// slide-06.js — 集群形态与版本策略（对齐 v1.38）
const { C, FONT, sectionTitle, card, calloutBar } = require("./common");
module.exports = {
  slideConfig: { type: "content", index: 6, title: "集群形态与版本策略" },
  createSlide(pres) {
    const s = pres.addSlide();
    s.background = { color: C.bgWhite };
    sectionTitle(s, "集群形态与版本策略", C.bgWhite, "v1.38 基线");
    const shapes = [
      "单节点：1 台机器兼任控制面与工作节点——入门体验够用，但无法演练跨节点调度与多节点网络",
      "标准 3 节点（本课程）：1 控制面 + 2 工作节点——完整覆盖调度、网络、存储与故障转移",
      "生产高可用：3 控制面 + N 工作节点——多控制面 + 负载均衡消除单点（见 HA 拓扑页 / 第 14 章）",
    ];
    shapes.forEach((t, i) => {
      const y = 1.15 + i * 0.5;
      card(s, 0.6, y, 8.8, 0.44, [C.secondary, C.primary, C.accent][i]);
      s.addText(t, {
        x: 0.85, y, w: 8.35, h: 0.44,
        fontSize: 11.5, fontFace: FONT.SANS, color: C.textDark, valign: "middle", margin: 0
      });
    });
    s.addText("资源底线：每节点 2 核 / 2GB / 20GB（教学建议 4 核 8GB）· 关键前提：节点间内网互通 + SSD", {
      x: 0.6, y: 2.74, w: 8.8, h: 0.3,
      fontSize: 11.5, fontFace: FONT.SANS, bold: true, color: C.accent, margin: 0
    });
    s.addText("版本策略（三件套锁定 + 版本偏斜窗口）", {
      x: 0.6, y: 3.16, w: 6.5, h: 0.32,
      fontSize: 14, fontFace: FONT.SANS, bold: true, color: C.primary, margin: 0
    });
    const vers = [
      "统一基线：Kubernetes v1.38 · containerd 2.2.x · Calico v3.32+ · Envoy Gateway v1.10",
      "三件套同版本：kubelet / kubeadm / kubectl 严格锁在同一版本（如 1.38.x）",
      "版本偏斜（Version Skew）：控制面与 Worker kubelet 最多差 1 个次版本，新装强烈建议一致",
      "装完立即锁定：apt-mark hold kubelet kubeadm kubectl，防止自动升级拉跨集群",
    ];
    vers.forEach((t, i) => {
      const y = 3.56 + i * 0.29;
      s.addShape("ellipse", { x: 0.7, y: y + 0.08, w: 0.12, h: 0.12, fill: { color: C.accent } });
      s.addText(t, {
        x: 0.94, y, w: 8.4, h: 0.28,
        fontSize: 11.2, fontFace: FONT.SANS, color: C.textDark, valign: "middle", margin: 0
      });
    });
    calloutBar(s, "升级纪律：生产环境严禁跨多个次版本直接跳跃升级，需按 v1.37 → v1.38 逐版本演进（第 14 章详解）。", 4.8);
  }
};
