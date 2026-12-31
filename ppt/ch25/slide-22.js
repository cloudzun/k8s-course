// slide-22.js — 思考题（考前自测）
const { C, FONT, SHAPE, sectionTitle, calloutBar, slideFooter } = require("./common");
module.exports = {
  slideConfig: { type: "questions", index: 22, title: "思考题（自测）" },
  createSlide(pres) {
    const s = pres.addSlide();
    sectionTitle(s, "思考题（双证考前自测）", C.bgWhite, "终极演练");
    const qs = [
      "在 PSI 远程桌面中，每题开考前最先做的两个动作是什么？允许打开哪 4 个官方白名单域名？",
      "HTTPRoute 出现 Accepted=False 或 ResolvedRefs=False 时，各自优先排查哪 2 个字段？",
      "对比 CKA 与 CKAD 的答题节奏差异，并列出 CKAD 独有的 6 块增量考点。",
      "写出使用 nerdctl 构建非 root 多阶段镜像并导出为 OCI tar 归档、再导入 k8s.io 命名空间的命令。",
      "不看资料写出 etcd 快照备份恢复与原生 Service selector 蓝绿切换的关键命令。",
      "列出 6 个 v1.37/v1.38（含 Helm v4）与旧教程的关键语法或生态差异。",
    ];
    qs.forEach((q, i) => {
      const y = 1.15 + i * 0.57;
      s.addShape(SHAPE.ELLIPSE, { x: 0.68, y: y + 0.08, w: 0.36, h: 0.36, fill: { color: C.primary } });
      s.addText(String(i + 1), {
        x: 0.68, y: y + 0.08, w: 0.36, h: 0.36,
        fontSize: 11.5, fontFace: FONT.SANS, color: C.textLight, bold: true,
        align: "center", valign: "middle", margin: 0
      });
      s.addText(q, {
        x: 1.2, y, w: 8.2, h: 0.52,
        fontSize: 11.8, fontFace: FONT.SANS,
        color: C.textDark, valign: "middle", margin: 0
      });
    });
    calloutBar(s, "全部思考题折叠参考答案见教材 textbook/ch25-cka-ckad-exam-guide.md 末尾。下章见：第 26 章 CKS！", 4.76);
    slideFooter(s, "第 25 章 CKA & CKAD 双证考试指南 · Kubernetes 容器云原生实战课程 v4.0");
  }
};
