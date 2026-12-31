// slide-11.js — 网络层：Service / Gateway 502/503 二分排查（archBox + 矢量箭头重绘）
const { C, FONT, sectionTitle, archBox, arrowRight, arrowDown, card, calloutBar, slideFooter } = require("./common");
module.exports = {
  slideConfig: { type: "diagram", index: 11, title: "Service / Gateway 502/503 排查" },
  createSlide(pres) {
    const s = pres.addSlide();
    sectionTitle(s, "网络层故障树：Service / Gateway 502/503 二分排查", C.bgWhite, "实验 10 Lab 4");

    // 5 步二分排查流程（两行）
    archBox(s, 0.55, 1.18, 2.6, 1.18, "① 查 EndpointSlice", "get endpointslice -l ...svc\n列表为空？→ 查 selector\n拼错或 readiness 未过", "amber");
    arrowRight(s, 3.21, 1.66, 0.36, "非空", C.accent);
    archBox(s, 3.63, 1.18, 2.65, 1.18, "② 直连 Pod IP:端口", "curl <PodIP>:<targetPort>\n不通？→ 查监听 0.0.0.0\n与 targetPort 映射一致", "blue");
    arrowRight(s, 6.34, 1.66, 0.36, "返回 200", C.accent);
    archBox(s, 6.76, 1.18, 2.69, 1.18, "③ ClusterIP & CoreDNS", "nslookup svc.ns.svc\n失败？→ 查 CoreDNS\n或 Egress 漏放 53/UDP", "cyan");

    arrowDown(s, 8.0, 2.4, 0.28, "正常", C.primary);

    archBox(s, 5.15, 2.74, 4.3, 1.1, "④ 七层 Gateway API / HTTPRoute", "describe gateway & httproute\n检查 Accepted=True / ResolvedRefs=True / TLS Secret", "blue");
    s.addShape("leftArrow", { x: 4.71, y: 3.18, w: 0.38, h: 0.22, fill: { color: C.primary } });
    archBox(s, 0.55, 2.74, 4.1, 1.1, "⑤ NetworkPolicy & 数据面", "查入站/出站白名单（AND vs OR 语义）\n核对 kube-proxy 与 CNI（calico-node）日志", "red");

    card(s, 0.55, 4.02, 8.9, 0.62, C.primary);
    s.addText("二分法金句：只要直连 <Pod IP>:<targetPort> 返回 200，应用代码即洗脱嫌疑，问题必在 Service / DNS / Gateway / 策略四环节之一。", {
      x: 0.8, y: 4.08, w: 8.4, h: 0.5,
      fontSize: 10.6, fontFace: FONT.SANS, color: C.textDark, valign: "middle", margin: 0
    });

    calloutBar(s, "经典高频坑：Service selector 标签大小写拼错（app=Web vs app=web）→ EndpointSlice 为空 → 503。", 4.76);
    slideFooter(s, "第 16 章 · 故障排查与可靠性");
  }
};
