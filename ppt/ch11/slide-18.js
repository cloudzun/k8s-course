// slide-18.js — 存储选型决策树（archBox + 矢量箭头重绘）
const { C, FONT, sectionTitle, archBox, arrowRight, arrowDown, calloutBar } = require("./common");
module.exports = {
  slideConfig: { type: "diagram", index: 18, title: "存储选型决策树" },
  createSlide(pres) {
    const s = pres.addSlide();
    sectionTitle(s, "存储选型决策树", C.bgWhite, "架构选型");

    const rows = [
      { y: 1.12, q: "① 应用需要持久存储？", qTheme: "blue", branchLabel: "否", a: "emptyDir / 内存临时卷", aDesc: "随 Pod 生命周期清空", aTheme: "slate", downLabel: "是" },
      { y: 2.02, q: "② 多副本需要共享写入？", qTheme: "blue", branchLabel: "是", a: "NFS / CephFS / 云文件", aDesc: "支持 RWX 多节点并发", aTheme: "green", downLabel: "否" },
      { y: 2.92, q: "③ 是否为生产环境？", qTheme: "amber", branchLabel: "否", a: "hostPath / local-path", aDesc: "零成本开发与实验环境", aTheme: "cyan", downLabel: "是" },
      { y: 3.82, q: "④ 是否核心数据库？", qTheme: "amber", branchLabel: "是", a: "分布式存储 / 高可用云盘", aDesc: "Rook-Ceph / ESSD + 快照备份", aTheme: "green", downLabel: "" },
    ];

    rows.forEach((r, i) => {
      archBox(s, 0.75, r.y, 3.65, 0.62, r.q, "", r.qTheme);
      arrowRight(s, 4.5, r.y + 0.2, 0.56, r.branchLabel, r.branchLabel === "是" ? C.accent : C.secondary);
      archBox(s, 5.18, r.y, 3.95, 0.62, r.a, r.aDesc, r.aTheme);
      if (i < 3) {
        arrowDown(s, 2.46, r.y + 0.64, 0.24, r.downLabel, C.primary);
      }
    });

    // 底部第 4 行“否”分支补充胶囊
    s.addShape("roundRect", {
      x: 0.75, y: 4.5, w: 3.65, h: 0.26, rectRadius: 0.1,
      fill: { color: C.bgBlue }, line: { color: C.primary, width: 0.75 }
    });
    s.addText("否（常规生产有状态服务）→ 云盘 CSI（RWO / RWOP）", {
      x: 0.82, y: 4.5, w: 3.51, h: 0.26,
      fontSize: 9, fontFace: FONT.SANS, bold: true, color: C.primaryDark, align: "center", valign: "middle", margin: 0
    });

    calloutBar(s, "决策顺序：持久与否 → 是否共享（RWX）→ 是否生产 → 是否核心数据库；下一页深入生产存储统一接口 CSI 架构。", 4.86);
  }
};
