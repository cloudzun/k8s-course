// slide-19.js — CKAD 高频实操速写卡（8 张必背模板）
const { C, FONT, sectionTitle, card, numBadge, calloutBar, slideFooter } = require("./common");
module.exports = {
  slideConfig: { type: "cards", index: 19, title: "CKAD 高频速写卡" },
  createSlide(pres) {
    const s = pres.addSlide();
    sectionTitle(s, "CKAD 高频实操速写卡（8 张必背模板）", C.bgLight, "考场提速");
    const cards = [
      { n: 1, t: "镜像构建与 OCI tar 导出", d: "nerdctl build -t app:1.0 .\nnerdctl save -o app.tar app:1.0（附 docker 等价）", c: C.primary },
      { n: 2, t: "Job / CronJob 高频字段", d: "completions / parallelism / backoffLimit\nrestartPolicy 仅限 Never 或 OnFailure；concurrencyPolicy", c: C.cyan },
      { n: 3, t: "多容器共享 emptyDir", d: "Sidecar/Adapter 共享卷路径可不同；\nAmbassador 走 localhost 回环代理", c: C.accent },
      { n: 4, t: "原生蓝绿与金丝雀发布", d: "蓝绿：patch svc selector 切 version 标签；\n金丝雀：共享 app 标签，副本比 4:1（80%/20%）", c: C.accentWarm },
      { n: 5, t: "API 弃用排查与迁移", d: "kubectl api-versions / pluto / kubectl-convert\nIngress→networking/v1，CronJob→batch/v1", c: C.danger },
      { n: 6, t: "CRD / CR 查询与导出", d: "kubectl get crd · api-resources --api-group\nexplain <kind>.spec --recursive > /tmp/cr.txt", c: C.primaryDark },
      { n: 7, t: "SecurityContext + Capabilities", d: "automountServiceAccountToken: false\ncapabilities（drop ALL）只能写在容器级！", c: C.danger },
      { n: 8, t: "Ingress 速写命令（Traefik）", d: "kubectl create ingress --class=traefik\n--rule=\"host/api*=svc:8080,tls=app-tls\"", c: C.accent },
    ];
    cards.forEach((it, idx) => {
      const col = idx % 2;
      const row = Math.floor(idx / 2);
      const x = col === 0 ? 0.55 : 5.13;
      const y = 1.06 + row * 0.88;
      card(s, x, y, 4.32, 0.78, it.c);
      numBadge(s, x + 0.14, y + 0.18, it.n, it.c);
      s.addText(it.t, {
        x: x + 0.66, y: y + 0.08, w: 3.54, h: 0.24,
        fontSize: 10.6, fontFace: FONT.SANS, bold: true, color: C.textDark, margin: 0,
      });
      s.addText(it.d, {
        x: x + 0.66, y: y + 0.32, w: 3.54, h: 0.40,
        fontSize: 8.6, fontFace: FONT.MONO, color: C.textBody, margin: 0, lineSpacingMultiple: 1.22,
      });
    });

    calloutBar(s, "审题警示：ingress-nginx 已退役，考场先 get ingressclass 抄准类名——要 Ingress 写 Ingress，要 Gateway 写 HTTPRoute！", 4.68, C.bgWarn);
    slideFooter(s, "第 25 章 CKA & CKAD 双证考试指南");
  }
};
