// slide-12.js — 新增：In-Place Pod Vertical Scaling（原地垂直扩缩，v1.35 GA）
const { C, FONT, sectionTitle, archBox, arrowRight, arrowDown, codeBlock, card, warnBar, slideFooter } = require("./common");
module.exports = {
  slideConfig: { type: "diagram", index: 12, title: "原地垂直扩缩（v1.35 GA）" },
  createSlide(pres) {
    const s = pres.addSlide();
    sectionTitle(s, "In-Place 原地垂直扩缩", C.bgLight, "v1.35 GA");

    s.addText("无需重启 Pod、不改变 Pod IP、不触发驱逐——直接通过 resize 子资源在线更新容器 CPU / 内存 requests 与 limits（前提：cgroup v2）。", {
      x: 0.6, y: 1.02, w: 8.8, h: 0.36, fontSize: 10.6, fontFace: FONT.SANS, color: C.textDark, margin: 0
    });

    // 状态流转图（archBox + 矢量箭头）
    archBox(s, 0.55, 1.52, 1.72, 0.88, "① resize patch", "提交期望新规格\n--subresource resize", "blue");
    arrowRight(s, 2.31, 1.85, 0.28, "", C.primary);
    archBox(s, 2.63, 1.52, 1.86, 0.88, "② 准入校验", "是否改变 QoS 等级？\n非法 → 422 拒绝", "amber");
    arrowRight(s, 4.53, 1.85, 0.28, "合法", C.accentWarm);
    archBox(s, 4.85, 1.52, 1.98, 0.88, "③ kubelet 评估", "节点剩余容量充足？\n不足→Deferred / Infeasible", "cyan");
    arrowRight(s, 6.87, 1.85, 0.28, "充足", C.accent);
    archBox(s, 7.19, 1.52, 2.26, 0.88, "④ 原地生效", "更新 cgroup 配额\nallocatedResources 对齐", "green");

    // 异常分支提示
    arrowDown(s, 5.73, 2.43, 0.2, "", C.accentWarm);
    s.addText("暂时不足 → PodResizePending (Deferred，保持旧规格等待)；超单机上限 → Infeasible", {
      x: 3.1, y: 2.64, w: 5.8, h: 0.24, fontSize: 8.6, fontFace: FONT.SANS, color: C.accentWarm, bold: true, align: "center", margin: 0
    });

    // 左：resizePolicy YAML
    codeBlock(s, 0.6, 2.98, 4.45, 1.68,
      "# container 级 resizePolicy 控制是否重启\n" +
      "resizePolicy:\n" +
      "- resourceName: cpu\n" +
      "  restartPolicy: NotRequired       # 热生效\n" +
      "- resourceName: memory\n" +
      "  restartPolicy: RestartContainer  # 仅重启该容器\n" +
      "\n" +
      "kubectl patch pod java-svc --subresource resize \\\n" +
      "  --patch '{\"spec\":{\"containers\":[...]}}'", 8.8);

    // 右：硬边界与演进
    card(s, 5.25, 2.98, 4.15, 1.68, C.primary);
    s.addText("硬边界与最新演进", {
      x: 5.5, y: 3.08, w: 3.7, h: 0.28, fontSize: 12, fontFace: FONT.SANS, bold: true, color: C.primary, margin: 0
    });
    s.addText(
      "• 不能改变 QoS 等级（如 Burstable 无法改为 Guaranteed）\n" +
      "• 需节点启用 cgroup v2（containerd / CRI-O 均支持）\n" +
      "• 不支持 Windows Pod 与静态 CPU/Memory Manager\n" +
      "• v1.37 Alpha（KEP #5836）：高优先级 Pod 在 Deferred 期间可抢占同节点低优先级 Pod 腾出扩容空间",
      {
        x: 5.5, y: 3.40, w: 3.7, h: 1.18, fontSize: 9.6, fontFace: FONT.SANS,
        color: C.textDark, margin: 0, lineSpacingMultiple: 1.26
      }
    );

    warnBar(s, "典型收益：长连接网关、JVM 大堆缓存、有状态数据库不再因调规格而断流重建！", 4.78);
    slideFooter(s, "第 7 章 自动扩缩与资源治理 · Kubernetes v1.38");
  }
};
