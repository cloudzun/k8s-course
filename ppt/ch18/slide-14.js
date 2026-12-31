// slide-14.js — etcd 快照备份与灾备恢复五步走查（archBox + 矢量箭头重绘）
const { C, FONT, sectionTitle, archBox, arrowRight, arrowLeft, arrowDown, codeBlock, warnBar, slideFooter } = require("./common");
module.exports = {
  slideConfig: { type: "mixed", index: 14, title: "etcd 快照备份与恢复五步走查" },
  createSlide(pres) {
    const s = pres.addSlide();
    sectionTitle(s, "etcd 快照备份与恢复五步走查", C.bgWhite, "实验 18 Lab 1");

    // 第一行：备份与校验
    archBox(s, 0.55, 1.15, 2.7, 1.05, "① snapshot save", "携带 TLS 三件套连 :2379\n生成一致性快照", "blue");
    arrowRight(s, 3.31, 1.56, 0.34, "", C.primary);
    archBox(s, 3.71, 1.15, 2.6, 1.05, "② snapshot status", "校验 Hash / Revision\nTotal Keys 与文件大小", "cyan");
    arrowRight(s, 6.37, 1.56, 0.34, "", C.primary);
    archBox(s, 6.77, 1.15, 2.68, 1.05, "③ 异地加密归档", "上传独立对象存储\n定期演练恢复闭环", "slate");

    arrowDown(s, 8.0, 2.24, 0.3, "灾难/演练", C.accentWarm);

    // 第二行：离线恢复（右 → 左）
    archBox(s, 7.25, 2.6, 2.2, 1.02, "④ 停控制面写", "移走静态清单\n等旧 etcd 停止", "amber");
    arrowLeft(s, 6.84, 3.0, 0.36, "", C.accentWarm);
    archBox(s, 4.92, 2.6, 1.88, 1.02, "⑤ restore 新目录", "切忌覆盖原目录\n/var/lib/etcd-restore", "amber");
    arrowLeft(s, 4.51, 3.0, 0.36, "", C.accentWarm);
    archBox(s, 2.6, 2.6, 1.86, 1.02, "⑥ 切目录还清单", "改 hostPath 或替换\n放回 manifests/", "blue");
    arrowLeft(s, 2.19, 3.0, 0.36, "", C.accent);
    archBox(s, 0.55, 2.6, 1.6, 1.02, "⑦ 端到端验证", "等 30-60s\nget nodes/pods", "green");

    // 关键命令块
    codeBlock(s, 0.55, 3.78, 8.9, 0.88,
      "ETCDCTL_API=3 etcdctl --endpoints=https://127.0.0.1:2379 --cacert=... --cert=... --key=... snapshot save /backup/etcd.db\n" +
      "etcdutl snapshot status /backup/etcd.db --write-out=table   # v3.5+ 离线校验与恢复推荐 etcdutl（兼容 etcdctl）\n" +
      "etcdutl snapshot restore /backup/etcd.db --data-dir=/var/lib/etcd-restore",
      8.8
    );

    warnBar(s, "没有验证过的备份 = 没有备份；恢复本质是“时间倒流”，快照之后的集群变更全部丢失。", 4.8);
    slideFooter(s, "第 18 章 · 集群维护与运维");
  }
};
