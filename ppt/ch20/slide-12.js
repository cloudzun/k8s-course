// slide-12.js — Node NotReady（含 DiskPressure 微案例）与存储层故障
const { C, FONT, sectionTitle, card, codeBlock, warnBar, slideFooter } = require("./common");
module.exports = {
  slideConfig: { type: "mixed", index: 12, title: "Node NotReady 与存储层故障" },
  createSlide(pres) {
    const s = pres.addSlide();
    sectionTitle(s, "Node NotReady 与存储层挂载故障", C.bgLight, "底层定位");

    // 左卡：Node NotReady
    card(s, 0.55, 1.15, 4.35, 2.58, C.primary);
    s.addText("节点层：Node NotReady 排查", {
      x: 0.8, y: 1.28, w: 3.9, h: 0.3,
      fontSize: 12.8, fontFace: FONT.SANS, bold: true, color: C.primaryDark, margin: 0
    });
    codeBlock(s, 0.8, 1.64, 3.85, 1.25,
      "kubectl describe node <node>  # 看 Conditions\n" +
      "# 进节点 debug node 或 SSH：\n" +
      "systemctl status kubelet\n" +
      "journalctl -u kubelet -n 80\n" +
      "df -h && free -m              # 查磁盘/内存压力",
      8.8
    );
    s.addText("微案例：容器日志暴涨写满 /var/lib → 触发 DiskPressure 污点，节点连环驱逐所有 Pod！修复：清理大日志 + 配日志轮转。", {
      x: 0.8, y: 2.98, w: 3.85, h: 0.65,
      fontSize: 9.8, fontFace: FONT.SANS, color: C.danger, lineSpacingMultiple: 1.25, margin: 0
    });

    // 右卡：存储层
    card(s, 5.1, 1.15, 4.35, 2.58, C.accentWarm);
    s.addText("存储层：PVC Pending / FailedMount", {
      x: 5.35, y: 1.28, w: 3.9, h: 0.3,
      fontSize: 12.8, fontFace: FONT.SANS, bold: true, color: C.accentWarm, margin: 0
    });
    codeBlock(s, 5.35, 1.64, 3.85, 1.25,
      "kubectl get pvc -A            # Pending 还是 Bound？\n" +
      "kubectl describe pvc <pvc>    # 看匹配/SC 事件\n" +
      "kubectl get sc                # 默认 StorageClass?\n" +
      "kubectl describe pod <pod>    # 查 FailedMount 报错",
      8.8
    );
    s.addText("常见根因：accessModes 不匹配（RWO 多节点争抢 Multi-Attach）、StorageClass 名称错、存储容量不足或目录权限异常。", {
      x: 5.35, y: 2.98, w: 3.85, h: 0.65,
      fontSize: 9.8, fontFace: FONT.SANS, color: C.textBody, lineSpacingMultiple: 1.25, margin: 0
    });

    // 控制面失联兜底条
    card(s, 0.55, 3.9, 8.9, 0.72, C.slate || C.secondary);
    s.addText("控制面失联兜底（kubectl 彻底连不上时）：直接上主控节点看 crictl ps -a / crictl logs，核对 /etc/kubernetes/manifests/ 静态清单、etcd 健康状态与 6443 端口监听，以及证书过期时间（kubeadm certs check-expiration）。", {
      x: 0.8, y: 3.96, w: 8.4, h: 0.6,
      fontSize: 10.2, fontFace: FONT.SANS, color: C.textDark, valign: "middle", margin: 0
    });

    warnBar(s, "Nodes NotReady 默认 40s 标记未知，等待 300s 驱逐容忍期后 Pod 才会在健康节点重建。", 4.78);
    slideFooter(s, "第 16 章 · 故障排查与可靠性");
  }
};
