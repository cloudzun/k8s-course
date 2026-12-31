// slide-10.js — 容器层排障利器：kubectl debug 临时容器与 crictl
const { C, FONT, sectionTitle, archBox, codeBlock, warnBar, slideFooter } = require("./common");
module.exports = {
  slideConfig: { type: "code", index: 10, title: "kubectl debug 与 crictl" },
  createSlide(pres) {
    const s = pres.addSlide();
    sectionTitle(s, "排障利器：kubectl debug 三路径与 crictl", C.bgLight, "临时容器实战");
    s.addText("Distroless / 精简镜像里没有 sh / curl / dig 怎么办？无需 SSH 上宿主机，用 kubectl debug 零侵入排障：", {
      x: 0.55, y: 1.04, w: 8.9, h: 0.3,
      fontSize: 11.6, fontFace: FONT.SANS, color: C.textBody, margin: 0
    });

    // 三种官方路径卡片
    archBox(s, 0.55, 1.42, 2.8, 1.18, "路径 ① 临时容器", "向运行中 Pod 注入调试容器\n--target 共享 PID/网络空间\n无需重启原 Pod，排完即弃", "blue");
    archBox(s, 3.6, 1.42, 2.8, 1.18, "路径 ② 副本调试", "原 Pod CrashLoop 进不去时\n--copy-to 复制一份并换镜像\n或覆盖 command 安全排查", "cyan");
    archBox(s, 6.65, 1.42, 2.8, 1.18, "路径 ③ 节点调试", "替代 SSH 登录宿主机节点\n挂载根文件系统至 /host\nchroot /host 查 systemd", "green");

    codeBlock(s, 0.55, 2.74, 8.9, 1.24,
      "# ① 临时容器（Ephemeral Container，v1.25+ 稳定 GA；netshoot 含 curl/dig/tcpdump/ss）\n" +
      "kubectl debug -it <pod> --image=nicolaka/netshoot --target=<container> -- sh\n" +
      "# ② 副本调试（不影响线上 Pod）\n" +
      "kubectl debug <pod> -it --copy-to=debug-pod --image=busybox -- sh\n" +
      "# ③ 节点调试（进入后执行 chroot /host）\n" +
      "kubectl debug node/<node> -it --image=ubuntu",
      9.2
    );

    codeBlock(s, 0.55, 4.08, 8.9, 0.56,
      "# 节点容器运行时排障 crictl（替代旧 docker 命令，控制面失联时必备）\n" +
      "crictl ps -a  |  crictl logs <cid>  |  crictl inspect <cid>  |  crictl images",
      9.2
    );

    warnBar(s, "决策逻辑：有 shell → kubectl exec；精简镜像无工具 → kubectl debug 临时容器；查控制面失联 → crictl。", 4.78);
    slideFooter(s, "第 16 章 · 故障排查与可靠性");
  }
};
