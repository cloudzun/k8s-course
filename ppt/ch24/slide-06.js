// slide-06.js — K8s v1.38 三项 GA 特性与可分区 GPU 示意
const { C, SHAPE, FONT, sectionTitle, card, codeBlock, warnBar, slideFooter } = require("./common");
module.exports = {
  slideConfig: { type: "diagram", index: 6, title: "v1.38 DRA 三项 GA 与可分区 GPU" },
  createSlide(pres) {
    const s = pres.addSlide();
    sectionTitle(s, "K8s v1.38 三项 GA 特性与可分区 GPU", C.bgWhite, "v1.38 GA");

    // 顶部演进时间线
    const milestones = [
      { v: "v1.34 GA · Core DRA", d: "resource.k8s.io/v1 及四大核心对象正式转正", c: C.secondary },
      { v: "v1.37 GA · Extended Resource", d: "将旧扩展资源名映射至 DeviceClass，存量零改动", c: C.cyan },
      { v: "v1.38 GA · 三大重磅增强", d: "可分区设备 · 可消耗共享容量 · 绑定条件就绪门控", c: C.accent },
    ];
    milestones.forEach((m, i) => {
      const x = 0.55 + i * 3.04;
      s.addShape(SHAPE.ROUND_RECT, {
        x, y: 1.08, w: 2.82, h: 0.78,
        rectRadius: 0.06, fill: { color: i === 2 ? C.bgAccent : C.bgCard }, line: { color: m.c, width: 1.1 }
      });
      s.addText(m.v, {
        x: x + 0.12, y: 1.16, w: 2.58, h: 0.24,
        fontSize: 9.8, fontFace: FONT.SANS, bold: true, color: m.c, align: "center", margin: 0
      });
      s.addText(m.d, {
        x: x + 0.12, y: 1.42, w: 2.58, h: 0.36,
        fontSize: 8.6, fontFace: FONT.SANS, color: C.textBody, align: "center", lineSpacingMultiple: 1.15, margin: 0
      });
    });

    // 中部左：Partitionable devices 防重叠示意图
    s.addText("Partitionable devices（sharedCounters 严格防重叠）", {
      x: 0.55, y: 2.04, w: 4.9, h: 0.24,
      fontSize: 10.4, fontFace: FONT.SANS, bold: true, color: C.primaryDark, margin: 0
    });
    codeBlock(s, 0.55, 2.32, 4.9, 2.22, [
      "物理卡 GPU-0 (80GB, sharedCounter: mem_units = 4)",
      "  ├── 整卡视图: gpu-0-full      消耗 4 (70B 训练独占)",
      "  ├── 半卡视图: gpu-0-half-a/b  消耗 2 (14B 推理并行)",
      "  └── 四分视图: gpu-0-q1..q4    消耗 1 (7B 高密混部)",
      "",
      "当 Pod-A 已申领 gpu-0-half-a（剩余 mem_units = 2）：",
      "  • Pod-B 申领整卡 gpu-0-full (需 4) → 拒绝 ✗",
      "  • Pod-C 申领半卡 gpu-0-half-b (需 2) → 放行 ✓",
      "    （物理分区严格互斥，零重叠）",
    ].join("\n"), 8.1);

    // 中部右：另外两项 GA 特性说明
    card(s, 5.65, 2.32, 3.8, 1.04, C.primary);
    s.addText("Consumable capacity（可消耗共享容量）", {
      x: 5.82, y: 2.42, w: 3.48, h: 0.24,
      fontSize: 10.2, fontFace: FONT.SANS, bold: true, color: C.primaryDark, margin: 0
    });
    s.addText("多个 ResourceClaim 在不超过物理上限前提下，按显存配额或带宽份额共享同一台设备，大幅提升轻量推理与开发容器混部密度。", {
      x: 5.82, y: 2.7, w: 3.48, h: 0.56,
      fontSize: 8.9, fontFace: FONT.SANS, color: C.textBody, lineSpacingMultiple: 1.22, margin: 0
    });

    card(s, 5.65, 3.5, 3.8, 1.04, C.accentWarm);
    s.addText("Binding conditions（绑定条件消除竞态）", {
      x: 5.82, y: 3.6, w: 3.48, h: 0.24,
      fontSize: 10.2, fontFace: FONT.SANS, bold: true, color: "92400E", margin: 0
    });
    s.addText("先 Reserve 预留，等厂商驱动异步重配完 MIG 分区或重置显卡并回报就绪后才 Bind 节点；若超时异常自动释放重选，避免 CrashLoop。", {
      x: 5.82, y: 3.88, w: 3.48, h: 0.56,
      fontSize: 8.9, fontFace: FONT.SANS, color: C.textBody, lineSpacingMultiple: 1.22, margin: 0
    });

    warnBar(s, "升级避坑：K8s v1.38 已移除约 30 个旧 Feature Gates！若配置残留 DynamicResourceAllocation: true，组件将拒绝启动。", 4.74);
    slideFooter(s, "第 24 章 · 云原生 AI 算力与异构调度（选修）");
  }
};
