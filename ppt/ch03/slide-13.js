// slide-12.js — 其他运行时与 containerd 2.2 SystemdCgroup 强校验
const { C, FONT, sectionTitle, card, warnBar } = require("./common");
module.exports = {
  slideConfig: { type: "table", index: 13, title: "其他运行时与 SystemdCgroup" },
  createSlide(pres) {
    const s = pres.addSlide();
    s.background = { color: C.bgLight };
    sectionTitle(s, "其他运行时与 SystemdCgroup 强校验", C.bgLight, "containerd 2.2");
    const hdr = { bold: true, color: C.textLight, fill: { color: C.primary }, align: "center", valign: "middle", fontFace: FONT.SANS, fontSize: 11.5 };
    const celA = { fill: { color: C.bgCard }, fontFace: FONT.SANS, fontSize: 10.6, color: C.textDark, valign: "middle" };
    const celB = { fill: { color: C.bgWhite }, fontFace: FONT.SANS, fontSize: 10.6, color: C.textDark, valign: "middle" };
    const mkF = (i) => ({ fill: { color: i % 2 ? C.bgWhite : C.bgCard }, fontFace: FONT.SANS, fontSize: 10.6, color: C.primary, bold: true, valign: "middle" });
    const rows = [
      [{ text: "运行时", options: hdr }, { text: "特点", options: hdr }, { text: "适用场景", options: hdr }],
      [{ text: "containerd 2.2（本课程）", options: mkF(0) }, { text: "轻量、原生 CRI、CNCF 毕业项目", options: celA }, { text: "生产默认首选，绝大多数场景", options: celB }],
      [{ text: "CRI-O", options: mkF(1) }, { text: "专为 Kubernetes 打造、极简架构", options: celB }, { text: "RedHat / OpenShift 生态首选", options: celA }],
      [{ text: "Kata Containers", options: mkF(0) }, { text: "每个 Pod 跑在轻量微虚拟机（硬件隔离）", options: celA }, { text: "多租户、不可信代码安全沙箱", options: celB }],
      [{ text: "gVisor", options: mkF(1) }, { text: "用户态内核拦截系统调用", options: celB }, { text: "强隔离安全敏感负载", options: celA }],
    ];
    s.addTable(rows, {
      fontFace: FONT.SANS,
      x: 0.6, y: 1.15, w: 8.8, colW: [2.45, 3.35, 3.0],
      border: { type: "solid", pt: 0.5, color: C.border },
      rowH: 0.42,
    });
    card(s, 0.6, 3.42, 8.8, 1.18, C.primary);
    s.addText("containerd 2.2 关键配置：config.toml 中 SystemdCgroup = true", {
      x: 0.86, y: 3.52, w: 8.2, h: 0.3,
      fontSize: 12.5, fontFace: FONT.SANS, bold: true, color: C.primary, margin: 0
    });
    s.addText("• Ubuntu 等现代 Linux 由 systemd 接管整棵 cgroup v2 树，kubelet 默认使用 systemd 驱动\n• 若 containerd 保持默认 cgroupfs，双方双头管理冲突 → Pod 内存/CPU 限额（requests/limits）失准甚至崩溃\n• 强校验：确认 SystemdCgroup = true 且 /sys/fs/cgroup/ 文件系统类型为 cgroup2fs（注意 containerd v2 配置段为 v3 schema）", {
      x: 0.86, y: 3.86, w: 8.3, h: 0.66,
      fontSize: 10.2, fontFace: FONT.SANS, color: C.textBody, lineSpacingMultiple: 1.32, margin: 0
    });
    warnBar(s, "安装头号隐蔽坑：漏设 SystemdCgroup = true 时集群看似 Ready，压测时资源限制与 OOM 行为却完全失常！", 4.78);
  }
};
