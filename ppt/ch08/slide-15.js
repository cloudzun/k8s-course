// slide-15.js — 新增：外部密钥管理架构：ESO v3 vs Secrets Store CSI Driver
const { C, SHAPE, FONT, sectionTitle, archBox, arrowRight, arrowDown, calloutBar, slideFooter } = require("./common");
module.exports = {
  slideConfig: { type: "diagram", index: 15, title: "外部密钥管理：ESO vs CSI Driver" },
  createSlide(pres) {
    const s = pres.addSlide();
    sectionTitle(s, "外部密钥管理：ESO vs CSI Driver", C.bgLight, "企业安全");

    // 顶层外部密钥库
    archBox(s, 2.7, 1.04, 4.6, 0.54, "外部密钥保险库：Vault / OpenBao · AWS SM · GCP SM · Azure KV", "", "amber");
    arrowDown(s, 2.55, 1.60, 0.24, "", C.primary);
    arrowDown(s, 7.22, 1.60, 0.24, "", C.accent);

    // 方案 A：ESO v3
    s.addShape(SHAPE.ROUND_RECT, { x: 0.55, y: 1.86, w: 4.32, h: 1.38, rectRadius: 0.08, fill: { color: "EFF6FF" }, line: { color: C.primary, width: 1.1 } });
    s.addText("方案 A：External Secrets Operator（ESO v3，默认首选）", {
      x: 0.65, y: 1.92, w: 4.12, h: 0.24, fontSize: 9.2, fontFace: FONT.SANS, bold: true, color: C.primaryDark, align: "center", margin: 0
    });
    archBox(s, 0.68, 2.22, 1.24, 0.84, "ExternalSecret", "external-secrets.io\n/v1 CR 声明", "blue");
    arrowRight(s, 1.95, 2.54, 0.24, "", C.primary);
    archBox(s, 2.22, 2.22, 1.18, 0.84, "原生 Secret", "写 etcd（需静态加密）\n缓存防外部抖动", "amber");
    arrowRight(s, 3.43, 2.54, 0.24, "", C.primary);
    archBox(s, 3.7, 2.22, 1.05, 0.84, "Pod", "env / 卷\nTLS 全兼容", "green");

    // 方案 B：Secrets Store CSI Driver
    s.addShape(SHAPE.ROUND_RECT, { x: 5.13, y: 1.86, w: 4.32, h: 1.38, rectRadius: 0.08, fill: { color: "ECFDF5" }, line: { color: C.accent, width: 1.1 } });
    s.addText("方案 B：Secrets Store CSI Driver（高合规零落 etcd）", {
      x: 5.23, y: 1.92, w: 4.12, h: 0.24, fontSize: 9.2, fontFace: FONT.SANS, bold: true, color: "065F46", align: "center", margin: 0
    });
    archBox(s, 5.26, 2.22, 1.3, 0.84, "SecretProvider", "Class CR\n声明远端路径", "cyan");
    arrowRight(s, 6.59, 2.54, 0.24, "", C.accent);
    archBox(s, 6.86, 2.22, 1.22, 0.84, "CSI tmpfs", "节点直拉内存盘\n默认不落 etcd!", "green");
    arrowRight(s, 8.11, 2.54, 0.24, "", C.accent);
    archBox(s, 8.38, 2.22, 0.95, 0.84, "Pod", "仅以文件\n形态读取", "green");

    // 对比矩阵
    const hdr = { bold: true, color: C.textLight, fill: { color: C.primary }, align: "center", valign: "middle", fontFace: FONT.SANS, fontSize: 9.6 };
    const mkC = (i) => ({ fill: { color: i % 2 ? C.bgWhite : C.bgCard }, fontFace: FONT.SANS, fontSize: 8.8, color: C.textDark, valign: "middle" });
    const mkK = (i) => ({ fill: { color: i % 2 ? C.bgWhite : C.bgCard }, fontFace: FONT.SANS, fontSize: 8.8, bold: true, color: C.primary, valign: "middle" });
    const rows = [
      [{ text: "对比维度", options: hdr }, { text: "ESO v3", options: hdr }, { text: "Secrets Store CSI Driver", options: hdr }, { text: "Sealed Secrets / SOPS", options: hdr }],
      [{ text: "是否落盘 etcd", options: mkK(0) }, { text: "是（须配静态加密）", options: mkC(0) }, { text: "否（默认不建 K8s Secret）", options: { ...mkC(0), bold: true, color: C.accent } }, { text: "是（解密后生成 Secret）", options: mkC(0) }],
      [{ text: "env / Gateway TLS", options: mkK(1) }, { text: "原生全兼容 ✓", options: { ...mkC(1), bold: true, color: C.accent } }, { text: "默认不支持（需可选同步）", options: mkC(1) }, { text: "原生全兼容 ✓", options: mkC(1) }],
      [{ text: "外部库故障容错", options: mkK(0) }, { text: "高（集群内保留缓存）", options: mkC(0) }, { text: "依赖连通性（新 Pod 失败）", options: mkC(0) }, { text: "无外部依赖", options: mkC(0) }],
      [{ text: "典型适用场景", options: mkK(1) }, { text: "绝大多数云上/多集群首选", options: mkC(1) }, { text: "高合规金融/严禁密钥落 etcd", options: mkC(1) }, { text: "轻量单集群 GitOps 团队", options: mkC(1) }],
    ];
    s.addTable(rows, {
      fontFace: FONT.SANS, x: 0.55, y: 3.36, w: 8.9, colW: [1.55, 2.45, 2.55, 2.35],
      border: { type: "solid", pt: 0.5, color: C.border }, rowH: 0.27,
    });

    calloutBar(s, "安全铁律：用 Workload Identity / IRSA / Vault K8s Auth 免密对接——绝不要把密钥库静态 Token 再塞回另一个 K8s Secret！", 4.82);
    slideFooter(s, "第 8 章 配置管理：ConfigMap 与 Secret · Kubernetes v1.38");
  }
};
