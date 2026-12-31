// slide-04.js — 三大独立 CA 信任链架构图（archBox + 矢量箭头重绘）
const { C, SHAPE, FONT, sectionTitle, archBox, arrowDown, warnBar } = require("./common");
module.exports = {
  slideConfig: { type: "diagram", index: 4, title: "三大 CA 信任链总览" },
  createSlide(pres) {
    const s = pres.addSlide();
    sectionTitle(s, "三大独立 CA 信任链架构", C.bgWhite, "核心架构图");

    // 三列独立 CA 边界
    const cas = [
      {
        x: 0.55, w: 3.1, fill: "EFF6FF", line: C.primary, tc: C.primaryDark,
        title: "① 集群主 CA（10 年）", sub: "ca.crt / ca.key",
        items: [
          { t: "apiserver.crt（对外 HTTPS · 1年）", th: "blue" },
          { t: "apiserver-kubelet-client.crt", th: "blue" },
          { t: "admin / controller / scheduler.conf", th: "slate" },
        ]
      },
      {
        x: 3.85, w: 2.8, fill: "FFFBEB", line: C.accentWarm, tc: "92400E",
        title: "② etcd 专属 CA（10 年）", sub: "etcd/ca.crt / ca.key",
        items: [
          { t: "etcd/server.crt（2379 mTLS）", th: "amber" },
          { t: "etcd/peer.crt（2380 Raft）", th: "amber" },
          { t: "apiserver-etcd-client.crt", th: "slate" },
        ]
      },
      {
        x: 6.85, w: 2.6, fill: "F8FAFC", line: C.secondary, tc: C.textDark,
        title: "③ 聚合代理 CA + SA 密钥", sub: "front-proxy-ca & sa.key",
        items: [
          { t: "front-proxy-client.crt（10年根）", th: "cyan" },
          { t: "Metrics / 扩展聚合 API 代理", th: "slate" },
          { t: "sa.pub / sa.key（签发 SA JWT）", th: "green" },
        ]
      }
    ];

    cas.forEach((c) => {
      s.addShape(SHAPE.ROUND_RECT, {
        x: c.x, y: 1.08, w: c.w, h: 2.7,
        rectRadius: 0.06, fill: { color: c.fill }, line: { color: c.line, width: 1.25 }
      });
      s.addText(c.title, {
        x: c.x + 0.1, y: 1.15, w: c.w - 0.2, h: 0.26,
        fontSize: 10.2, fontFace: FONT.SANS, bold: true, color: c.tc, align: "center", margin: 0
      });
      s.addText(c.sub, {
        x: c.x + 0.1, y: 1.4, w: c.w - 0.2, h: 0.22,
        fontSize: 8.8, fontFace: FONT.MONO, color: C.textMid, align: "center", margin: 0
      });
      arrowDown(s, c.x + c.w / 2 - 0.11, 1.63, 0.2, "", c.line);
      c.items.forEach((it, idx) => {
        archBox(s, c.x + 0.14, 1.88 + idx * 0.58, c.w - 0.28, 0.48, it.t, "", it.th);
      });
    });

    // 底部：两条续期策略框
    arrowDown(s, 1.98, 3.82, 0.2, "", C.primary);
    arrowDown(s, 5.14, 3.82, 0.2, "", C.accentWarm);
    archBox(s, 0.55, 4.06, 5.4, 0.62, "控制面续期：kubeadm certs renew all", "重启控制面静态 Pod，并手动更新 admin.conf / kubeconfig", "blue");
    archBox(s, 6.15, 4.06, 3.3, 0.62, "Worker 节点 kubelet 自动轮换", "rotateCertificates: true（默认开启）", "green");

    warnBar(s, "核心红线：ca.key / etcd/ca.key / sa.key 是集群最高“印章”——权限必须 600，加密异地备份，严禁上 Git。", 4.82);
  }
};
