// slide-23.js — 本章小结（同步 Gateway API HTTPRoute 与安全底部）
const { C, FONT, sectionTitle, numBadge, calloutBar } = require("./common");
module.exports = {
  slideConfig: { type: "summary", index: 24, title: "本章小结" },
  createSlide(pres) {
    const s = pres.addSlide();
    s.background = { color: C.bgWhite };
    sectionTitle(s, "本章小结");
    const items = [
      "控制器本质：裸 Pod 不自愈、不扩缩、不更新——控制器用调和循环持续“维持期望状态”",
      "共同骨架：selector（不可变）+ template（期望模样）+ replicas（目标副本）+ 控制循环",
      "Deployment：三层解耦（RS 为秒级回滚而生）；RollingUpdate 控节奏，readinessProbe 是零中断前提",
      "发布演进：ingress-nginx 已退役（2026-03 EOL），金丝雀/蓝绿全面衔接 Gateway API HTTPRoute 原生权重",
      "StatefulSet：稳定标识（mysql-0）+ Headless DNS + 独立 PVC（volumeClaimTemplates）+ 有序启停",
      "DaemonSet：按节点分布（每节点一个），新节点自动补——CNI / 监控 / 日志的标配",
      "Job / CronJob：成功 = Completed（exit 0）；restartPolicy 必须 OnFailure / Never",
    ];
    items.forEach((g, i) => {
      const y = 1.12 + i * 0.5;
      numBadge(s, 0.7, y + 0.03, i + 1);
      s.addText(g, {
        x: 1.35, y, w: 8.05, h: 0.46,
        fontSize: 11.2, fontFace: FONT.SANS,
        color: C.textDark, valign: "middle", margin: 0, lineSpacingMultiple: 1.08
      });
    });
    calloutBar(s, "衔接：第 6 章讲“Pod 落在哪个节点”——nodeSelector / 亲和性 / 污点容忍 / drain / PDB。", 4.78);
  }
};
