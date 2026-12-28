// slide-10.js — subPath 避坑与 immutable / Reloader
const { C, FONT, sectionTitle, card, codeBlock, warnBar, slideFooter } = require("./common");
module.exports = {
  slideConfig: { type: "content", index: 10, title: "subPath 陷阱与生产性能方案" },
  createSlide(pres) {
    const s = pres.addSlide();
    sectionTitle(s, "subPath 避坑与生产性能方案", C.bgWhite, "生产进阶");
    // 左：subPath 避坑
    card(s, 0.6, 1.15, 4.55, 2.95, C.accentWarm);
    s.addText("subPath 挂载陷阱（经典坑，必读）", {
      x: 0.85, y: 1.25, w: 4.1, h: 0.35,
      fontSize: 13, fontFace: FONT.SANS, bold: true, color: C.accentWarm, margin: 0
    });
    s.addText("只挂 ConfigMap 里的单个文件：", {
      x: 0.85, y: 1.62, w: 4.1, h: 0.28,
      fontSize: 11, fontFace: FONT.SANS, color: C.textDark, margin: 0
    });
    codeBlock(s, 0.85, 1.95, 4.1, 1.05, [
      "volumeMounts:",
      "- name: config",
      "  mountPath: /etc/nginx/nginx.conf",
      "  subPath: nginx.conf",
    ].join("\n"), 9.8);
    s.addText("底层是单文件 bind-mount（锁死启动瞬间旧时间戳目录的 inode），..data 切换后挂载点仍指旧文件 → 彻底丧失热更新。", {
      x: 0.85, y: 3.1, w: 4.1, h: 0.56,
      fontSize: 10, fontFace: FONT.SANS, color: C.textDark, margin: 0, lineSpacingMultiple: 1.2
    });
    s.addText("规避：挂独立子目录（如 conf.d/）或配 Reloader 自动滚动", {
      x: 0.85, y: 3.7, w: 4.1, h: 0.3,
      fontSize: 9.8, fontFace: FONT.SANS, bold: true, color: C.accent, margin: 0
    });
    // 右上：immutable
    card(s, 5.35, 1.15, 4.05, 1.4, C.primary);
    s.addText("immutable: true（省控制面压力）", {
      x: 5.6, y: 1.25, w: 3.65, h: 0.32,
      fontSize: 12.5, fontFace: FONT.SANS, bold: true, color: C.primary, margin: 0
    });
    s.addText("设为 true 后禁止修改（只能删建，不可改回 false）；kubelet 不再轮询 Watch 变更 → 千节点集群大幅降低 kube-apiserver CPU 与网络压力。", {
      x: 5.6, y: 1.62, w: 3.65, h: 0.82,
      fontSize: 10, fontFace: FONT.SANS, color: C.textDark, margin: 0, lineSpacingMultiple: 1.22
    });
    // 右下：Reloader
    card(s, 5.35, 2.7, 4.05, 1.4, C.accent);
    s.addText("Stakater Reloader（自动滚动）", {
      x: 5.6, y: 2.8, w: 3.65, h: 0.32,
      fontSize: 12.5, fontFace: FONT.SANS, bold: true, color: C.accent, margin: 0
    });
    s.addText("自动 Watch 关联 ConfigMap / Secret 的哈希变化 → 触发 Deployment 零中断滚动更新，彻底补齐 env 与 subPath 不能热更新的短板。", {
      x: 5.6, y: 3.16, w: 3.65, h: 0.58,
      fontSize: 10, fontFace: FONT.SANS, color: C.textDark, margin: 0, lineSpacingMultiple: 1.22
    });
    s.addText("reloader.stakater.com/auto: \"true\"", {
      x: 5.6, y: 3.76, w: 3.65, h: 0.24,
      fontSize: 9.8, fontFace: FONT.MONO, color: C.primary, margin: 0
    });
    warnBar(s, "生产组合：目录卷挂载（热更新）+ 稳定配置 immutable: true（省轮询）+ env/subPath 配 Reloader 自动滚动。", 4.38);
    slideFooter(s, "第 8 章 配置管理：ConfigMap 与 Secret · Kubernetes v1.38");
  }
};
