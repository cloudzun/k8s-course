// slide-02.js — 学习目标
const { C, FONT, sectionTitle, numBadge, slideFooter } = require("./common");
module.exports = {
  slideConfig: { type: "objectives", index: 2, title: "学习目标" },
  createSlide(pres) {
    const s = pres.addSlide();
    sectionTitle(s, "学习目标", C.bgLight, "CKS 域 3 / 域 4");
    const goals = [
      "制定宿主机 OS 减面清单：停用多余服务、清理软件、最小化用户/sudoers、加固 SSH 与 sysctl 基线",
      "使用 ss -tulnp 审计节点监听端口，基于 ufw / iptables 设计不误锁业务与 SSH 的主机防火墙",
      "解释 AppArmor 与 Seccomp 拦截机制，使用 v1.30+ 原生 appArmorProfile 与 seccompProfile 绑定策略",
      "阐明共享内核在多租户下的逃逸风险，完成 gVisor / Kata 选型及 containerd 2.x RuntimeClass 配置",
      "对比 Calico WireGuard、Istio PeerAuthentication STRICT 与 Cilium 透明加密的边界与部署取舍",
      "独立排查 AppArmor / Seccomp 误杀系统调用与 RuntimeClass 未注册引发的 CreateContainerError",
    ];
    goals.forEach((g, i) => {
      const y = 1.24 + i * 0.62;
      numBadge(s, 0.65, y + 0.05, i + 1, i < 2 ? C.primary : i < 4 ? C.cyan : C.accent);
      s.addText(g, {
        x: 1.25, y, w: 8.15, h: 0.52,
        fontSize: 12.2, fontFace: FONT.SANS,
        color: C.textDark, valign: "middle", margin: 0, lineSpacingMultiple: 1.18,
      });
    });
    slideFooter(s, "第 15 章 操作系统、内核加固与微服务隔离 · Kubernetes v1.38");
  },
};
