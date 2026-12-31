// slide-09.js — kubeadm v1.37 → v1.38 升级全流程（archBox + 矢量箭头重绘）
const { C, FONT, sectionTitle, archBox, arrowRight, arrowLeft, arrowDown, calloutBar, slideFooter } = require("./common");
module.exports = {
  slideConfig: { type: "flow", index: 9, title: "kubeadm v1.37 → v1.38 升级全流程" },
  createSlide(pres) {
    const s = pres.addSlide();
    sectionTitle(s, "kubeadm v1.37 → v1.38 升级全流程", C.bgLight, "CKA 必考");

    // 第一行：左 → 右（控制面先行）
    archBox(s, 0.55, 1.28, 1.9, 1.25, "① 升级前准备", "备份 etcd 快照\n读发行说明\n查版本偏斜窗口", "amber");
    arrowRight(s, 2.5, 1.8, 0.34, "", C.primary);
    archBox(s, 2.9, 1.28, 1.9, 1.25, "② 升 kubeadm", "主控制面升级\nkubeadm v1.38.x\nupgrade plan", "blue");
    arrowRight(s, 4.86, 1.8, 0.34, "", C.primary);
    archBox(s, 5.26, 1.28, 1.98, 1.25, "③ 主控制面 apply", "upgrade apply v1.38.x\n迁静态 Pod / 续证书\n升 kubelet/kubectl", "blue");
    arrowRight(s, 7.3, 1.8, 0.34, "", C.primary);
    archBox(s, 7.7, 1.28, 1.75, 1.25, "④ 其余控制面", "HA 集群其余 Master\nupgrade node\n逐台重启 kubelet", "cyan");

    // 向下折返（标签放左侧防右边越界）
    arrowDown(s, 8.46, 2.6, 0.38, "", C.primary);
    s.addText("控完升工", {
      x: 7.46, y: 2.64, w: 0.92, h: 0.3,
      fontSize: 9, fontFace: FONT.SANS, bold: true, color: C.primary,
      align: "right", valign: "middle", margin: 0
    });

    // 第二行：右 → 左（Worker 逐台 → Addons → 验证）
    archBox(s, 6.75, 3.06, 2.7, 1.32, "⑤ Worker 逐台（PDB 保护）", "drain 排空 → 升 kubeadm/kubelet\nupgrade node → restart → uncordon\n任意时刻容量只少 1 台", "amber");
    arrowLeft(s, 6.3, 3.61, 0.4, "", C.accentWarm);
    archBox(s, 3.65, 3.06, 2.6, 1.32, "⑥ Addons 核对升级", "CoreDNS / CNI (Calico)\nEnvoy Gateway / metrics-server\n确认无弃用 API 告警", "slate");
    arrowLeft(s, 3.2, 3.61, 0.4, "", C.accent);
    archBox(s, 0.55, 3.06, 2.6, 1.32, "⑦ 端到端验证", "kubectl get nodes 全 Ready\nVERSION = v1.38.x\n业务探针与告警全绿", "green");

    calloutBar(s, "顺序铁律：先工具 → 首控制面 apply → 其余节点 upgrade node → Worker 逐台排空升级 → Addons 核对。", 4.76);
    slideFooter(s, "第 18 章 · 集群维护与运维");
  }
};
