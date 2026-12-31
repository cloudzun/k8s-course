// slide-19.js — 生产运维日历与资源治理
const { C, FONT, sectionTitle, card, slideFooter } = require("./common");
module.exports = {
  slideConfig: { type: "table", index: 19, title: "运维日历与资源治理" },
  createSlide(pres) {
    const s = pres.addSlide();
    sectionTitle(s, "生产运维日历与资源治理", C.bgLight, "SRE 例行动作");
    const hdr = { bold: true, color: C.textLight, fill: { color: C.primaryDark }, align: "center", valign: "middle", fontFace: FONT.SANS, fontSize: 11.2 };
    const celA = { fill: { color: C.bgCard }, fontFace: FONT.SANS, fontSize: 10.5, color: C.textDark, valign: "middle" };
    const celB = { fill: { color: C.bgWhite }, fontFace: FONT.SANS, fontSize: 10.5, color: C.textDark, valign: "middle" };
    const mkF = (i) => ({ fill: { color: i % 2 ? C.bgWhite : C.bgCard }, fontFace: FONT.SANS, fontSize: 10.8, color: C.primaryDark, bold: true, align: "center", valign: "middle" });
    const rows = [
      [{ text: "频率", options: hdr }, { text: "例行运维项目", options: hdr }, { text: "执行标准", options: hdr }],
      [{ text: "每日", options: mkF(0) }, { text: "监控告警巡检 + 异常 Pod 扫描", options: celA }, { text: "自动化脚本 + 告警抑制核查", options: celA }],
      [{ text: "每周", options: mkF(1) }, { text: "资源利用率分析 + 容量趋势", options: celB }, { text: "requests vs 实际用量（降浪费）", options: celB }],
      [{ text: "每月", options: mkF(0) }, { text: "证书有效期检查 + etcd 碎片整理", options: celA }, { text: "剩余 < 90 天提前续期", options: celA }],
      [{ text: "每季度", options: mkF(1) }, { text: "镜像漏洞扫描 + RBAC 权限审计", options: celB }, { text: "Trivy + kubectl auth can-i", options: celB }],
      [{ text: "每半年", options: mkF(0) }, { text: "灾备演练（etcd + Velero 双恢复）", options: celA }, { text: "实测验证 RTO / RPO 达标", options: celA }],
      [{ text: "按需", options: mkF(1) }, { text: "K8s 版本升级（逐次版本推进）", options: celB }, { text: "先 staging → 再 production", options: celB }],
    ];
    s.addTable(rows, {
      fontFace: FONT.SANS,
      x: 0.55, y: 1.12, w: 8.9, colW: [1.2, 4.75, 2.95],
      border: { type: "solid", pt: 0.5, color: C.border },
      rowH: 0.41,
    });

    card(s, 0.55, 4.18, 8.9, 1.04, C.accent);
    s.addText("命名空间配额巡检与僵尸对象清理", {
      x: 0.8, y: 4.26, w: 8.4, h: 0.28,
      fontSize: 11.8, fontFace: FONT.SANS, bold: true, color: C.accent, margin: 0
    });
    s.addText("• 配额水位：kubectl get resourcequota -A 提前识别接近 hard 的命名空间，防止发版撞到 exceeded quota\n• 垃圾清理：清理 Failed / Completed 残留 Pod（配合 CronJob historyLimit / ttlSecondsAfterFinished），防 etcd 对象膨胀", {
      x: 0.8, y: 4.56, w: 8.4, h: 0.58,
      fontSize: 10.2, fontFace: FONT.SANS, color: C.textBody, lineSpacingMultiple: 1.28, margin: 0
    });
    slideFooter(s, "第 18 章 · 集群维护与运维");
  }
};
