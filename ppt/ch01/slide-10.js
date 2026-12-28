// slide-10.js — OCI 标准与容器运行时完整调用链（archBox + 矢量箭头重绘）
const { C, FONT, sectionTitle, archBox, arrowRight, card, calloutBar, pillTag } = require("./common");
module.exports = {
  slideConfig: { type: "concept", index: 10, title: "OCI 标准与运行时调用链" },
  createSlide(pres) {
    const s = pres.addSlide();
    s.background = { color: C.bgLight };
    sectionTitle(s, "OCI 标准与容器运行时完整调用链", C.bgLight, "containerd 2.2");

    // 顶部两张 OCI 规范卡片（紧凑）
    card(s, 0.6, 1.08, 4.25, 0.98, C.primary);
    s.addText("OCI Image Spec（镜像规范）", {
      x: 0.84, y: 1.18, w: 3.8, h: 0.28,
      fontSize: 12.5, fontFace: FONT.SANS, bold: true, color: C.primary, margin: 0,
    });
    s.addText("统一分层包 / config / manifest 格式——Docker、Podman、Buildah 构建的镜像通用", {
      x: 0.84, y: 1.48, w: 3.85, h: 0.48,
      fontSize: 10.2, fontFace: FONT.SANS, color: C.textBody, lineSpacingMultiple: 1.25, margin: 0,
    });

    card(s, 5.15, 1.08, 4.25, 0.98, C.accent);
    s.addText("OCI Runtime Spec（运行时规范）", {
      x: 5.39, y: 1.18, w: 3.8, h: 0.28,
      fontSize: 12.5, fontFace: FONT.SANS, bold: true, color: C.accent, margin: 0,
    });
    s.addText("统一容器生命周期行为、Namespaces、cgroups v2 与钩子——runc / crun / Kata 互通", {
      x: 5.39, y: 1.48, w: 3.85, h: 0.48,
      fontSize: 10.2, fontFace: FONT.SANS, color: C.textBody, lineSpacingMultiple: 1.25, margin: 0,
    });

    // 中部：完整调用链 archBox + arrowRight
    pillTag(s, 0.6, 2.24, 3.6, "K8s v1.38 启动一个容器的完整调用链", C.bgBlue, C.primary);

    archBox(s, 0.55, 2.74, 1.5, 1.18, "kubelet", "节点代理\n发起沙箱与容器\n创建请求", "amber");
    arrowRight(s, 2.09, 3.22, 0.3, "CRI", C.primary);

    archBox(s, 2.43, 2.74, 1.65, 1.18, "containerd 2.2", "高层运行时\n管理镜像 / 快照\n(overlayfs)", "blue");
    arrowRight(s, 4.12, 3.22, 0.3, "ttrpc", C.cyan);

    archBox(s, 4.46, 2.74, 1.55, 1.18, "shim v2", "每 Pod 独立守护\n解耦重启，托管\nstdio 与退出码", "cyan");
    arrowRight(s, 6.05, 3.22, 0.3, "OCI", C.accent);

    archBox(s, 6.39, 2.74, 1.25, 1.18, "runc", "低层运行时\n配置 NS/cgroups\n启动即退出", "green");
    arrowRight(s, 7.68, 3.22, 0.3, "系统调用", C.secondary);

    archBox(s, 8.02, 2.74, 1.43, 1.18, "Linux 内核", "clone / pivot_root\n写入 cgroup v2\n运行 PID 1", "slate");

    // 下方补充说明条
    s.addText("提示：kubelet 仅通过 CRI（gRPC）对接高层运行时，不直接调用 runc；crictl 排查的正是 kubelet → containerd 这一层。", {
      x: 0.6, y: 4.08, w: 8.8, h: 0.38,
      fontSize: 11, fontFace: FONT.SANS, color: C.textMid, align: "center", valign: "middle", margin: 0,
    });

    calloutBar(s, "标准解耦红利：Kubernetes v1.24+ 移除 dockershim 后改用 containerd 2.2，但你用 Docker 构建的 OCI 镜像依然无缝运行。", 4.76);
  }
};
