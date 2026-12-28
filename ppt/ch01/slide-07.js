// slide-07.js — cgroups v2 统一层级树与资源限制（archBox + 矢量箭头重绘）
const { C, FONT, sectionTitle, archBox, arrowDown, card, calloutBar, pillTag } = require("./common");
module.exports = {
  slideConfig: { type: "cards", index: 7, title: "cgroups v2 资源限制" },
  createSlide(pres) {
    const s = pres.addSlide();
    s.background = { color: C.bgWhite };
    sectionTitle(s, "cgroups v2：统一层级树与资源限额", C.bgWhite, "v1.38 基线");

    // 左侧：cgroups v2 统一层级树（archBox + arrowDown）
    pillTag(s, 0.6, 1.06, 2.7, "Unified Hierarchy（单一树）", C.bgBlue, C.primary);
    archBox(s, 0.6, 1.46, 5.2, 0.72, "systemd（PID 1 · SystemdCgroup = true）", "统一接管 /sys/fs/cgroup/（cgroup2fs），杜绝双头管理", "slate");
    arrowDown(s, 3.09, 2.21, 0.28, "kubepods.slice", C.primary);
    archBox(s, 0.6, 2.54, 5.2, 0.68, "Pod / Container 唯一控制节点", "同一进程只归属一个节点 · 通过 cgroup.controllers 按需激活", "blue");
    arrowDown(s, 1.32, 3.25, 0.26, "", C.primary);
    arrowDown(s, 2.52, 3.25, 0.26, "", C.danger);
    arrowDown(s, 3.72, 3.25, 0.26, "", C.accent);
    arrowDown(s, 4.92, 3.25, 0.26, "", C.accentWarm);

    archBox(s, 0.6, 3.55, 1.22, 0.92, "cpu.max", "CPU 配额\n周期节流", "blue");
    archBox(s, 1.92, 3.55, 1.22, 0.92, "memory.max", "内存硬限\n超限 OOM 137", "red");
    archBox(s, 3.24, 3.55, 1.22, 0.92, "io.max", "磁盘 I/O\n带宽与 IOPS", "green");
    archBox(s, 4.56, 3.55, 1.24, 0.92, "pids.max", "进程数上限\n防 Fork 炸弹", "amber");

    // 右侧：cgroups v2 vs v1 与宿主机校验
    card(s, 6.1, 1.46, 3.3, 1.65, C.accent);
    s.addText("为什么 v1.38 拥抱 cgroups v2？", {
      x: 6.32, y: 1.58, w: 2.95, h: 0.34,
      fontSize: 12.5, fontFace: FONT.SANS, bold: true, color: C.accent, margin: 0,
    });
    s.addText("• 解决 v1 多棵独立树导致的归属混乱\n• 写回 I/O 可精准归账至对应内存组\n• 原生 PSI 压力失速观测（CPU/Mem/IO）\n• 统一由 systemd 驱动，限制更精准", {
      x: 6.32, y: 1.96, w: 2.92, h: 1.04,
      fontSize: 10.5, fontFace: FONT.SANS, color: C.textBody, lineSpacingMultiple: 1.32, margin: 0,
    });

    card(s, 6.1, 3.28, 3.3, 1.19, C.cyan);
    s.addText("宿主机快速确认命令", {
      x: 6.32, y: 3.38, w: 2.9, h: 0.3,
      fontSize: 11.5, fontFace: FONT.SANS, bold: true, color: C.cyan, margin: 0,
    });
    s.addShape("roundRect", { x: 6.3, y: 3.74, w: 2.9, h: 0.56, rectRadius: 0.05, fill: { color: C.bgCode } });
    s.addText("$ stat -fc %T /sys/fs/cgroup/\ncgroup2fs   # ← 确认 cgroups v2", {
      x: 6.4, y: 3.8, w: 2.7, h: 0.44,
      fontSize: 9.2, fontFace: FONT.MONO, color: "E2E8F0", valign: "middle", margin: 0, lineSpacingMultiple: 1.25,
    });

    calloutBar(s, "教学记忆：Namespaces 管“看不见”（隔离视图），cgroups v2 管“用多少”（统一树配额 + PSI 观测）——第 3 章强校验 SystemdCgroup = true。", 4.78);
  }
};
