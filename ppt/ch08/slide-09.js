// slide-09.js — 新增：ConfigMap ..data 原子软链热更新 vs subPath 失效机理图
const { C, SHAPE, FONT, sectionTitle, archBox, arrowRight, arrowDown, calloutBar, slideFooter } = require("./common");
module.exports = {
  slideConfig: { type: "diagram", index: 9, title: "..data 原子软链热更新 vs subPath 避坑" },
  createSlide(pres) {
    const s = pres.addSlide();
    sectionTitle(s, "..data 原子软链热更新 vs subPath 避坑", C.bgLight, "底层原理图");

    // ── 上半区：正常目录挂载（零撕裂原子切换）──
    s.addShape(SHAPE.ROUND_RECT, { x: 0.55, y: 1.06, w: 8.9, h: 1.82, rectRadius: 0.08, fill: { color: "ECFDF5" }, line: { color: C.accent, width: 1.1 } });
    s.addText("✓ 正确方式：挂载整个目录（如 /etc/app/）→ 零撕裂原子热更新", {
      x: 0.72, y: 1.12, w: 8.5, h: 0.28, fontSize: 10.8, fontFace: FONT.SANS, bold: true, color: "065F46", margin: 0
    });
    archBox(s, 0.72, 1.48, 1.88, 1.0, "① 新建时间戳目录", "..2026_12_28_04_15\n一次性写入全部新文件", "blue");
    arrowRight(s, 2.64, 1.87, 0.34, "建软链", C.primary);
    archBox(s, 3.02, 1.48, 1.88, 1.0, "② 临时软链", "..data_tmp → 新目录\n不影响线上读取", "cyan");
    arrowRight(s, 4.94, 1.87, 0.34, "原子替换", C.accent);
    archBox(s, 5.32, 1.48, 1.98, 1.0, "③ rename(2) 切换", "..data → ..data_tmp\n全部键同时变新（零撕裂）", "green");
    arrowRight(s, 7.34, 1.87, 0.34, "清理旧版", C.accent);
    archBox(s, 7.72, 1.48, 1.56, 1.0, "④ 应用重读", "app.conf → ..data/\n需 inotify/SIGHUP", "green");
    s.addText("同步延迟 ≈ kubelet --sync-frequency（默认 1 分钟）+ 缓存 TTL；任何时刻读到的要么全是旧配置、要么全是新配置。", {
      x: 0.75, y: 2.55, w: 8.5, h: 0.26, fontSize: 8.8, fontFace: FONT.SANS, color: "065F46", align: "center", margin: 0
    });

    // ── 下半区：subPath 单文件挂载（经典头号坑）──
    s.addShape(SHAPE.ROUND_RECT, { x: 0.55, y: 3.02, w: 8.9, h: 1.62, rectRadius: 0.08, fill: { color: "FEF2F2" }, line: { color: C.danger, width: 1.1 } });
    s.addText("✗ 头号坑：subPath 单文件挂载（/etc/nginx/nginx.conf）→ 彻底丧失热更新", {
      x: 0.72, y: 3.08, w: 8.5, h: 0.28, fontSize: 10.8, fontFace: FONT.SANS, bold: true, color: "991B1B", margin: 0
    });
    archBox(s, 0.72, 3.44, 2.6, 0.88, "容器启动瞬间（t=0）", "bind-mount 当时 ..data/nginx.conf\n解析出的【旧目录具体文件 inode】", "slate");
    arrowRight(s, 3.38, 3.77, 0.38, "CM 更新", C.danger);
    archBox(s, 3.82, 3.44, 2.45, 0.88, "kubelet 切换 ..data", "宿主机 ..data 已指向新目录\n（新 inode 内容已更新）", "amber");
    arrowRight(s, 6.33, 3.77, 0.38, "绕过软链", C.danger);
    archBox(s, 6.77, 3.44, 2.51, 0.88, "容器内挂载点", "仍死死绑在旧 inode 上！\n永远不更新，除非重建 Pod", "red");
    s.addText("规避方案：① 挂载独立子目录（如 /etc/nginx/conf.d/）；② 必须用 subPath 时搭配 Stakater Reloader 自动滚动重启。", {
      x: 0.75, y: 4.35, w: 8.5, h: 0.24, fontSize: 8.8, fontFace: FONT.SANS, color: "991B1B", align: "center", margin: 0
    });

    calloutBar(s, "一句话：目录挂载跟 ..data 软链走（原子热更新）；subPath 锁死启动时旧 inode（永不更新）！", 4.78);
    slideFooter(s, "第 8 章 配置管理：ConfigMap 与 Secret · Kubernetes v1.38");
  }
};
