// slide-06.js — Service 底层机制：EndpointSlice + kube-proxy
const { C, SHAPE, FONT, sectionTitle, archBox, arrowRight, arrowDown, card, warnBar, slideFooter } = require("./common");
module.exports = {
  slideConfig: { type: "diagram", index: 6, title: "Service 机制：EndpointSlice 与 kube-proxy" },
  createSlide(pres) {
    const s = pres.addSlide();
    sectionTitle(s, "Service 机制：EndpointSlice 与 kube-proxy", C.bgWhite, "内核态转发");

    // 顶部控制面协作卡片
    card(s, 0.6, 1.06, 4.25, 1.18, C.primary);
    s.addText("① EndpointSlice 控制器（“谁在提供服务”）", {
      x: 0.82, y: 1.14, w: 3.85, h: 0.28,
      fontSize: 10.8, fontFace: FONT.SANS, bold: true, color: C.primaryDark, margin: 0,
    });
    s.addText("Watch selector 与 Pod 状态，仅把标签匹配且 Readiness 就绪的 IP:Port 写入分片对象（v1.21+ 全面替代单一 Endpoints，大幅降低广播开销）。", {
      x: 0.82, y: 1.44, w: 3.85, h: 0.72,
      fontSize: 9.8, fontFace: FONT.SANS, color: C.textBody, margin: 0, lineSpacingMultiple: 1.24,
    });

    card(s, 5.15, 1.06, 4.25, 1.18, C.accent);
    s.addText("② kube-proxy（“规则怎么同步”）", {
      x: 5.37, y: 1.14, w: 3.85, h: 0.28,
      fontSize: 10.8, fontFace: FONT.SANS, bold: true, color: C.accent, margin: 0,
    });
    s.addText("每节点运行，Watch API Server 中 Service 与 EndpointSlice 变更，把转发规则实时写入节点 Linux 内核——它只是“规则同步器”。", {
      x: 5.37, y: 1.44, w: 3.85, h: 0.72,
      fontSize: 9.8, fontFace: FONT.SANS, color: C.textBody, margin: 0, lineSpacingMultiple: 1.24,
    });

    // 数据面转发流程框
    s.addShape(SHAPE.ROUND_RECT, {
      x: 0.6, y: 2.42, w: 8.8, h: 2.2,
      rectRadius: 0.06, fill: { color: C.bgLight }, line: { color: C.border, width: 1 },
    });
    s.addText("数据面真实转发路径：全程在 Linux 内核态完成 DNAT，完全不经过用户态 kube-proxy 进程", {
      x: 0.82, y: 2.5, w: 8.35, h: 0.24,
      fontSize: 10.2, fontFace: FONT.SANS, bold: true, color: C.primaryDark, margin: 0,
    });

    archBox(s, 0.82, 2.86, 1.88, 1.06, "业务 Pod", "发起请求\nhttp://web-svc:80\nDNS → 10.96.0.10", "amber");
    arrowRight(s, 2.75, 3.28, 0.34, "发包", C.primary);
    archBox(s, 3.14, 2.86, 2.04, 1.06, "Linux 内核规则", "iptables / IPVS /\nnftables 匹配\nClusterIP:80", "blue");
    arrowRight(s, 5.23, 3.28, 0.34, "DNAT", C.cyan);
    archBox(s, 5.62, 2.86, 1.82, 1.06, "改写目标 IP", "选定 Ready 后端\n→ 10.244.2.8:80", "cyan");
    arrowRight(s, 7.49, 3.28, 0.3, "直达", C.accent);
    archBox(s, 7.84, 2.86, 1.38, 1.06, "目标 Pod", "处理业务请求\n返回响应", "green");

    // 虚线标注控制面写入
    arrowDown(s, 4.05, 3.98, 0.24, "", C.secondary);
    s.addText("控制面 kube-proxy 仅提前同步规则到内核（不参与数据包转发）", {
      x: 2.0, y: 4.24, w: 6.0, h: 0.28,
      fontSize: 9.6, fontFace: FONT.SANS, color: C.textMid, align: "center", valign: "middle", margin: 0,
    });

    warnBar(s, "高频排障：Service 不通先查 kubectl get endpointslice -l kubernetes.io/service-name=<svc> —— 列表为空 90% 是 selector 或 readinessProbe 异常。", 4.78);
    slideFooter(s, "第 9 章 集群内部网络、Service 与 CoreDNS · v4.0 (K8s v1.38)");
  },
};
