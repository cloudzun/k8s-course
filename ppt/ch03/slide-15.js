// slide-14.js — kubeadm 安装流程总览（archBox + 矢量箭头重绘）
const { C, FONT, sectionTitle, archBox, arrowRight, card, calloutBar } = require("./common");
module.exports = {
  slideConfig: { type: "diagram", index: 15, title: "kubeadm 安装流程总览" },
  createSlide(pres) {
    const s = pres.addSlide();
    s.background = { color: C.bgWhite };
    sectionTitle(s, "kubeadm 安装流程总览：一条清晰流水线", C.bgWhite, "v1.38");

    archBox(s, 0.55, 1.3, 2.02, 1.55, "阶段一：节点准备\n（全部节点）", "关 swap · cgroup2fs\n内核模块 + sysctl\ncontainerd 2.2\n三件套 1.38.x", "slate");
    arrowRight(s, 2.61, 1.96, 0.28, "就绪", C.primary);

    archBox(s, 2.93, 1.3, 2.02, 1.55, "阶段二：控制面\n（Control Plane）", "kubeadm init\n生成 PKI 与静态 Pod\n拉起 apiserver/etcd\n配置 admin.conf", "blue");
    arrowRight(s, 4.99, 1.96, 0.28, "join", C.cyan);

    archBox(s, 5.31, 1.3, 2.02, 1.55, "阶段三：加入与联网\n（Worker + CNI）", "kubeadm join\n(token + CA hash)\n安装 Calico v3.32+\n分配 Pod 网段", "green");
    arrowRight(s, 7.37, 1.96, 0.28, "验收", C.accent);

    archBox(s, 7.69, 1.3, 1.76, 1.55, "阶段四：四层验收\n（集群就绪）", "节点全部 Ready\n系统 Pod Running\n跨节点调度互通\netcd 首次快照备份", "amber");

    card(s, 0.55, 3.15, 8.9, 1.4, C.primary);
    s.addText("为什么必须严格按这个顺序？", {
      x: 0.82, y: 3.25, w: 4.5, h: 0.3,
      fontSize: 13, fontFace: FONT.SANS, bold: true, color: C.primary, margin: 0,
    });
    const whys = [
      "① 先备好 containerd 2.2 与内核参数，控制面静态 Pod 才有运行时可拉起",
      "② 先初始化控制面，才有 apiserver 地址与 CA hash 供 Worker 注册",
      "③ Worker 加入并装完 CNI（Calico v3.32+）后，节点才会从 NotReady 变为 Ready",
      "④ 验收通过后第一件事：建立 etcd 快照备份（CKA 域 1 高频必考）",
    ];
    whys.forEach((t, i) => {
      s.addText(t, {
        x: 0.82, y: 3.58 + i * 0.23, w: 8.35, h: 0.22,
        fontSize: 10.6, fontFace: FONT.SANS, color: C.textBody, valign: "middle", margin: 0,
      });
    });

    calloutBar(s, "一句话记忆：先准备底座 → 再建控制面 → 后入 Worker 装网络 → 最后四层验收 + etcd 备份。", 4.78);
  }
};
