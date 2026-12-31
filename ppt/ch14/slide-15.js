// slide-15.js — kubelet 认证授权
const { C, FONT, sectionTitle, card, codeBlock, calloutBar } = require("./common");
module.exports = {
  slideConfig: { type: "code", index: 15, title: "kubelet 认证授权" },
  createSlide(pres) {
    const s = pres.addSlide();
    sectionTitle(s, "kubelet 安全：10250 入口与认证授权");
    codeBlock(s, 0.55, 1.18, 4.35, 2.75, [
      "# /var/lib/kubelet/config.yaml",
      "authentication:",
      "  anonymous:",
      "    enabled: false      # 禁止匿名访问",
      "  webhook:",
      "    enabled: true       # TokenReview 认证",
      "authorization:",
      "  mode: Webhook         # SubjectAccessReview",
      "readOnlyPort: 0         # 关闭 10255 只读口",
      "protectKernelDefaults: true",
    ].join("\n"), 9.8);
    card(s, 5.15, 1.18, 4.3, 2.75, C.primary);
    s.addText("机制解读：全部委托 apiserver", {
      x: 5.4, y: 1.32, w: 3.8, h: 0.32,
      fontSize: 12.5, fontFace: FONT.SANS, bold: true, color: C.primaryDark, margin: 0
    });
    const pts = [
      "认证：请求者 token 交给 apiserver 的 TokenReview 验证——kubelet 自己不存用户",
      "授权：能否对 pod/xxx 做 exec 交给 SubjectAccessReview——与集群 RBAC 一套规则",
      "谁连 10250：apiserver 取日志 / exec / metrics；匿名不禁 = 任何人可操控节点容器",
    ];
    pts.forEach((p, i) => {
      s.addText((i + 1) + ". " + p, {
        x: 5.4, y: 1.76 + i * 0.68, w: 3.8, h: 0.62,
        fontSize: 10.2, fontFace: FONT.SANS, color: C.textDark,
        valign: "top", lineSpacingMultiple: 1.22, margin: 0
      });
    });
    s.addText("apiserver → kubelet 使用 apiserver-kubelet-client 证书（实验 14 Lab 1 查看安全配置）。", {
      x: 0.55, y: 4.12, w: 8.9, h: 0.36,
      fontSize: 10.8, fontFace: FONT.SANS, color: C.textMid, valign: "middle", margin: 0
    });
    calloutBar(s, "一句话：kubelet 入口与 apiserver 共用同一套身份体系——严禁改为 anonymous 允许或 AlwaysAllow。", 4.72);
  }
};
