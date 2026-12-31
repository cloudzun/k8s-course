// slide-13.js — Egress DNS 故障微案例与 IMDS SSRF 攻击链
const { C, SHAPE, FONT, sectionTitle, card, archBox, arrowRight, warnBar, slideFooter } = require("./common");
module.exports = {
  slideConfig: { type: "diagram", index: 13, title: "Egress 排障微案例与 IMDS 攻击链" },
  createSlide(pres) {
    const s = pres.addSlide();
    sectionTitle(s, "Egress 排障微案例与 IMDS 攻击链", C.bgLight, "CKS 域 1");

    // 顶部故障微案例
    card(s, 0.6, 1.06, 8.8, 1.32, C.danger);
    s.addText("真实排障微案例：上线 Egress 策略后全线报 UnknownHostException", {
      x: 0.85, y: 1.16, w: 8.3, h: 0.28,
      fontSize: 11.4, fontFace: FONT.SANS, bold: true, color: C.danger, margin: 0,
    });
    s.addText(
      "现象：某支付团队给 payment 命名空间配置严格 Egress 白名单，10 秒后日志刷屏 UnknownHostException: order-svc，连白名单内服务都调不通！\n" +
      "根因：声明了 policyTypes: [Egress]，却漏放行发往 kube-system（k8s-app: kube-dns）的 53/UDP 流量，DNS 包被 Calico 静默丢弃。\n" +
      "修复：补齐 53/UDP + 53/TCP 放行规则，用 kubectl get networkpolicy 与 nslookup 即刻验证恢复。",
      {
        x: 0.85, y: 1.48, w: 8.3, h: 0.82,
        fontSize: 9.7, fontFace: FONT.SANS, color: C.textBody, margin: 0, lineSpacingMultiple: 1.28,
      }
    );

    // 下半部 IMDS SSRF 攻击链图
    s.addShape(SHAPE.ROUND_RECT, {
      x: 0.6, y: 2.58, w: 8.8, h: 2.06,
      rectRadius: 0.06, fill: { color: C.bgWhite }, line: { color: C.border, width: 1 },
    });
    s.addText("公有云 IMDS（169.254.169.254/32）SSRF 凭据窃取攻击链与拦截点", {
      x: 0.82, y: 2.66, w: 8.35, h: 0.24,
      fontSize: 10.6, fontFace: FONT.SANS, bold: true, color: C.primaryDark, margin: 0,
    });

    archBox(s, 0.8, 3.06, 1.72, 1.12, "外部攻击者", "构造恶意 URL 参数\n触发 Web SSRF 漏洞", "red");
    arrowRight(s, 2.57, 3.51, 0.3, "SSRF", C.danger);
    archBox(s, 2.92, 3.06, 1.78, 1.12, "业务 Pod 容器", "默认无 Egress 限制\n代发请求至元数据", "amber");
    arrowRight(s, 4.75, 3.51, 0.3, "拦截", C.accent);
    archBox(s, 5.1, 3.06, 2.02, 1.12, "Egress NetworkPolicy", "cidr: 0.0.0.0/0\nexcept: 169.254.169.254/32\n精准静默丢弃！", "green");
    arrowRight(s, 7.17, 3.51, 0.3, "阻断", C.danger);
    archBox(s, 7.52, 3.06, 1.68, 1.12, "云节点 IMDS", "169.254.169.254\nIAM 凭据 / 启动脚本\n若泄露→接管云 API", "red");

    s.addText("域名 metadata.google.internal 解析后同样落到 169.254.169.254，在 CNI 网络层一并阻断！", {
      x: 0.82, y: 4.26, w: 8.35, h: 0.28,
      fontSize: 9.6, fontFace: FONT.SANS, color: C.accent, bold: true, align: "center", valign: "middle", margin: 0,
    });

    warnBar(s, "安全本质：169.254.169.254/32 是云上 Pod 横向提权至云控制面的高速通道，即使无 K8s RBAC 也可能接管云资源！", 4.78);
    slideFooter(s, "第 10 章 南北向流量与微隔离 · v4.0 (K8s v1.38)");
  },
};
