// slide-18.js — CIS Kubernetes Benchmark 生产加固核查清单
const { C, FONT, sectionTitle, calloutBar } = require("./common");
module.exports = {
  slideConfig: { type: "table", index: 18, title: "CIS Kubernetes Benchmark 核查清单" },
  createSlide(pres) {
    const s = pres.addSlide();
    sectionTitle(s, "CIS Benchmark 核心核查清单", C.bgLight, "kube-bench");

    const hdr = { bold: true, color: C.textLight, fill: { color: C.primary }, align: "center", valign: "middle", fontFace: FONT.SANS, fontSize: 10.5 };
    const celA = { fill: { color: C.bgCard }, fontFace: FONT.SANS, fontSize: 9.8, color: C.textDark, valign: "middle" };
    const celB = { fill: { color: C.bgWhite }, fontFace: FONT.SANS, fontSize: 9.8, color: C.textDark, valign: "middle" };
    const mkF = (i) => ({ fill: { color: i % 2 ? C.bgWhite : C.bgCard }, fontFace: FONT.SANS, fontSize: 9.8, color: C.primary, bold: true, valign: "middle", align: "center" });

    s.addTable([
      [{ text: "检查域", options: hdr }, { text: "关键必过加固项（生产基线）", options: hdr }, { text: "防御目标", options: hdr }],
      [{ text: "控制面文件权限", options: mkF(0) }, { text: "manifests/*.yaml、*.conf、pki/*.key 权限 600（仅 root）", options: celA }, { text: "防宿主机普通用户窃取凭据", options: celB }],
      [{ text: "kube-apiserver", options: mkF(1) }, { text: "--anonymous-auth=false · Node,RBAC · 静态加密 · 审计轮转", options: celB }, { text: "杜绝匿名入口、保障加密留痕", options: celA }],
      [{ text: "etcd", options: mkF(0) }, { text: "--client-cert-auth=true · --peer-client-cert-auth=true · 权限 700", options: celA }, { text: "强制双向 TLS、保护状态文件", options: celB }],
      [{ text: "CM / Scheduler", options: mkF(1) }, { text: "--bind-address=127.0.0.1 · --profiling=false", options: celB }, { text: "关闭外网监听与调试接口", options: celA }],
      [{ text: "Worker kubelet", options: mkF(0) }, { text: "anonymous: false · mode: Webhook · readOnlyPort: 0", options: celA }, { text: "防 10250/10255 成为突破口", options: celB }],
      [{ text: "工作负载策略", options: mkF(1) }, { text: "关默认 SA 自动挂 Token · PSA v1.38 · 默认拒绝 NetworkPolicy", options: celB }, { text: "收敛业务容器爆炸半径", options: celA }],
    ], {
      fontFace: FONT.SANS, x: 0.55, y: 1.15, w: 8.9, colW: [1.55, 4.75, 2.6],
      border: { type: "solid", pt: 0.5, color: C.border }, rowH: 0.49
    });

    calloutBar(s, "自动化核查：使用开源工具 kube-bench 一键扫描控制面与 Worker 节点（PASS / WARN / FAIL）并输出修复建议。", 4.82);
  }
};
