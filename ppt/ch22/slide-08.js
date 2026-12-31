// slide-08.js — Operator 调和循环架构图
const { C, SHAPE, FONT, sectionTitle, archBox, arrowRight, arrowDown, calloutBar, slideFooter } = require("./common");
module.exports = {
  slideConfig: { type: "diagram", index: 8, title: "Operator 调和循环架构" },
  createSlide(pres) {
    const s = pres.addSlide();
    sectionTitle(s, "Operator 调和循环架构图", C.bgWhite, "核心架构");

    // 顶部：用户与 API Server
    archBox(s, 0.55, 1.08, 3.3, 0.68, "平台 / 业务人员", "kubectl apply Backup / HTTPRoute CR", "amber");
    arrowRight(s, 3.93, 1.31, 0.62, "提交 CR", C.accentWarm);
    archBox(s, 4.65, 1.08, 4.8, 0.68, "kube-apiserver + etcd", "OpenAPI / CEL 强校验 → 持久化并推送 Watch 事件流", "blue");

    // 下行箭头 Watch
    arrowDown(s, 1.75, 1.82, 0.36, "Watch 长连接", C.primary);

    // Operator 控制器大框
    s.addShape(SHAPE.ROUND_RECT, {
      x: 0.55, y: 2.22, w: 8.9, h: 2.34,
      rectRadius: 0.08, fill: { color: "ECFDF5" }, line: { color: C.accent, width: 1.4 }
    });
    s.addText("Operator 控制器 Pod（Go + controller-runtime / Kubebuilder）", {
      x: 0.75, y: 2.3, w: 5.5, h: 0.26,
      fontSize: 10.2, fontFace: FONT.SANS, bold: true, color: "065F46", margin: 0
    });

    archBox(s, 0.75, 2.66, 1.9, 1.18, "① Informer", "Reflector\nList+Watch 建缓存\n减轻 APIServer 压力", "blue");
    arrowRight(s, 2.7, 3.14, 0.32, "事件", C.primary);
    archBox(s, 3.07, 2.66, 1.55, 1.18, "② Handler", "过滤 Add /\nUpdate / Delete\n事件变化", "cyan");
    arrowRight(s, 4.67, 3.14, 0.32, "Key", C.cyan);
    archBox(s, 5.04, 2.66, 1.65, 1.18, "③ WorkQueue", "限速去重队列\n仅入队\nns/name Key", "amber");
    arrowRight(s, 6.74, 3.14, 0.32, "消费", C.accentWarm);
    archBox(s, 7.11, 2.66, 2.15, 1.18, "④ Reconcile()", "读最新 spec vs 实际\n计算差值并收敛\n回写 /status", "green");

    // 底部回流提示
    s.addShape(SHAPE.ROUND_RECT, {
      x: 5.04, y: 4.02, w: 4.22, h: 0.36,
      rectRadius: 0.05, fill: { color: C.bgWhite }, line: { color: C.accentWarm, width: 1 }
    });
    s.addText("失败 → 写明 status.conditions 并返回 RequeueAfter 指数退避重试", {
      x: 5.14, y: 4.02, w: 4.02, h: 0.36,
      fontSize: 8.9, fontFace: FONT.SANS, bold: true, color: "92400E", align: "center", valign: "middle", margin: 0
    });

    // 右上回写箭头
    s.addShape(SHAPE.RECT, { x: 8.15, y: 1.8, w: 0.06, h: 0.86, fill: { color: C.accent } });
    s.addText("写子资源 /status", {
      x: 6.72, y: 1.86, w: 1.38, h: 0.24,
      fontSize: 8.8, fontFace: FONT.SANS, bold: true, color: C.accent, align: "right", valign: "middle", margin: 0
    });

    calloutBar(s, "口诀：Informer 高效感知加缓存，WorkQueue 去重限速，队列只存 Key 确保每次 Reconcile() 都读到最新快照。", 4.74);
    slideFooter(s, "第 22 章 · 平台扩展与 GitOps 持续交付");
  }
};
