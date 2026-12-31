// slide-15.js — v1.37 → v1.38（含 Helm v4）版本陷阱与语法差异
const { C, FONT, sectionTitle, warnBar, slideFooter } = require("./common");
module.exports = {
  slideConfig: { type: "table", index: 15, title: "v1.37 到 v1.38 语法差异" },
  createSlide(pres) {
    const s = pres.addSlide();
    sectionTitle(s, "v1.37 → v1.38 语法差异与生态陷阱（必改旧习惯）", C.bgWhite, "避坑清单");
    const hdr = { bold: true, color: C.textLight, fill: { color: C.primaryDark }, align: "center", valign: "middle", fontFace: FONT.SANS, fontSize: 11.2 };
    const cA = { fill: { color: C.bgWhite }, fontFace: FONT.SANS, fontSize: 10.2, color: C.textDark, valign: "middle" };
    const cB = { fill: { color: C.bgCard }, fontFace: FONT.SANS, fontSize: 10.2, color: C.textDark, valign: "middle" };
    const mOld = (i) => ({ fill: { color: i % 2 ? C.bgCard : C.bgWhite }, fontFace: FONT.MONO, fontSize: 9.2, color: C.danger, bold: true, valign: "middle" });
    const mNew = (i) => ({ fill: { color: i % 2 ? C.bgCard : C.bgWhite }, fontFace: FONT.MONO, fontSize: 9.2, color: C.accent, bold: true, valign: "middle" });
    const rows = [
      [{ text: "旧教程常见写法（勿抄）", options: hdr }, { text: "v1.37 / v1.38 正确做法", options: hdr }, { text: "错误后果 / 说明", options: hdr }],
      [{ text: "kubectl exec -it pod bash", options: mOld(0) }, { text: "kubectl exec -it pod -- bash", options: mNew(0) }, { text: "必须用 -- 分隔命令", options: cA }],
      [{ text: "autoscale --cpu-percent=60", options: mOld(1) }, { text: "autoscale --cpu=60% --min=1 --max=5", options: mNew(1) }, { text: "--cpu-percent 已弃用", options: cB }],
      [{ text: "kubectl run --requests/...", options: mOld(2) }, { text: "先 dry-run 导出 YAML 再补充", options: mNew(2) }, { text: "unknown flag，仅建裸 Pod", options: cA }],
      [{ text: "describe secret 找 SA token", options: mOld(3) }, { text: "kubectl create token <sa>", options: mNew(3) }, { text: "无默认长期 Token Secret", options: cB }],
      [{ text: "假定 SPDY 端口转发代理", options: mOld(4) }, { text: "v1.38 默认强制 WebSockets", options: mNew(4) }, { text: "代理需放行 Upgrade 头", options: cA }],
      [{ text: "默认安装 ingress-nginx", options: mOld(5) }, { text: "优先 Gateway API（Envoy GW）", options: mNew(5) }, { text: "ingress-nginx 2026-03 EOL", options: cB }],
      [{ text: "helm --atomic / --force", options: mOld(6) }, { text: "--rollback-on-failure / --force-replace", options: mNew(6) }, { text: "Helm v4 破坏性变更", options: cA }],
    ];
    s.addTable(rows, {
      fontFace: FONT.SANS,
      x: 0.55, y: 1.15, w: 8.9, colW: [2.85, 3.65, 2.4],
      border: { type: "solid", pt: 0.5, color: C.border },
      rowH: [0.38, 0.43, 0.43, 0.43, 0.43, 0.43, 0.43, 0.43],
    });
    warnBar(s, "排障心态：遇参数报错先看 kubectl <cmd> --help 或 helm version，切忌死背陈旧博客命令！", 4.76);
    slideFooter(s, "第 25 章 CKA & CKAD 双证考试指南");
  }
};
