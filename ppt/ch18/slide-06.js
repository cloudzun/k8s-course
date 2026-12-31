// slide-06.js — 维护窗口四步曲（archBox + 矢量箭头重绘）
const { C, FONT, sectionTitle, archBox, arrowRight, card, calloutBar, slideFooter } = require("./common");
module.exports = {
  slideConfig: { type: "flow", index: 6, title: "维护窗口四步曲" },
  createSlide(pres) {
    const s = pres.addSlide();
    sectionTitle(s, "维护窗口四步曲（流程化）", C.bgLight, "实验 12 Lab 3");
    s.addText("先挡新 → 再腾空 → 做维护 → 后恢复，每一步都有明确的验证条件：", {
      x: 0.6, y: 1.05, w: 8.8, h: 0.3,
      fontSize: 12.5, fontFace: FONT.SANS, color: C.textBody, margin: 0
    });

    // 四步矢量流程
    archBox(s, 0.55, 1.5, 1.9, 1.45, "① cordon 隔离", "标记不可调度\n存量 Pod 不受影响\n新 Pod 不再进来", "blue");
    arrowRight(s, 2.51, 2.12, 0.32, "", C.primary);
    archBox(s, 2.89, 1.5, 1.95, 1.45, "② drain 排空", "尊重 PDB 逐个驱逐\n忽略 DaemonSet\n业务优雅迁移", "amber");
    arrowRight(s, 4.9, 2.12, 0.32, "", C.accentWarm);
    archBox(s, 5.28, 1.5, 1.85, 1.45, "③ 执行维护", "内核升级 / 换硬件\n运行时重启\n核对服务恢复", "slate");
    arrowRight(s, 7.19, 2.12, 0.32, "", C.accent);
    archBox(s, 7.57, 1.5, 1.88, 1.45, "④ uncordon 恢复", "解除不可调度标记\n确认节点 Ready\n接受新调度", "green");

    // 核心命令卡片
    card(s, 0.55, 3.22, 8.9, 1.32, C.primary);
    s.addText("标准操作命令与验证点", {
      x: 0.82, y: 3.34, w: 8.4, h: 0.3,
      fontSize: 12.5, fontFace: FONT.SANS, bold: true, color: C.primaryDark, margin: 0
    });
    s.addText(
      "kubectl cordon node2                                        # 验证：STATUS = Ready,SchedulingDisabled\n" +
      "kubectl drain node2 --ignore-daemonsets --delete-emptydir-data  # 验证：业务 Pod 已迁移至其他节点且 Running\n" +
      "kubectl uncordon node2                                      # 验证：STATUS = Ready（无 SchedulingDisabled）",
      {
        x: 0.82, y: 3.7, w: 8.4, h: 0.72,
        fontSize: 9.8, fontFace: FONT.MONO, color: C.textDark, lineSpacingMultiple: 1.32, margin: 0
      }
    );

    calloutBar(s, "业务无感迁移的底层前提：Pod 配有 readinessProbe + 优雅终止（preStop）+ 多副本 + 合理的 PDB。", 4.72);
    slideFooter(s, "第 14 章 · 集群维护与运维");
  }
};
