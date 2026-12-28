// slide-24.js — Pod 级 resources（Kubernetes v1.38 GA）共享资源池
const { C, SHAPE, FONT, sectionTitle, archBox, arrowDown, codeBlock, calloutBar, pillTag } = require("./common");
module.exports = {
  slideConfig: { type: "concept", index: 24, title: "Pod 级 resources（v1.38 GA）" },
  createSlide(pres) {
    const s = pres.addSlide();
    s.background = { color: C.bgLight };
    sectionTitle(s, "Pod 级 resources：共享资源池机制", C.bgLight, "v1.38 GA");

    // 左侧：共享资源池示意图（archBox）
    s.addShape(SHAPE.ROUND_RECT, {
      x: 0.55, y: 1.12, w: 4.35, h: 3.46,
      rectRadius: 0.08, fill: { color: C.bgWhite }, line: { color: C.primary, width: 1.4 },
    });
    pillTag(s, 0.72, 1.24, 3.3, "Pod.spec.resources（总预算池）", C.bgBlue, C.primary);
    archBox(s, 0.75, 1.66, 3.95, 0.68, "共享配额池：CPU 2 核 / Mem 2Gi", "requests: 1 CPU, 1Gi  |  limits: 2 CPU, 2Gi", "blue");
    arrowDown(s, 1.68, 2.38, 0.28, "按需弹性取用", C.accent);
    arrowDown(s, 3.55, 2.38, 0.28, "", C.cyan);

    archBox(s, 0.75, 2.7, 1.85, 0.96, "主业务容器", "高峰期可借用\n空闲 CPU / 内存\n无需静态死切", "green");
    archBox(s, 2.85, 2.7, 1.85, 0.96, "原生 Sidecar", "代理/日志容器\n共享同一 Pod 池\n告别 OOM 拍脑袋", "cyan");

    s.addText("✓ 降低碎片浪费：不再被迫给每个 Sidecar 预留冗余 limits\n✓ 仍支持叠加容器级细粒度 limits（受 Pod 总池封顶）\n✓ 配合 In-Place Resize（v1.35 GA）可原地动态调额", {
      x: 0.75, y: 3.8, w: 3.95, h: 0.68,
      fontSize: 9.8, fontFace: FONT.SANS, color: C.textBody, lineSpacingMultiple: 1.32, margin: 0,
    });

    // 右侧：YAML 配置示例
    pillTag(s, 5.1, 1.12, 2.8, "v1.38 GA 标准 YAML 写法", C.bgAccent, C.accent);
    codeBlock(s, 5.1, 1.5, 4.35, 3.08,
`apiVersion: v1
kind: Pod
metadata:
  name: web-pod-budget
spec:
  # Pod 级共享资源预算（v1.38 GA）
  resources:
    requests:
      cpu: "1000m"
      memory: "1Gi"
    limits:
      cpu: "2000m"
      memory: "2Gi"
  initContainers:
  - name: envoy-sidecar
    image: envoyproxy/envoy:v1.32
    restartPolicy: Always
    # 无需再单独硬切小块 limits！
  containers:
  - name: app
    image: myorg/web:v3`, 9.8);

    calloutBar(s, "一句话总结：容器级 resources 解决“单个容器防越界”，Pod 级 resources（v1.38 GA）解决“多容器共享弹性预算”！", 4.78);
  }
};
