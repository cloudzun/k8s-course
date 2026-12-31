// slide-09.js — OverlayFS 镜像分层与写时复制（archBox + 矢量箭头重绘）
const { C, SHAPE, FONT, sectionTitle, archBox, arrowDown, arrowRight, card, calloutBar, pillTag } = require("./common");
module.exports = {
  slideConfig: { type: "diagram", index: 9, title: "OverlayFS 镜像分层" },
  createSlide(pres) {
    const s = pres.addSlide();
    s.background = { color: C.bgWhite };
    sectionTitle(s, "OverlayFS 镜像分层与写时复制（CoW）", C.bgWhite, "联合文件系统");

    // 左侧：OverlayFS 三层目录结构
    pillTag(s, 0.6, 1.06, 2.8, "containerd overlayfs 快照视图", C.bgBlue, C.primary);
    archBox(s, 0.6, 1.46, 3.85, 0.72, "merged（容器根文件系统 /）", "统一挂载视图：应用看到完整目录树", "cyan");
    arrowDown(s, 2.41, 2.21, 0.25, "OverlayFS 联合挂载", C.cyan);

    archBox(s, 0.6, 2.51, 3.85, 0.68, "upperdir（容器可写层 R/W）", "新文件 / 修改副本写入此层 · 随容器销毁", "amber");
    arrowDown(s, 2.41, 3.22, 0.25, "读穿透 / 写时复制 CoW", C.accentWarm);

    archBox(s, 0.6, 3.51, 3.85, 0.34, "lowerdir Layer 3：应用代码 / 配置（RO）", "", "blue");
    archBox(s, 0.6, 3.9, 3.85, 0.34, "lowerdir Layer 2：apt / 运行时依赖（RO）", "", "blue");
    archBox(s, 0.6, 4.29, 3.85, 0.34, "lowerdir Layer 1：基础 OS 镜像层（RO）", "", "slate");

    // 中间箭头示意共享
    arrowRight(s, 4.62, 3.82, 0.45, "共享", C.accent);

    // 右侧：多容器共享底层只读层示意图
    pillTag(s, 5.25, 1.06, 2.85, "多容器共享底层（省盘、秒启）", C.bgAccent, C.accent);
    s.addShape(SHAPE.ROUND_RECT, {
      x: 5.25, y: 1.46, w: 4.15, h: 3.17,
      rectRadius: 0.08, fill: { color: C.bgLight }, line: { color: C.border, width: 1 },
    });
    archBox(s, 5.5, 1.66, 1.72, 0.68, "容器 A 可写层", "独立 upperdir", "amber");
    archBox(s, 7.45, 1.66, 1.72, 0.68, "容器 B 可写层", "独立 upperdir", "amber");
    arrowDown(s, 6.25, 2.38, 0.24, "", C.accent);
    arrowDown(s, 8.2, 2.38, 0.24, "", C.accent);
    archBox(s, 5.5, 2.66, 3.67, 0.72, "共享只读镜像层（同一份磁盘空间）", "Layer 1 + Layer 2 + Layer 3（内容寻址 SHA256）", "green");

    s.addText("• 读文件：自上而下命中 merged，直接读取 lowerdir\n• 改文件：先复制副本到 upperdir 再改（CoW），底层不变\n• 删容器：仅回收 upperdir（注意写满会触发 DiskPressure）", {
      x: 5.48, y: 3.56, w: 3.75, h: 0.96,
      fontSize: 10.2, fontFace: FONT.SANS, color: C.textBody, lineSpacingMultiple: 1.38, margin: 0,
    });

    calloutBar(s, "核心结论：容器运行时的写入发生在薄薄的 upperdir 可写层——删除容器即丢失（“容器无状态”的底层根因，持久化见第 11 章）。", 4.78);
  }
};
