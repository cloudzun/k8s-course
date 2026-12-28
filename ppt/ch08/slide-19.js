// slide-19.js — 本章小结
const { C, sectionTitle, numBadge, slideFooter } = require("./common");
module.exports = {
  slideConfig: { type: "summary", index: 19, title: "本章小结" },
  createSlide(pres) {
    const s = pres.addSlide();
    s.background = { color: C.bgLight };
    sectionTitle(s, "本章小结", C.bgLight, "v3.0 总结");
    const items = [
      "为什么外部化：镜像不可变、多环境复用、敏感信息不落镜像——一套镜像跑所有环境",
      "ConfigMap 两种消费：卷挂载（键变文件、热更新）vs env 注入（execve 快照、需重启）",
      "..data 原子软链 vs subPath：目录挂载零撕裂热更新；subPath 锁死旧 inode 永久不更新",
      "immutable: true 大规模省轮询压力；Stakater Reloader 补齐 env / subPath 自动滚动重启",
      "Secret 四种类型 + 四层安全防线：base64 ≠ 加密，安全靠 RBAC + etcd 静态加密 + 最小权限",
      "外部密钥管理：ESO v3（兼容全场景，默认首选）vs Secrets Store CSI Driver（tmpfs 零落 etcd）",
      "衔接：第 9 章网络——tls 型 Secret 支撑 Gateway API / Ingress HTTPS；第 11 章 RBAC 收紧 Secret 权限",
    ];
    items.forEach((g, i) => {
      const y = 1.15 + i * 0.54;
      numBadge(s, 0.7, y + 0.03, i + 1, (i === 2 || i === 5) ? C.accent : C.primary);
      s.addText(g, {
        x: 1.32, y, w: 8.05, h: 0.46,
        fontSize: 11.4, fontFace: "Microsoft YaHei",
        color: C.textDark, valign: "middle", margin: 0
      });
    });
    slideFooter(s, "第 8 章 配置管理：ConfigMap 与 Secret · Kubernetes v1.38");
  }
};
