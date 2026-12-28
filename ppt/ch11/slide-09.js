// slide-09.js — Bound ServiceAccount Token（TokenRequest API，v1.24+ 标准）
const { C, FONT, sectionTitle, codeBlock, warnBar } = require("./common");
module.exports = {
  slideConfig: { type: "table", index: 9, title: "Bound ServiceAccount Token" },
  createSlide(pres) {
    const s = pres.addSlide();
    sectionTitle(s, "Bound ServiceAccount Token 机制", C.bgLight, "安全升级");

    const hdr = { bold: true, color: C.textLight, fill: { color: C.primary }, align: "center", valign: "middle", fontFace: FONT.SANS, fontSize: 10.5 };
    const celA = { fill: { color: C.bgCard }, fontFace: FONT.SANS, fontSize: 10, color: C.textDark, valign: "middle" };
    const celB = { fill: { color: C.bgWhite }, fontFace: FONT.SANS, fontSize: 10, color: C.textDark, valign: "middle" };
    const mkF = (i) => ({ fill: { color: i % 2 ? C.bgWhite : C.bgCard }, fontFace: FONT.SANS, fontSize: 10, color: C.primary, bold: true, valign: "middle", align: "center" });
    s.addTable([
      [{ text: "对比维度", options: hdr }, { text: "旧机制（v1.24 前 · 已淘汰）", options: hdr }, { text: "Bound Token（TokenRequest API）", options: hdr }],
      [{ text: "自动建 Secret", options: mkF(0) }, { text: "自动创建长期静态 SA Token Secret", options: celA }, { text: "不再自动创建长期静态 Secret", options: celB }],
      [{ text: "有效期", options: mkF(1) }, { text: "永不过期（泄露即永久沦陷）", options: celB }, { text: "默认 1 小时，Pod 内自动无感轮换", options: celA }],
      [{ text: "绑定范围", options: mkF(0) }, { text: "仅绑 SA，可被异地重放", options: celA }, { text: "绑定 Pod UID + audience（Pod 删即失效）", options: celB }],
    ], {
      fontFace: FONT.SANS, x: 0.55, y: 1.12, w: 8.9, colW: [1.5, 3.55, 3.85],
      border: { type: "solid", pt: 0.5, color: C.border }, rowH: 0.44
    });

    // 左：kubectl create token 动态签发；右：projected 卷显式挂载
    s.addText("命令行动态签发（v1.38 标准）", {
      x: 0.55, y: 3.04, w: 4.3, h: 0.26,
      fontSize: 10.8, fontFace: FONT.SANS, bold: true, color: C.primaryDark, margin: 0
    });
    codeBlock(s, 0.55, 3.34, 4.3, 1.28,
`# 签发 1 小时有效的短期 JWT Token
kubectl create token chengzh \\
  --namespace=default \\
  --duration=1h

# 绑定指定 audience（可选）
# --audience=https://api.example.com`, 9.1);

    s.addText("Pod 最佳实践：按需显式 projected 挂载", {
      x: 5.1, y: 3.04, w: 4.35, h: 0.26,
      fontSize: 10.8, fontFace: FONT.SANS, bold: true, color: C.accent, margin: 0
    });
    codeBlock(s, 5.1, 3.34, 4.35, 1.28,
`spec:
  automountServiceAccountToken: false
  volumes:
  - name: kube-token
    projected:
      sources:
      - serviceAccountToken:
          path: token
          expirationSeconds: 3600`, 8.8);

    warnBar(s, "安全基线：普通业务 Pod 无需调 API Server，建议设 automountServiceAccountToken: false，防止容器沦陷后 Token 被窃取。", 4.82);
  }
};
