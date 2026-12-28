// slide-20.js — 本章小结
const { C, FONT, sectionTitle, numBadge } = require("./common");
module.exports = {
  slideConfig: { type: "summary", index: 20, title: "本章小结" },
  createSlide(pres) {
    const s = pres.addSlide();
    sectionTitle(s, "本章小结", C.bgLight);
    const items = [
      "卷（Pod 级）：emptyDir 临时共享 / hostPath 宿主机目录（绑节点）/ 配置卷（CM·Secret）——单机思维",
      "PV/PVC（集群级）：PV=管理员提供的存储资源，PVC=应用的存储请求，一对一绑定——解耦提供与使用",
      "访问模式与回收：RWO / ROX / RWX / RWOP（GA 单 Pod 独占）；Retain 保数据 / Delete 自动销毁",
      "StorageClass 动态供应：WaitForFirstConsumer 等首个 Pod 调度选定节点后再建 PV（本地盘与多 AZ 云盘标配）",
      "扩容与快照：PVC 两阶段在线扩容（严禁缩容）；VolumeSnapshot 三对象提供时间点一致快照与克隆恢复",
      "CSI 插件架构：Controller（Deployment + 4 Sidecar）与 Node（DaemonSet + kubelet）经 gRPC 完全解耦",
    ];
    items.forEach((g, i) => {
      const y = 1.18 + i * 0.6;
      numBadge(s, 0.7, y + 0.04, i + 1);
      s.addText(g, {
        x: 1.32, y, w: 8.1, h: 0.52,
        fontSize: 11.8, fontFace: FONT.SANS,
        color: C.textDark, valign: "middle", margin: 0, lineSpacingMultiple: 1.15
      });
    });
    s.addText("衔接：第 11 章讲认证与授权（谁能读哪个 PVC / Secret）；第 18 章 WordPress 持久化落地本章 PV/PVC 与 local-path。", {
      x: 0.6, y: 4.95, w: 8.8, h: 0.36,
      fontSize: 10.8, fontFace: FONT.SANS, color: C.textMid, valign: "middle", margin: 0
    });
  }
};
