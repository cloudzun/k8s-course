// slide-13.js — StatefulSet 稳定拓扑架构（archBox + 矢量箭头重绘）
const { C, FONT, sectionTitle, archBox, arrowDown, pillTag, calloutBar } = require("./common");
module.exports = {
  slideConfig: { type: "mixed", index: 14, title: "StatefulSet 稳定拓扑与标识" },
  createSlide(pres) {
    const s = pres.addSlide();
    s.background = { color: C.bgLight };
    sectionTitle(s, "StatefulSet 稳定拓扑：名、网、盘三位一体", C.bgLight, "有状态解法");

    // 顶层：StatefulSet 与 Headless Service 并排
    archBox(s, 0.55, 1.16, 4.35, 0.78, "StatefulSet: mysql（replicas: 3）", "有序创建 0 → 1 → 2  ｜  有序缩容/更新 2 → 1 → 0", "blue");
    archBox(s, 5.1, 1.16, 4.35, 0.78, "Headless Service: mysql-svc", "clusterIP: None → 为每个 Pod 生成唯一 DNS 记录", "cyan");

    // 向下箭头连到三个 Pod
    [1.82, 4.89, 7.96].forEach((x, i) => {
      arrowDown(s, x, 2.0, 0.28, i === 0 ? "① 先启动" : (i === 1 ? "② 次启动" : "③ 后启动"), i === 0 ? C.accent : C.primary);
    });

    // 中层：三个稳定 Pod + 唯一 DNS
    const pods = [
      { name: "mysql-0（主库 Primary）", dns: "mysql-0.mysql-svc.default.svc", pvc: "PVC: data-mysql-0", theme: "green" },
      { name: "mysql-1（从库 Replica）", dns: "mysql-1.mysql-svc.default.svc", pvc: "PVC: data-mysql-1", theme: "blue" },
      { name: "mysql-2（从库 Replica）", dns: "mysql-2.mysql-svc.default.svc", pvc: "PVC: data-mysql-2", theme: "blue" },
    ];
    pods.forEach((p, i) => {
      const x = 0.55 + i * 3.07;
      archBox(s, x, 2.32, 2.76, 0.88, p.name, p.dns, p.theme);
      arrowDown(s, x + 1.27, 3.24, 0.25, "独占绑定", C.accentWarm);
      archBox(s, x, 3.53, 2.76, 0.68, p.pvc, "重建后仍挂载同一块盘（不丢不串）", "amber");
    });

    // 底部要点标签
    pillTag(s, 0.55, 4.32, 2.8, "① 身份稳定：<sts>-<序号>", C.bgBlue, C.primary);
    pillTag(s, 3.55, 4.32, 2.9, "② 存储固定：volumeClaimTemplates", C.bgWarn, C.accentWarm);
    pillTag(s, 6.65, 4.32, 2.8, "③ 启停有序：OrderedReady / Parallel", C.bgAccent, C.accent);

    calloutBar(s, "防误删保护：默认删除/缩容 StatefulSet 不删 PVC（可通过 persistentVolumeClaimRetentionPolicy 按需配置，v1.32 GA）。", 4.78);
  }
};
