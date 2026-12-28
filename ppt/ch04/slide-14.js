// slide-14.js — 原生 Sidecar 容器（initContainers[].restartPolicy: Always，GA）
const { C, FONT, sectionTitle, archBox, arrowRight, codeBlock, calloutBar } = require("./common");
module.exports = {
  slideConfig: { type: "concept", index: 14, title: "原生 Sidecar 容器（GA）" },
  createSlide(pres) {
    const s = pres.addSlide();
    s.background = { color: C.bgWhite };
    sectionTitle(s, "原生 Sidecar 容器：先起、后死、全程护航", C.bgWhite, "v1.33 GA / v1.38");

    // 顶部生命周期矢量流程图
    archBox(s, 0.55, 1.12, 1.65, 0.88, "① 普通 Init", "串行执行\n完成即退出", "slate");
    arrowRight(s, 2.24, 1.45, 0.24, "", C.primary);
    archBox(s, 2.52, 1.12, 1.98, 0.88, "② 原生 Sidecar", "restartPolicy: Always\nstartupProbe 通过后放行", "green");
    arrowRight(s, 4.54, 1.45, 0.24, "", C.accent);
    archBox(s, 4.82, 1.12, 1.72, 0.88, "③ 主业务容器", "正常运行\n代理/日志已就绪", "blue");
    arrowRight(s, 6.58, 1.45, 0.24, "终止", C.accentWarm);
    archBox(s, 6.86, 1.12, 2.59, 0.88, "④ 逆序优雅退出", "主容器先停 → Sidecar 最后停\nJob 场景自动收尾 Completed！", "amber");

    // 左下：YAML 核心示例
    codeBlock(s, 0.55, 2.18, 5.2, 2.4,
`apiVersion: batch/v1
kind: Job
spec:
  template:
    spec:
      restartPolicy: OnFailure
      initContainers:
      - name: proxy-sidecar
        image: envoyproxy/envoy:v1.32
        restartPolicy: Always   # ← 关键：声明为原生 Sidecar
        startupProbe:
          httpGet: { path: /ready, port: 9901 }
      containers:
      - name: batch-worker
        image: myorg/worker:v2`, 9.8);

    // 右下：解决传统 Sidecar 的四大痛点
    const pts = [
      { t: "① 启动竞态彻底根治", d: "主容器启动前代理/密钥已就绪，告别 CrashLoopBackOff", c: C.primary },
      { t: "② Job 正常结束", d: "主容器完成退出后，kubelet 自动优雅终止原生 Sidecar", c: C.accent },
      { t: "③ 关停逆序护航", d: "删除 Pod 时先停主容器，最后停 Sidecar，不丢收尾日志", c: C.cyan },
      { t: "④ 对后续 Init 可见", d: "后续数据库迁移 Init 可直接经 Sidecar 代理访问外网", c: C.accentWarm },
    ];
    pts.forEach((p, i) => {
      const y = 2.18 + i * 0.61;
      s.addShape("roundRect", { x: 5.95, y, w: 3.5, h: 0.54, rectRadius: 0.06, fill: { color: C.bgLight }, line: { color: C.borderLight, width: 0.75 } });
      s.addShape("rect", { x: 5.95, y: y + 0.04, w: 0.06, h: 0.46, fill: { color: p.c } });
      s.addText(p.t + "\n" + p.d, {
        x: 6.12, y: y + 0.04, w: 3.24, h: 0.46,
        fontSize: 9.6, fontFace: FONT.SANS, color: C.textDark, valign: "middle", margin: 0, lineSpacingMultiple: 1.22,
      });
    });

    calloutBar(s, "演进历程：v1.28 Alpha → v1.29 Beta → v1.33 正式 GA（v1.38 默认成熟）｜配套实操：实验 02 Lab 13 原生 Sidecar。", 4.78);
  }
};
