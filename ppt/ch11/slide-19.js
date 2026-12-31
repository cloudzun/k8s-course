// slide-19.js — CSI（Container Storage Interface）插件架构图（新增重绘页）
const { C, SHAPE, FONT, sectionTitle, archBox, arrowRight, arrowDown, calloutBar } = require("./common");
module.exports = {
  slideConfig: { type: "diagram", index: 19, title: "CSI 插件架构" },
  createSlide(pres) {
    const s = pres.addSlide();
    sectionTitle(s, "CSI 插件架构：控制面与节点面解耦", C.bgLight, "核心架构图");

    // 左侧：CSI Controller Deployment 边界
    s.addShape(SHAPE.ROUND_RECT, {
      x: 0.55, y: 1.08, w: 4.45, h: 2.55,
      rectRadius: 0.06, fill: { color: "EFF6FF" },
      line: { color: C.primary, width: 1.25 }
    });
    s.addText("CSI Controller（Deployment · 控制面 Sidecar 协作）", {
      x: 0.7, y: 1.15, w: 4.15, h: 0.26,
      fontSize: 9.8, fontFace: FONT.SANS, bold: true, color: C.primaryDark, margin: 0
    });
    archBox(s, 0.7, 1.48, 2.0, 0.54, "external-provisioner", "创建 / 删除卷", "blue");
    archBox(s, 2.85, 1.48, 2.0, 0.54, "external-attacher", "挂载 / 卸载到节点", "blue");
    archBox(s, 0.7, 2.1, 2.0, 0.54, "external-resizer", "底层卷在线扩容", "cyan");
    archBox(s, 2.85, 2.1, 2.0, 0.54, "external-snapshotter", "创建 / 恢复快照", "cyan");
    arrowDown(s, 2.66, 2.66, 0.25, "gRPC / Unix Socket", C.primary);
    archBox(s, 0.7, 2.94, 4.15, 0.56, "CSI Driver 控制器插件（厂商实现）", "调用云厂商 / Ceph OpenAPI 完成造盘、绑机、扩盘", "amber");

    // 右侧：CSI Node DaemonSet 边界
    s.addShape(SHAPE.ROUND_RECT, {
      x: 5.2, y: 1.08, w: 4.25, h: 2.55,
      rectRadius: 0.06, fill: { color: "ECFDF5" },
      line: { color: C.accent, width: 1.25 }
    });
    s.addText("CSI Node（DaemonSet · 每个工作节点一份）", {
      x: 5.35, y: 1.15, w: 3.95, h: 0.26,
      fontSize: 9.8, fontFace: FONT.SANS, bold: true, color: "065F46", margin: 0
    });
    archBox(s, 5.38, 1.48, 1.85, 0.68, "kubelet", "管理节点卷挂载\n触发 fs resize", "green");
    archBox(s, 7.42, 1.48, 1.85, 0.68, "node-driver-registrar", "向 kubelet 注册\nCSI 插件路径", "slate");
    arrowDown(s, 6.2, 2.2, 0.34, "csi.sock (gRPC)", C.accent);
    archBox(s, 5.38, 2.6, 3.89, 0.88, "CSI Driver 节点插件（厂商实现）", "分区格式化 · mount / bind mount 进 Pod 目录\n在线执行 resize2fs / xfs_growfs 扩文件系统", "amber");

    // 底部：API Server 与 外部存储后端
    arrowDown(s, 1.65, 3.66, 0.26, "Watch/Update", C.primary);
    arrowDown(s, 3.8, 3.66, 0.26, "OpenAPI", C.accentWarm);
    arrowDown(s, 7.2, 3.66, 0.26, "挂载设备", C.accent);
    archBox(s, 0.55, 3.96, 2.95, 0.68, "kube-apiserver", "PV / PVC / VolumeSnapshot\n状态唯一真源", "blue");
    arrowRight(s, 3.55, 4.19, 0.34, "", C.secondary);
    archBox(s, 3.95, 3.96, 5.5, 0.68, "外部存储后端（厂商解耦 · 无需改动 K8s 内核）", "公有云盘（EBS / ESSD / PD）  ·  Rook-Ceph  ·  NFS  ·  Longhorn", "slate");

    calloutBar(s, "CSI 价值：彻底取代 in-tree 驱动——存储厂商独立发版，通过标准 gRPC 与 Sidecar 接入 K8s（类似 CRI / CNI 解耦思想）。", 4.8);
  }
};
