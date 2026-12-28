// slide-15.js — kubeadm init 七步流程图（archBox + 矢量箭头蛇形流程重绘）
const { C, FONT, sectionTitle, archBox, arrowRight, arrowLeft, arrowDown, calloutBar } = require("./common");
module.exports = {
  slideConfig: { type: "process", index: 16, title: "kubeadm init 七步" },
  createSlide(pres) {
    const s = pres.addSlide();
    s.background = { color: C.bgLight };
    sectionTitle(s, "kubeadm init（v1beta4）七步流程", C.bgLight, "控制面初始化");

    // 上排 ① → ② → ③ → ④
    archBox(s, 0.55, 1.18, 1.98, 1.28, "① Preflight 预检", "检查 swap / cgroup v2\n内核模块 / CRI socket\n端口占用与主机名", "slate");
    arrowRight(s, 2.57, 1.71, 0.26, "", C.primary);

    archBox(s, 2.87, 1.18, 1.98, 1.28, "② 生成 PKI 证书", "CA 根证书 + 组件证书\n双向 TLS 互信基础\n默认有效期 1 年", "blue");
    arrowRight(s, 4.89, 1.71, 0.26, "", C.primary);

    archBox(s, 5.19, 1.18, 1.98, 1.28, "③ 生成 kubeconfig", "admin.conf / controller\nscheduler / kubelet\n访问 API Server 凭证", "blue");
    arrowRight(s, 7.21, 1.71, 0.26, "", C.primary);

    archBox(s, 7.51, 1.18, 1.94, 1.28, "④ 写入静态 Pod", "/etc/kubernetes/manifests/\napiserver · etcd · scheduler\ncontroller-manager", "cyan");

    // 向下折返箭头 ④ → ⑤（标签放箭头左侧，杜绝右侧越界）
    arrowDown(s, 8.37, 2.52, 0.36, "", C.cyan);
    s.addText("kubelet 监测", {
      x: 7.02, y: 2.54, w: 1.28, h: 0.32,
      fontSize: 9, fontFace: FONT.SANS, bold: true,
      color: C.cyan, align: "right", valign: "middle", margin: 0,
    });

    // 下排 ⑦ ← ⑥ ← ⑤
    archBox(s, 6.75, 2.94, 2.7, 1.28, "⑤ 拉起控制面并探活", "kubelet 调 containerd 2.2\n启动控制面静态 Pod\n等待 apiserver 健康就绪", "green");
    arrowLeft(s, 6.32, 3.47, 0.37, "就绪后", C.accent);

    archBox(s, 3.58, 2.94, 2.68, 1.28, "⑥ 部署默认附加组件", "CoreDNS · kube-proxy\n写入节点 RBAC 与污点\n（NoSchedule 保护控制面）", "green");
    arrowLeft(s, 3.15, 3.47, 0.37, "完成后", C.accentWarm);

    archBox(s, 0.55, 2.94, 2.54, 1.28, "⑦ 输出 join 命令", "Bootstrap Token（24h）\n+ CA 证书 SHA256 Hash\nWorker 安全入场券", "amber");

    s.addText("提示：② PKI 证书与 ④ 静态 Pod 清单是承上启下的核心——证书构建零信任安全边界，静态 Pod 清单让控制面脱离 API Server 自我引导。", {
      x: 0.6, y: 4.34, w: 8.8, h: 0.34,
      fontSize: 10.6, fontFace: FONT.SANS, color: C.textMid, align: "center", valign: "middle", margin: 0,
    });

    calloutBar(s, "排障口诀：卡在 wait-control-plane 时先查 crictl ps 与 journalctl -u kubelet，切勿急着 kubeadm reset！", 4.78);
  }
};
