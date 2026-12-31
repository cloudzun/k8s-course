// slide-04.js — 五层分层排障决策树（archBox + 矢量箭头重绘）
const { C, FONT, sectionTitle, archBox, arrowRight, arrowDown, calloutBar, slideFooter } = require("./common");
module.exports = {
  slideConfig: { type: "diagram", index: 4, title: "五层分层排障决策树" },
  createSlide(pres) {
    const s = pres.addSlide();
    sectionTitle(s, "五层分层排障决策树：从底层到业务逐层定界", C.bgWhite, "核心框架");

    // 顶行：L1 -> L2 -> L3
    archBox(s, 0.55, 1.18, 2.65, 1.32, "L1 节点层 (Node)", "判定：Node 是否 Ready？\n无 Disk/MemoryPressure？\n命令：describe node / journalctl", "blue");
    arrowRight(s, 3.26, 1.72, 0.36, "正常", C.accent);
    archBox(s, 3.68, 1.18, 2.65, 1.32, "L2 Pod 层 (调度/镜像)", "判定：已调度且拉镜像成功？\n非 Pending / ImagePull？\n命令：get pods -o wide / describe", "cyan");
    arrowRight(s, 6.39, 1.72, 0.36, "正常", C.accent);
    archBox(s, 6.81, 1.18, 2.64, 1.32, "L3 容器层 (应用进程)", "判定：容器未反复重启？\n退出码 & 日志无报错？\n命令：logs --previous / debug", "green");

    // 向下折返箭头
    arrowDown(s, 8.02, 2.54, 0.36, "进程正常", C.primary);

    // 底行：控制面兜底 <- L5 Storage <- L4 Network
    archBox(s, 5.95, 2.98, 3.5, 1.28, "L4 网络层 (Service / DNS / Gateway)", "判定：EndpointSlice 非空？直连 Pod IP 通？\nCoreDNS 与 HTTPRoute 状态全 True？\n命令：get endpointslice / nslookup / describe", "amber");
    s.addShape("leftArrow", { x: 5.51, y: 3.51, w: 0.38, h: 0.22, fill: { color: C.accentWarm } });
    archBox(s, 3.1, 2.98, 2.36, 1.28, "L5 存储层 (PVC / PV)", "判定：PVC 已 Bound？\n无 FailedMount / 权限错？\n命令：get pvc / describe", "red");
    s.addShape("leftArrow", { x: 2.68, y: 3.51, w: 0.36, h: 0.22, fill: { color: C.danger } });
    archBox(s, 0.55, 2.98, 2.08, 1.28, "控制面失联兜底", "kubectl 连不上时：\ncrictl ps / logs\n查 manifests 与 etcd", "slate");

    // 底部读图要点
    s.addText("异常分支原则：任一层判定为“异常”立即止步于该层深挖，切忌节点 NotReady 时还去狂翻应用日志！", {
      x: 0.55, y: 4.38, w: 8.9, h: 0.28,
      fontSize: 10.6, fontFace: FONT.SANS, bold: true, color: C.danger, margin: 0
    });
    calloutBar(s, "CKA 考场策略：先用 kubectl get nodes && kubectl get pods -A 秒速锁定层级，再敲该层专属取证命令。", 4.76);
    slideFooter(s, "第 16 章 · 故障排查与可靠性");
  }
};
