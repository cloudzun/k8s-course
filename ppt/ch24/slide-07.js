// slide-07.js — DRA 声明式配置与平滑迁移策略
const { C, FONT, sectionTitle, codeBlock, card, slideFooter } = require("./common");
module.exports = {
  slideConfig: { type: "code", index: 7, title: "DRA 声明式配置与平滑迁移" },
  createSlide(pres) {
    const s = pres.addSlide();
    sectionTitle(s, "DRA 声明式配置示例与平滑迁移", C.bgLight, "CEL 过滤");

    codeBlock(s, 0.55, 1.08, 4.75, 4.02, [
      "apiVersion: resource.k8s.io/v1",
      "kind: DeviceClass",
      "metadata: { name: gpu.example.com }",
      "spec:",
      "  # v1.37 GA：兼容旧业务 nvidia.com/gpu 写法",
      "  extendedResourceName: example.com/gpu",
      "  selectors:",
      "  - cel: { expression: \"device.driver == 'gpu.example.com'\" }",
      "---",
      "apiVersion: resource.k8s.io/v1",
      "kind: ResourceClaimTemplate",
      "metadata: { name: gpu-inf-tpl, namespace: ai-serving }",
      "spec:",
      "  spec:",
      "    devices:",
      "      requests:",
      "      - name: gpu",
      "        deviceClassName: gpu.example.com",
      "        allocationMode: ExactCount",
      "        count: 1",
      "        selectors:",
      "        - cel:",
      "            expression: \"device.attributes['gpu.example.com'].memory >= 40\"",
      "---",
      "apiVersion: v1",
      "kind: Pod",
      "spec:",
      "  resourceClaims:",
      "  - { name: inf-gpu, resourceClaimTemplateName: gpu-inf-tpl }",
      "  containers:",
      "  - { name: vllm, resources: { claims: [{ name: inf-gpu }] } }",
    ].join("\n"), 7.4);

    // 右上：选型表
    s.addText("Device Plugin vs DRA 迁移选型对照", {
      x: 5.5, y: 1.08, w: 3.95, h: 0.24,
      fontSize: 10.6, fontFace: FONT.SANS, bold: true, color: C.primaryDark, margin: 0
    });
    const hdr = { bold: true, color: C.textLight, fill: { color: C.primary }, align: "center", valign: "middle", fontFace: FONT.SANS, fontSize: 9.4 };
    const celA = { fill: { color: C.bgCard }, fontFace: FONT.SANS, fontSize: 8.6, color: C.textDark, valign: "middle" };
    const celB = { fill: { color: C.bgWhite }, fontFace: FONT.SANS, fontSize: 8.6, color: C.textDark, valign: "middle" };
    const mkF = (i) => ({ fill: { color: i % 2 ? C.bgWhite : C.bgCard }, fontFace: FONT.SANS, fontSize: 8.6, color: C.primaryDark, bold: true, valign: "middle", align: "center" });

    s.addTable([
      [{ text: "维度", options: hdr }, { text: "Device Plugin", options: hdr }, { text: "DRA (v1)", options: hdr }],
      [{ text: "属性表达", options: mkF(0) }, { text: "无，仅整数", options: celA }, { text: "完整字典 + CEL", options: celA }],
      [{ text: "单卡切分", options: mkF(1) }, { text: "调度器盲视", options: celB }, { text: "原生分区/共享", options: celB }],
      [{ text: "初始化保护", options: mkF(0) }, { text: "无（易竞态）", options: celA }, { text: "Binding conditions", options: celA }],
      [{ text: "迁移成本", options: mkF(1) }, { text: "存量零改动", options: celB }, { text: "需 ≥v1.34 + 驱动", options: celB }],
    ], {
      fontFace: FONT.SANS, x: 5.5, y: 1.36, w: 3.95, colW: [0.95, 1.4, 1.6],
      border: { type: "solid", pt: 0.5, color: C.border }, rowH: 0.43
    });

    // 右下：平滑迁移三步法
    card(s, 5.5, 3.68, 3.95, 1.42, C.accent);
    s.addText("企业平滑迁移三步走", {
      x: 5.68, y: 3.78, w: 3.6, h: 0.24,
      fontSize: 10.6, fontFace: FONT.SANS, bold: true, color: "065F46", margin: 0
    });
    s.addText("1. 新集群 / 新 GPU 池优先部署厂商 DRA 驱动（如 NVIDIA DRA Driver）。\n2. 借助 v1.37 extendedResourceName 将老业务 limits 映射到 DeviceClass，免改 YAML 先纳管。\n3. 逐步将新推理 / 训练任务改写为 CEL 强类型契约，支持 initContainer 与主容器共享同卡。", {
      x: 5.68, y: 4.06, w: 3.6, h: 0.96,
      fontSize: 8.8, fontFace: FONT.SANS, color: C.textBody, lineSpacingMultiple: 1.25, margin: 0
    });

    slideFooter(s, "第 24 章 · 云原生 AI 算力与异构调度（选修）");
  }
};
