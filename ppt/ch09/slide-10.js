// slide-10.js — 多端口 Service 与端口命名
const { C, SHAPE, FONT, sectionTitle, card, codeBlock, slideFooter } = require("./common");
module.exports = {
  slideConfig: { type: "code", index: 10, title: "多端口 Service 与端口命名" },
  createSlide(pres) {
    const s = pres.addSlide();
    sectionTitle(s, "多端口 Service 与端口命名", C.bgWhite, "CKAD 考点");
    s.addText("后端 Pod 同时暴露多个端口（如 HTTP 8080 与 Prometheus 指标 9090）时，spec.ports 中每个端口必须显式指定唯一 name，否则 API Server 拒绝创建。", {
      x: 0.6, y: 1.06, w: 8.8, h: 0.44,
      fontSize: 11.4, fontFace: FONT.SANS, color: C.textBody, margin: 0, valign: "middle", lineSpacingMultiple: 1.22,
    });

    codeBlock(s, 0.6, 1.62, 5.2, 2.72, [
      "apiVersion: v1",
      "kind: Service",
      "metadata:",
      "  name: order-api-svc",
      "spec:",
      "  selector:",
      "    app: order-api",
      "  ports:",
      "  - name: http            # 多端口时 name 为必填项",
      "    port: 80              # Service 暴露端口",
      "    targetPort: http-web  # 引用容器 ports[].name",
      "  - name: metrics",
      "    port: 9090",
      "    targetPort: 9090",
    ].join("\n"), 10.2);

    card(s, 6.02, 1.62, 3.38, 2.72, C.primary);
    s.addText("核心字段与解耦实践", {
      x: 6.26, y: 1.74, w: 2.94, h: 0.3,
      fontSize: 11.8, fontFace: FONT.SANS, bold: true, color: C.primaryDark, margin: 0,
    });
    s.addText(
      "• name\n  多端口场景下必填且须唯一\n\n" +
      "• port\n  Service 对内暴露的稳定端口\n\n" +
      "• targetPort\n  后端 Pod 实际监听端口；既可填数字，也可引用容器 ports[].name\n\n" +
      "• nodePort（可选）\n  NodePort 类型下固定 30000–32767",
      {
        x: 6.26, y: 2.1, w: 2.94, h: 2.1,
        fontSize: 9.8, fontFace: FONT.SANS, color: C.textBody, margin: 0, lineSpacingMultiple: 1.2,
      }
    );

    s.addShape(SHAPE.ROUND_RECT, {
      x: 0.6, y: 4.54, w: 8.8, h: 0.56,
      rectRadius: 0.06, fill: { color: C.bgBlue }, line: { color: "BFDBFE", width: 0.75 },
    });
    s.addShape(SHAPE.RECT, { x: 0.6, y: 4.58, w: 0.06, h: 0.48, fill: { color: C.primary } });
    s.addText("工程推荐：用 targetPort 引用容器端口名（如 http-web），后续容器内部更换监听端口时无需同步修改 Service 清单，大幅降低配置耦合。", {
      x: 0.85, y: 4.54, w: 8.32, h: 0.56,
      fontSize: 10.6, fontFace: FONT.SANS, color: C.primaryDark, valign: "middle", margin: 0,
    });
    slideFooter(s, "第 9 章 集群内部网络、Service 与 CoreDNS · v4.0 (K8s v1.38)");
  },
};
