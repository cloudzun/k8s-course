// slide-17.js — 三探针协作流程与参数（archBox + 矢量箭头重绘）
const { C, FONT, sectionTitle, archBox, arrowRight, card, calloutBar } = require("./common");
module.exports = {
  slideConfig: { type: "diagram", index: 18, title: "探针配合流程与参数" },
  createSlide(pres) {
    const s = pres.addSlide();
    s.background = { color: C.bgWhite };
    sectionTitle(s, "三探针协作流程与参数速查", C.bgWhite, "健康检查");

    archBox(s, 0.55, 1.24, 1.72, 1.18, "容器启动", "PID 1 拉起\n开始加载依赖\n与预热缓存", "slate");
    arrowRight(s, 2.31, 1.72, 0.3, "", C.primary);

    archBox(s, 2.65, 1.24, 2.0, 1.18, "startupProbe", "慢启动保护门禁\n未通过前屏蔽另外\n两个探针（防误杀）", "amber");
    arrowRight(s, 4.69, 1.72, 0.3, "通过", C.accent);

    archBox(s, 5.03, 1.24, 2.05, 1.18, "readinessProbe", "就绪门禁：能接流量？\n失败 → 从 EndpointSlice\n摘除 IP（不重启！）", "green");
    arrowRight(s, 7.12, 1.72, 0.3, "并行", C.cyan);

    archBox(s, 7.46, 1.24, 1.99, 1.18, "livenessProbe", "存活检查：还活着？\n失败 → kubelet 重启\n回到启动起点自愈", "red");

    // 关键语义条
    s.addText("▸ 关键区别：readiness 失败只摘流量（防下游瞬时抖动雪崩）  |  liveness 失败才触发重启自愈（回到 startup 重新走流程）", {
      x: 0.55, y: 2.58, w: 8.9, h: 0.34,
      fontSize: 10.6, fontFace: FONT.SANS, bold: true, color: C.primary, align: "center", valign: "middle", margin: 0,
    });

    card(s, 0.55, 3.06, 8.9, 1.54, C.primary);
    s.addText("五大核心参数速查（生产避坑）", {
      x: 0.82, y: 3.16, w: 5.0, h: 0.3,
      fontSize: 12.5, fontFace: FONT.SANS, bold: true, color: C.primary, margin: 0,
    });
    const params = [
      "initialDelaySeconds   启动后等待多久首次探测（有 startupProbe 时可设小或省略）",
      "periodSeconds         探测间隔时间（默认 10s）  ·  timeoutSeconds   单次超时（默认 1s）",
      "failureThreshold      连续失败几次判定失败（默认 3；startupProbe 常设 30 保护慢启动）",
      "successThreshold      连续成功几次判定恢复（liveness / startup 必须为 1）",
    ];
    params.forEach((p, i) => {
      s.addText(p, {
        x: 0.82, y: 3.52 + i * 0.26, w: 8.4, h: 0.24,
        fontSize: 10.2, fontFace: FONT.MONO, color: C.textDark, valign: "middle", margin: 0,
      });
    });

    calloutBar(s, "生产铁律：切勿把外部 DB 连通性放进 livenessProbe——否则 DB 抖动会触发全量业务 Pod 连锁重启雪崩！", 4.78);
  }
};
