// slide-11.js — PV/PVC 生命周期与静态 vs 动态供应
const { C, FONT, sectionTitle, card, archBox, arrowRight } = require("./common");
module.exports = {
  slideConfig: { type: "process", index: 11, title: "生命周期与两种供应方式" },
  createSlide(pres) {
    const s = pres.addSlide();
    sectionTitle(s, "生命周期 · 静态 vs 动态", C.bgLight, "核心流程");

    // 四阶段矢量流程图（archBox + arrowRight）
    archBox(s, 0.55, 1.18, 1.92, 1.02, "① Provision 供应", "管理员手动建 PV\n或 SC 自动创建", "blue");
    arrowRight(s, 2.52, 1.58, 0.3, "", C.primary);
    archBox(s, 2.88, 1.18, 1.92, 1.02, "② Bind 绑定", "PVC 匹配 PV\n状态变为 Bound", "amber");
    arrowRight(s, 4.85, 1.58, 0.3, "", C.accentWarm);
    archBox(s, 5.21, 1.18, 1.92, 1.02, "③ Use 使用", "Pod 挂载 PVC\n持久读写业务数据", "green");
    arrowRight(s, 7.18, 1.58, 0.3, "", C.accent);
    archBox(s, 7.54, 1.18, 1.91, 1.02, "④ Reclaim 回收", "PVC 删除后\n按策略 Retain/Delete", "cyan");

    // 状态流转 + 排障
    card(s, 0.55, 2.38, 8.9, 1.08, C.secondary);
    s.addText("PV：Available（待绑定）→ Bound（已绑定）→ Released（PVC 已删，Retain 保留数据）→ 手动回收 / 删除", {
      x: 0.82, y: 2.48, w: 8.4, h: 0.3,
      fontSize: 10, fontFace: FONT.MONO, color: C.textDark, margin: 0, valign: "middle"
    });
    s.addText("PVC：Pending（等待匹配或等待首个消费者 Pod）→ Bound（绑定成功）→ Terminating / 删除", {
      x: 0.82, y: 2.81, w: 8.4, h: 0.3,
      fontSize: 10, fontFace: FONT.MONO, color: C.textDark, margin: 0, valign: "middle"
    });
    s.addText("排障：PVC 一直 Pending → kubectl describe pvc 看 Events（核查容量 / 访问模式 / storageClassName / SC 是否就绪）", {
      x: 0.82, y: 3.13, w: 8.4, h: 0.26,
      fontSize: 10, fontFace: FONT.SANS, color: C.textMid, margin: 0, valign: "middle"
    });

    // 静态 vs 动态对比表
    const hdr = { bold: true, color: C.textLight, fill: { color: C.primary }, align: "center", valign: "middle", fontFace: FONT.SANS, fontSize: 10.5 };
    const celA = { fill: { color: C.bgCard }, fontFace: FONT.SANS, fontSize: 10.2, color: C.textDark, valign: "middle" };
    const celB = { fill: { color: C.bgWhite }, fontFace: FONT.SANS, fontSize: 10.2, color: C.textDark, valign: "middle" };
    const mkF = (i) => ({ fill: { color: i % 2 ? C.bgWhite : C.bgCard }, fontFace: FONT.SANS, fontSize: 10.2, color: C.primary, bold: true, valign: "middle", align: "center" });
    s.addTable([
      [{ text: "对比项", options: hdr }, { text: "静态绑定（Static）", options: hdr }, { text: "动态供应（Dynamic）", options: hdr }],
      [{ text: "谁创建 PV", options: mkF(0) }, { text: "管理员提前手动创建（YAML）", options: celA }, { text: "StorageClass Provisioner 自动创建", options: celB }],
      [{ text: "适用场景", options: mkF(1) }, { text: "存量固定存储 / 需精细手工映射", options: celB }, { text: "大规模 PVC、云盘、生产默认标准", options: celA }],
      [{ text: "运维成本", options: mkF(0) }, { text: "高（每个 PVC 需配对 PV）", options: celA }, { text: "低（声明 PVC 即用）", options: celB }],
    ], {
      fontFace: FONT.SANS, x: 0.55, y: 3.64, w: 8.9, colW: [1.35, 3.775, 3.775],
      border: { type: "solid", pt: 0.5, color: C.border }, rowH: 0.36
    });
    s.addText("配套实操：实验 08 Lab 3 手动建 PV + PVC 静态绑定；Lab 4 安装 local-path 体验动态供应。", {
      x: 0.55, y: 5.14, w: 8.9, h: 0.28,
      fontSize: 10.5, fontFace: FONT.SANS, color: C.textMid, margin: 0, valign: "middle"
    });
  }
};
