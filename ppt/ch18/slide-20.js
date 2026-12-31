// slide-20.js — 本章小结
const { C, FONT, sectionTitle, numBadge, slideFooter } = require("./common");
module.exports = {
  slideConfig: { type: "summary", index: 20, title: "本章小结" },
  createSlide(pres) {
    const s = pres.addSlide();
    sectionTitle(s, "本章小结", C.bgWhite, "v1.38 核心回顾");
    const items = [
      "运维思维 = 受控流程：先备份再变更、先演练再上线，围绕节点 / 控制面 / 数据 / 版本四大对象",
      "节点维护四步曲：cordon → drain（尊重 PDB、慎用 --force）→ 维护 → uncordon",
      "集群升级：kubeadm v1.37 → v1.38 严禁跳版本；主控制面 apply，其余节点 upgrade node；勿漏 Addons（Envoy Gateway 替代 ingress-nginx）",
      "etcd 灾备：备份四要素 + snapshot save/status/restore 五步（v3.5+ 离线推荐 etcdutl），恢复时间倒流会丢快照后变更",
      "HA 与应用灾备：Stacked vs External etcd 双拓扑；Raft 奇数节点 3/5/7；Velero 补齐 PV 与应用级灾备盲区",
      "弹性与治理：CA vs Karpenter 按需选型；用运维日历固化证书检查、配额巡检与半年灾备演练",
    ];
    items.forEach((g, i) => {
      const y = 1.22 + i * 0.62;
      numBadge(s, 0.65, y + 0.05, i + 1);
      s.addText(g, {
        x: 1.28, y, w: 8.1, h: 0.56,
        fontSize: 12.2, fontFace: FONT.SANS, color: C.textDark, valign: "middle", margin: 0
      });
    });
    s.addText("下一章衔接：第 19 章《可观测性：监控、日志与事件》——用四大信号与 OpenTelemetry + LGTM 栈量化集群健康。", {
      x: 0.6, y: 4.98, w: 8.8, h: 0.3,
      fontSize: 11, fontFace: FONT.SANS, italic: true, color: C.textMid, margin: 0
    });
    slideFooter(s, "第 18 章 · 集群维护与运维");
  }
};
