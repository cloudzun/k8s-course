// slide-07.js — Deployment → ReplicaSet → Pod 三层结构（archBox + 矢量箭头重绘）
const { C, FONT, sectionTitle, archBox, arrowDown, card, calloutBar } = require("./common");
module.exports = {
  slideConfig: { type: "diagram", index: 7, title: "Deployment 三层结构" },
  createSlide(pres) {
    const s = pres.addSlide();
    s.background = { color: C.bgWhite };
    sectionTitle(s, "三层解耦：Deployment → ReplicaSet → Pod", C.bgWhite, "无状态标准解法");

    // 左侧：三层架构（含新旧 ReplicaSet 对比示意回滚！）
    archBox(s, 1.15, 1.18, 3.3, 0.82, "Deployment: web", "管版本、RollingUpdate 策略\n与回滚历史（revisionHistoryLimit）", "blue");

    arrowDown(s, 1.85, 2.04, 0.34, "保留历史", C.secondary);
    arrowDown(s, 3.55, 2.04, 0.34, "当前生效", C.accent);

    archBox(s, 0.55, 2.44, 2.15, 0.88, "RS: web-6f8b9c (rev 1)", "旧版本 v1.27\nreplicas: 0（模板保留）", "slate");
    archBox(s, 2.95, 2.44, 2.2, 0.88, "RS: web-7d4a2e (rev 2)", "当前版本 v1.28\nreplicas: 3（持续自愈）", "amber");

    arrowDown(s, 3.94, 3.36, 0.34, "创建 / 维持", C.accent);

    [2.95, 3.7, 4.45].forEach((x, i) => {
      archBox(s, x, 3.75, 0.7, 0.78, `Pod ${i + 1}`, "v1.28", "green");
    });
    s.addText("（无 Pod 运行，仅存模板\n随时可一键回滚！）", {
      x: 0.55, y: 3.82, w: 2.15, h: 0.6,
      fontSize: 9.8, fontFace: FONT.SANS, color: C.textMid, align: "center", valign: "middle", margin: 0, lineSpacingMultiple: 1.25,
    });

    // 右侧：职责边界说明卡
    card(s, 5.45, 1.18, 4.0, 3.35, C.primary);
    s.addText("为什么要隔一层 ReplicaSet？", {
      x: 5.7, y: 1.32, w: 3.5, h: 0.34,
      fontSize: 13, fontFace: FONT.SANS, bold: true, color: C.primary, margin: 0,
    });
    s.addText("• 为了“秒级回滚”：每次修改 Pod 模板，Deployment 都会生成新 ReplicaSet 并递增 Revision\n• 旧 RS 缩容至 0，但模板原封保留在 etcd\n• rollout undo 本质是把旧 RS 扩回、新 RS 缩到 0\n\n职责边界速记：\n• Deployment → 版本编排与发布策略\n• ReplicaSet → 副本数达标与崩溃自愈\n• scheduler / kubelet → 选节点与拉起容器", {
      x: 5.7, y: 1.72, w: 3.52, h: 2.65,
      fontSize: 10.6, fontFace: FONT.SANS, color: C.textBody, lineSpacingMultiple: 1.32, margin: 0,
    });

    calloutBar(s, "排障提醒：rollout undo 还原的是 Pod 模板快照，不会回滚被原地修改过的 ConfigMap！生产请坚持配置版本化。", 4.78);
  }
};
