// slide-23.js — 新增：DRA v1.38 三大 GA 特性与 Device Plugin 选型对比
const { C, FONT, sectionTitle, card, codeBlock, warnBar, slideFooter } = require("./common");
module.exports = {
  slideConfig: { type: "compare", index: 23, title: "DRA v1.38 增强与 Device Plugin 对比" },
  createSlide(pres) {
    const s = pres.addSlide();
    sectionTitle(s, "DRA v1.38 三大 GA 增强与选型对比", C.bgWhite, "AI / GPU 调度");

    // 对比表
    const hdr = { bold: true, color: C.textLight, fill: { color: C.primary }, align: "center", valign: "middle", fontFace: FONT.SANS, fontSize: 10.5 };
    const mkC = (i) => ({ fill: { color: i % 2 ? C.bgWhite : C.bgCard }, fontFace: FONT.SANS, fontSize: 9.5, color: C.textDark, valign: "middle" });
    const mkK = (i) => ({ fill: { color: i % 2 ? C.bgWhite : C.bgCard }, fontFace: FONT.SANS, fontSize: 9.5, bold: true, color: C.primary, valign: "middle" });
    const rows = [
      [{ text: "对比维度", options: hdr }, { text: "传统 Device Plugin", options: hdr }, { text: "DRA（resource.k8s.io/v1，v1.38）", options: hdr }],
      [{ text: "资源表达", options: mkK(0) }, { text: "纯整数计数（如 nvidia.com/gpu: 2）", options: mkC(0) }, { text: "结构化属性字典 + CEL 表达式过滤（显存/型号/拓扑）", options: mkC(0) }],
      [{ text: "切分与共享", options: mkK(1) }, { text: "依赖厂商外部方案，调度器不可见", options: mkC(1) }, { text: "Partitionable devices + Consumable capacity（v1.38 GA）", options: mkC(1) }],
      [{ text: "绑定与就绪", options: mkK(0) }, { text: "按数量盲调，失败多发生在启动期", options: mkC(0) }, { text: "Binding conditions（v1.38 GA）：硬件就绪后再绑定", options: mkC(0) }],
      [{ text: "适用场景", options: mkK(1) }, { text: "存量整卡调度 / 未迁驱动的老集群", options: mkC(1) }, { text: "多租户 GPU 池、LLM 推理混部、NVLink/RDMA 训练", options: mkC(1) }],
    ];
    s.addTable(rows, {
      fontFace: FONT.SANS, x: 0.6, y: 1.06, w: 8.8, colW: [1.35, 3.15, 4.3],
      border: { type: "solid", pt: 0.5, color: C.border }, rowH: 0.36,
    });

    // 左：v1.38 三大 GA + Gang Scheduling
    card(s, 0.6, 2.98, 4.25, 1.66, C.accent);
    s.addText("v1.38 三项重磅 GA + 分布式协同", {
      x: 0.85, y: 3.07, w: 3.8, h: 0.28, fontSize: 11.5, fontFace: FONT.SANS, bold: true, color: C.accent, margin: 0
    });
    s.addText(
      "• Partitionable devices：互斥分区（整卡/半卡/四分之一卡），调度器保证零重叠分配\n" +
      "• Consumable capacity：多 Claim 按配额共享同一设备\n" +
      "• Binding conditions：等待驱动完成 MIG 切分/重配就绪后再绑定 Pod\n" +
      "• Gang Scheduling（PodGroup）：多机多卡全有或全无原子调度",
      {
        x: 0.85, y: 3.38, w: 3.8, h: 1.2, fontSize: 9.2, fontFace: FONT.SANS,
        color: C.textDark, margin: 0, lineSpacingMultiple: 1.22
      }
    );

    // 右：概念 YAML 示例
    codeBlock(s, 5.05, 2.98, 4.35, 1.66,
      "apiVersion: resource.k8s.io/v1\n" +
      "kind: ResourceClaimTemplate\n" +
      "metadata:\n" +
      "  name: gpu-half-template\n" +
      "spec:\n" +
      "  spec:\n" +
      "    devices:\n" +
      "      requests:\n" +
      "      - name: gpu\n" +
      "        deviceClassName: gpu.example.com\n" +
      "        selectors:\n" +
      "        - cel: { expression: \"...memory >= 40\" }", 8.6);

    warnBar(s, "升级 v1.38 必查：已移除 30 个锁定旧特性门控！kubelet 若残留 DynamicResourceAllocation: true 会拒绝启动，务必提前清理。", 4.78);
    slideFooter(s, "第 6 章 调度与 Pod 放置 · Kubernetes v1.38");
  }
};
