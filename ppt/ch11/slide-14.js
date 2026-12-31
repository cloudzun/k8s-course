// slide-14.js — 动态供应：WaitForFirstConsumer 时序图与回收策略
const { C, SHAPE, FONT, sectionTitle, archBox, arrowRight, arrowDown, card, warnBar } = require("./common");
module.exports = {
  slideConfig: { type: "diagram", index: 14, title: "WaitForFirstConsumer 动态供应时序图" },
  createSlide(pres) {
    const s = pres.addSlide();
    sectionTitle(s, "WaitForFirstConsumer 延迟绑定时序图", C.bgWhite, "核心时序图");

    // 顶部两种绑定模式精简对比卡片
    card(s, 0.55, 1.04, 4.3, 0.86, C.accentWarm);
    s.addText("Immediate（立即绑定 · 慎用）", {
      x: 0.78, y: 1.1, w: 3.9, h: 0.26,
      fontSize: 11, fontFace: FONT.SANS, bold: true, color: C.accentWarm, margin: 0
    });
    s.addText("创建 PVC 瞬间立即建 PV，调度器尚未选节点；多可用区易触发 volume node affinity conflict。", {
      x: 0.78, y: 1.37, w: 3.9, h: 0.46,
      fontSize: 9.3, fontFace: FONT.SANS, color: C.textBody, lineSpacingMultiple: 1.2, margin: 0
    });

    card(s, 5.15, 1.04, 4.3, 0.86, C.accent);
    s.addText("WaitForFirstConsumer（延迟绑定 · 推荐）", {
      x: 5.38, y: 1.1, w: 3.9, h: 0.26,
      fontSize: 11, fontFace: FONT.SANS, bold: true, color: C.accent, margin: 0
    });
    s.addText("PVC 暂保持 Pending，等首个 Pod 调度选定最优节点/AZ 后再建 PV；本地盘与多 AZ 云盘标配。", {
      x: 5.38, y: 1.37, w: 3.9, h: 0.46,
      fontSize: 9.3, fontFace: FONT.SANS, color: C.textBody, lineSpacingMultiple: 1.2, margin: 0
    });

    // 主时序框：WaitForFirstConsumer 五步闭环
    s.addShape(SHAPE.ROUND_RECT, {
      x: 0.55, y: 2.04, w: 8.9, h: 2.58,
      rectRadius: 0.06, fill: { color: C.bgLight },
      line: { color: C.border, width: 1 }
    });
    s.addText("WaitForFirstConsumer 动态供应五步时序（把“选存储位置”的控制权交给调度器）", {
      x: 0.72, y: 2.1, w: 6.8, h: 0.24,
      fontSize: 9.8, fontFace: FONT.SANS, bold: true, color: C.primaryDark, margin: 0
    });

    // 第一排：步骤 1 → 2 → 3
    archBox(s, 0.75, 2.42, 2.5, 0.88, "① 创建 PVC", "用户提交 PVC 请求\n暂留 Pending（不建 PV）", "slate");
    arrowRight(s, 3.31, 2.76, 0.34, "创建 Pod", C.primary);
    archBox(s, 3.71, 2.42, 2.6, 0.88, "② kube-scheduler 选节点", "综合 CPU/内存/亲和/拓扑\n选定最优节点 node2", "blue");
    arrowRight(s, 6.37, 2.76, 0.34, "写注解", C.accentWarm);
    archBox(s, 6.77, 2.42, 2.48, 0.88, "③ 写入 selected-node", "API Server 更新 PVC 注解\nselected-node: node2", "amber");

    // 折返下箭头
    arrowDown(s, 7.9, 3.33, 0.26, "触发供应", C.accent);

    // 第二排：步骤 5 ← 4
    archBox(s, 4.95, 3.63, 4.3, 0.85, "④ Provisioner（local-path / CSI）动态建 PV", "精准在 node2 / 目标 AZ 创建底层卷与带 nodeAffinity 的 PV\nAPI Server 将 PVC 绑定为 Bound", "cyan");
    s.addShape(SHAPE.LEFT_ARROW, { x: 4.35, y: 3.94, w: 0.5, h: 0.22, fill: { color: C.accent } });
    s.addText("Bound", {
      x: 4.2, y: 3.7, w: 0.8, h: 0.2,
      fontSize: 8.8, fontFace: FONT.SANS, bold: true, color: C.accent, align: "center", margin: 0
    });
    archBox(s, 0.75, 3.63, 3.5, 0.85, "⑤ 调度器绑定 Pod → kubelet 挂载", "Scheduler 将 Pod 正式绑定到 node2\nkubelet 调用驱动格式化并挂载启动", "green");

    warnBar(s, "回收警示：动态供应 PV 默认跟随 SC reclaimPolicy: Delete——删除 PVC 即销毁底层盘/目录，生产库务必改 Retain 或配备份。", 4.78);
  }
};
