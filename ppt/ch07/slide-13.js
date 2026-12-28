// slide-13.js — 新增：Pod-level Resources（Pod 级共享资源预算，v1.38 GA）
const { C, SHAPE, FONT, sectionTitle, archBox, codeBlock, card, warnBar, slideFooter } = require("./common");
module.exports = {
  slideConfig: { type: "content", index: 13, title: "Pod-level 资源预算（v1.38 GA）" },
  createSlide(pres) {
    const s = pres.addSlide();
    sectionTitle(s, "Pod-level 资源预算与共享池", C.bgWhite, "v1.38 GA");

    s.addText("痛点：主容器 + Envoy + 日志边车必须逐个精算切分，容易出现“主容器 OOM、边车却闲置 300Mi”的资源碎片。v1.38 将 spec.resources 与 Pod 级原地扩缩同步推进至 GA！", {
      x: 0.6, y: 1.02, w: 8.8, h: 0.42, fontSize: 10.4, fontFace: FONT.SANS, color: C.textDark, margin: 0
    });

    // 左：Pod 共享资源池可视化
    s.addShape(SHAPE.ROUND_RECT, { x: 0.6, y: 1.56, w: 4.15, h: 3.08, rectRadius: 0.08, fill: { color: "EFF6FF" }, line: { color: C.primary, width: 1.5 } });
    s.addText("Pod 共享资源池  spec.resources\nrequests: 1 CPU / 1Gi  |  limits: 2 CPU / 2Gi", {
      x: 0.72, y: 1.66, w: 3.9, h: 0.46, fontSize: 9.8, fontFace: FONT.SANS, bold: true, color: C.primaryDark, align: "center", margin: 0
    });
    archBox(s, 0.82, 2.26, 3.7, 0.74, "主业务容器  order-api", "未单设 limits → 直接弹性使用共享池\n突发时可借用边车空闲额度", "green");
    archBox(s, 0.82, 3.12, 1.78, 0.74, "Envoy Sidecar", "共享 Pod cgroup\n上限，告别碎片", "cyan");
    archBox(s, 2.74, 3.12, 1.78, 0.74, "fluent-bit", "requests: 64Mi\n仅保底关键内存", "amber");
    s.addText("调度器与 QoS 等级直接基于 Pod 级 spec.resources 计算\nkubelet 将总上限设在该 Pod 的共享 cgroup 节点上", {
      x: 0.76, y: 4.0, w: 3.82, h: 0.5, fontSize: 8.8, fontFace: FONT.SANS, color: C.textBody, align: "center", margin: 0, lineSpacingMultiple: 1.25
    });

    // 右上：YAML 示例
    codeBlock(s, 4.95, 1.56, 4.45, 1.88,
      "apiVersion: v1\n" +
      "kind: Pod\n" +
      "metadata:\n" +
      "  name: order-api\n" +
      "spec:\n" +
      "  resources:               # Pod 级总共享预算（GA）\n" +
      "    requests: { cpu: \"1\", memory: \"1Gi\" }\n" +
      "    limits:   { cpu: \"2\", memory: \"2Gi\" }\n" +
      "  containers:\n" +
      "  - name: api              # 继承共享池\n" +
      "  - name: log-shipper\n" +
      "    resources: { requests: { memory: \"64Mi\" } }", 8.6);

    // 右下：v1.38 升级避坑
    card(s, 4.95, 3.58, 4.45, 1.06, C.danger);
    s.addText("v1.38 准入校验收紧（升级必查！）", {
      x: 5.2, y: 3.66, w: 4.0, h: 0.24, fontSize: 10.5, fontFace: FONT.SANS, bold: true, color: C.danger, margin: 0
    });
    s.addText(
      "① Init 容器 limits 高于 Pod 级 limits 会被准入拒绝（滚动更新才暴露！）\n" +
      "② LimitRange 已支持校验 Pod 级 hugepages；修复 Quota 跳过容器检查漏洞\n" +
      "③ 已设置 Pod 级资源字段不可置空；清理旧锁定门控再升级 kubelet",
      {
        x: 5.2, y: 3.92, w: 4.0, h: 0.66, fontSize: 8.6, fontFace: FONT.SANS,
        color: C.textDark, margin: 0, lineSpacingMultiple: 1.2
      }
    );

    warnBar(s, "升级提示：v1.38 已移除旧版 InPlacePodVerticalScaling 与 PodLevelResources 特性门控，残留配置会导致 kubelet 启动失败！", 4.78);
    slideFooter(s, "第 7 章 自动扩缩与资源治理 · Kubernetes v1.38");
  }
};
