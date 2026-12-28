// slide-19.js — 优雅终止双链路并发流程（EndpointSlice 摘流 + preStop 排空）
const { C, SHAPE, FONT, sectionTitle, archBox, arrowRight, arrowDown, pillTag, calloutBar } = require("./common");
module.exports = {
  slideConfig: { type: "process", index: 20, title: "钩子与优雅终止" },
  createSlide(pres) {
    const s = pres.addSlide();
    s.background = { color: C.bgWhite };
    sectionTitle(s, "优雅终止与“零停机”异步摘流竞态", C.bgWhite, "生产高频坑");

    // 起点：delete pod / 滚动更新
    archBox(s, 0.55, 2.02, 1.48, 1.05, "触发终止", "delete Pod\n或滚动更新\n标记 Terminating", "amber");
    arrowRight(s, 2.06, 1.56, 0.28, "", C.cyan);
    arrowRight(s, 2.06, 3.02, 0.28, "", C.primary);

    // 链路 A：网络面异步摘流
    s.addShape(SHAPE.ROUND_RECT, {
      x: 2.38, y: 1.06, w: 7.07, h: 1.24,
      rectRadius: 0.08, fill: { color: "ECFEFF" }, line: { color: C.cyan, width: 1 },
    });
    pillTag(s, 2.52, 1.16, 2.8, "链路 A：控制面 / 网络面异步摘流", C.bgWhite, C.cyan);
    archBox(s, 2.52, 1.52, 2.05, 0.66, "EndpointSlice 摘除", "标记 Serving=false", "cyan");
    arrowRight(s, 4.61, 1.74, 0.3, "", C.cyan);
    archBox(s, 4.95, 1.52, 2.1, 0.66, "kube-proxy / 网关同步", "刷新 iptables / IPVS", "cyan");
    arrowRight(s, 7.09, 1.74, 0.3, "", C.accent);
    archBox(s, 7.43, 1.52, 1.88, 0.66, "新流量停止进入", "耗时数百毫秒~数秒", "green");

    // 链路 B：容器面优雅退出
    s.addShape(SHAPE.ROUND_RECT, {
      x: 2.38, y: 2.48, w: 7.07, h: 1.56,
      rectRadius: 0.08, fill: { color: C.bgLight }, line: { color: C.primary, width: 1 },
    });
    pillTag(s, 2.52, 2.58, 3.1, "链路 B：kubelet 容器面终止流程", C.bgBlue, C.primary);
    archBox(s, 2.52, 2.94, 1.62, 0.94, "① preStop 钩子", "阻塞执行\nsleep 5~10s\n等待链路 A 收敛", "blue");
    arrowRight(s, 4.18, 3.3, 0.22, "", C.primary);
    archBox(s, 4.44, 2.94, 1.52, 0.94, "② SIGTERM", "通知主进程\n停止接新请求\n排空存量连接", "blue");
    arrowRight(s, 6.0, 3.3, 0.22, "", C.accentWarm);
    archBox(s, 6.26, 2.94, 1.48, 0.94, "③ 宽限期 / 强杀", "默认 30s\n超时发 SIGKILL\n强制回收兜底", "red");
    arrowRight(s, 7.78, 3.3, 0.22, "", C.accent);
    archBox(s, 8.04, 2.94, 1.28, 0.94, "④ 停 Sidecar", "原生 Sidecar\n逆序最后退出\n护航日志/流量", "green");

    // 说明行：竞态提醒
    s.addText("并发竞态：若无 preStop sleep，链路 B 可能先发 SIGTERM 关端口，而链路 A 的规则尚未刷新完 → 在途请求打到关闭端口报 502！", {
      x: 0.55, y: 4.18, w: 8.9, h: 0.44,
      fontSize: 10.6, fontFace: FONT.SANS, bold: true, color: C.danger, align: "center", valign: "middle", margin: 0,
    });

    calloutBar(s, "最佳实践：配置 preStop sleep 8s，且设 terminationGracePeriodSeconds ≥ preStop耗时 + 排空耗时 + 余量（如 45~80s）。", 4.78);
  }
};
