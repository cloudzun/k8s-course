// slide-14.js — Operator 调和循环全景架构图（archBox + 矢量箭头重绘）
const { C, FONT, SHAPE, sectionTitle, archBox, arrowRight, arrowLeft, arrowDown, card, calloutBar, slideFooter } = require("./common");
module.exports = {
  slideConfig: { type: "diagram", index: 14, title: "Operator 调和循环" },
  createSlide(pres) {
    const s = pres.addSlide();
    sectionTitle(s, "Operator 调和循环（Reconciliation Loop）全景", C.bgWhite, "核心原理");

    // 调和循环虚线外框
    s.addShape(SHAPE.ROUND_RECT, {
      x: 2.88, y: 1.08, w: 6.65, h: 2.52, rectRadius: 0.1,
      fill: { color: "EFF6FF" }, line: { color: "326CE5", width: 1.1, dashType: "dash" },
    });
    s.addText("Operator Pod（controller-runtime / kube-builder 驱动）", {
      x: 3.05, y: 1.14, w: 5.5, h: 0.24,
      fontSize: 9.2, fontFace: FONT.SANS, bold: true, color: "1E3A8A", margin: 0,
    });

    // 左侧：用户与 API Server
    archBox(s, 0.5, 1.48, 1.95, 1.92, "① API Server\n+ etcd", "kubectl apply CR\n（声明 Desired Spec）\n\n支持 List & Watch\n与 /status 子资源", "amber");

    // 箭头：Watch
    arrowRight(s, 2.5, 1.88, 0.5, "Watch", C.accentWarm);

    // 内部上排：Informer -> Event Handler -> WorkQueue
    archBox(s, 3.08, 1.48, 1.82, 0.92, "② Informer", "本地只读缓存\n降低 API 压力", "slate");
    arrowRight(s, 4.95, 1.82, 0.34, "触发", C.primary);
    archBox(s, 5.35, 1.48, 1.82, 0.92, "③ Event Handler", "过滤 Add/Update\n/Delete 事件", "cyan");
    arrowRight(s, 7.22, 1.82, 0.34, "入队", C.cyan);
    archBox(s, 7.62, 1.48, 1.72, 0.92, "④ WorkQueue", "限速去重队列\n仅存 ns/name Key", "blue");

    // 向下进入 Reconcile
    arrowDown(s, 8.38, 2.44, 0.2, "", C.primary);

    // 内部下排：Reconcile 核心幂等函数
    archBox(s, 3.08, 2.66, 6.26, 0.78, "⑤ Reconcile(ctx, req) 幂等调和函数", "读 Desired Spec → 查集群 Live 现状 → 执行最小差异动作（Create/Update/Delete）→ 写回 Status.Conditions", "green");

    // 回写箭头回 API Server
    arrowLeft(s, 2.5, 2.94, 0.5, "Status", C.accent);

    // 下方：成熟度与 CKA 排查命令双卡
    card(s, 0.5, 3.76, 4.45, 0.86, C.primary);
    s.addText("Operator 成熟度（Level 1 → 5）", { x: 0.76, y: 3.84, w: 4.0, h: 0.26, fontSize: 11.2, fontFace: FONT.SANS, bold: true, color: C.primaryDark, margin: 0 });
    s.addText("L1 基础安装 → L2 无缝升级 → L3 备份与灾备\nL4 指标监控与告警 → L5 自动扩缩与自愈（Autopilot）", {
      x: 0.76, y: 4.12, w: 4.0, h: 0.44, fontSize: 9.8, fontFace: FONT.SANS, color: C.textBody, lineSpacingMultiple: 1.25, margin: 0
    });

    card(s, 5.1, 3.76, 4.42, 0.86, C.accentWarm);
    s.addText("CKA 排查四步法（CRD / CR 故障）", { x: 5.36, y: 3.84, w: 3.95, h: 0.26, fontSize: 11.2, fontFace: FONT.SANS, bold: true, color: C.gold, margin: 0 });
    s.addText("kubectl get crd | grep <name>  →  kubectl explain <cr>\nkubectl describe <cr>  →  kubectl logs <operator-pod>", {
      x: 5.36, y: 4.12, w: 3.95, h: 0.44, fontSize: 9.2, fontFace: FONT.MONO, color: C.textDark, lineSpacingMultiple: 1.28, margin: 0
    });

    calloutBar(s, "幂等铁律：Reconcile() 可能因重试/重启被重复调用——任何执行路径必须“跑 1 遍与跑 100 遍结果完全一致”。", 4.76);
    slideFooter(s, "第 23 章 综合实战：WordPress 全流程");
  }
};
