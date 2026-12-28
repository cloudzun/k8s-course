// slide-08.js — 环境前置条件（含 cgroup v2 强校验）
const { C, FONT, sectionTitle, card, calloutBar } = require("./common");
module.exports = {
  slideConfig: { type: "content", index: 8, title: "环境前置条件" },
  createSlide(pres) {
    const s = pres.addSlide();
    s.background = { color: C.bgWhite };
    sectionTitle(s, "环境前置条件：每项的“为什么”", C.bgWhite, "v1.38 基线");
    const items = [
      { k: "关闭 swap（交换分区）", v: "kubelet 用 cgroup 精确限制 Pod 内存，swap 让“内存超限”不可控——预检直接拒绝" },
      { k: "确认启用 cgroup v2", v: "v1.38 以 cgroup v2 为基线；执行 stat -fc %T /sys/fs/cgroup/ 必须输出 cgroup2fs" },
      { k: "内核模块 overlay", v: "容器镜像分层文件系统（OverlayFS）的底层支撑——没有它 containerd 无法挂载快照" },
      { k: "内核模块 br_netfilter", v: "让经过网桥的流量也能被 iptables 处理——CNI 的 NetworkPolicy（第 9 章）依赖它" },
      { k: "ip_forward=1", v: "节点内核数据包转发——跨节点 Pod 通信与 Service 转发的必经之路" },
      { k: "主机名与 hosts 解析", v: "kubeadm 用主机名标识节点，各节点须可互相解析（否则证书与注册均会失败）" },
    ];
    items.forEach((it, i) => {
      const y = 1.15 + i * 0.56;
      card(s, 0.6, y, 8.8, 0.48, i % 2 ? C.accent : C.primary);
      s.addText(it.k, {
        x: 0.85, y, w: 2.55, h: 0.48,
        fontSize: 11.5, fontFace: FONT.SANS, bold: true, color: C.primary, valign: "middle", margin: 0
      });
      s.addText(it.v, {
        x: 3.48, y, w: 5.75, h: 0.48,
        fontSize: 10.8, fontFace: FONT.SANS, color: C.textDark, valign: "middle", margin: 0
      });
    });
    calloutBar(s, "kubeadm preflight 会在 init 时逐项体检——缺什么明确报什么；理解每项底层原因，排障比死背命令快十倍。", 4.78);
  }
};
