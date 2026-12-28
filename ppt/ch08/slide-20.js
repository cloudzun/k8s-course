// slide-20.js — 思考题
const { C, SHAPE, FONT, sectionTitle, warnBar, slideFooter } = require("./common");
module.exports = {
  slideConfig: { type: "questions", index: 20, title: "思考题" },
  createSlide(pres) {
    const s = pres.addSlide();
    s.background = { color: C.bgWhite };
    sectionTitle(s, "思考题", C.bgWhite, "CKA 考点");
    const qs = [
      "为什么“改 env 注入”要重启 Pod，而“改目录卷挂载”不用？..data 原子切换解决了什么问题？",
      "为什么 ConfigMap 使用 subPath 单文件挂载后会彻底丧失热更新？生产上怎么规避？",
      "kubectl get secret xxx -o yaml 能看到密码吗？怎么防？（编码 vs 加密）",
      "External Secrets Operator（ESO）和 Secrets Store CSI Driver 的核心安全与兼容性差异是什么？",
      "数据库密码、日志级别、Pod 所在节点名、私有镜像仓库凭据，各应使用什么机制？",
    ];
    qs.forEach((q, i) => {
      const y = 1.2 + i * 0.62;
      s.addShape(SHAPE.ELLIPSE, { x: 0.7, y: y + 0.04, w: 0.36, h: 0.36, fill: { color: (i === 1 || i === 3) ? C.accent : C.primary } });
      s.addText(String(i + 1), {
        x: 0.7, y: y + 0.04, w: 0.36, h: 0.36,
        fontSize: 11.5, fontFace: FONT.SANS, color: C.textLight, bold: true,
        align: "center", valign: "middle", margin: 0
      });
      s.addText(q, {
        x: 1.22, y, w: 8.2, h: 0.52,
        fontSize: 11.8, fontFace: FONT.SANS,
        color: C.textDark, valign: "middle", margin: 0
      });
    });
    warnBar(s, "CKA 考点（域 1/2）：create configmap / secret、KeyRef、卷挂载、imagePullSecrets、tls Secret；排障：secret not found / subPath 不更新。", 4.55);
    slideFooter(s, "第 8 章 配置管理：ConfigMap 与 Secret · Kubernetes v1.38");
  }
};
