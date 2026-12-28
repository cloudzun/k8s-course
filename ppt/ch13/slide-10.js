// slide-10.js — etcd TLS 通信加密与备份安全
const { C, FONT, sectionTitle, card, warnBar } = require("./common");
module.exports = {
  slideConfig: { type: "content", index: 10, title: "etcd TLS 与备份安全" },
  createSlide(pres) {
    const s = pres.addSlide();
    sectionTitle(s, "etcd TLS 通信加密与备份安全", C.bgLight);
    // 左卡：通信层面
    card(s, 0.55, 1.2, 4.35, 3.32, C.primary);
    s.addText("通信层面：全链路双向 TLS (mTLS)", {
      x: 0.8, y: 1.35, w: 3.9, h: 0.32,
      fontSize: 12.5, fontFace: FONT.SANS, bold: true, color: C.primaryDark, margin: 0
    });
    const tls = [
      "apiserver 用 apiserver-etcd-client 证书连 etcd（2379）",
      "etcd 节点间用 peer 证书同步 Raft 日志（2380）",
      "结论：网络传输层没有明文，但落盘默认仍为明文",
    ];
    tls.forEach((t, i) => {
      s.addText("▸ " + t, {
        x: 0.8, y: 1.85 + i * 0.52, w: 3.9, h: 0.46,
        fontSize: 10.6, fontFace: FONT.SANS, color: C.textDark, valign: "middle", margin: 0
      });
    });
    s.addText("apiserver ─(client cert, 2379)─▶ etcd\netcd ────(peer cert, 2380)────▶ etcd", {
      x: 0.8, y: 3.55, w: 3.9, h: 0.78,
      fontSize: 9.2, fontFace: FONT.MONO, color: C.primary, valign: "top", lineSpacingMultiple: 1.4, margin: 0
    });
    // 右卡：备份安全
    card(s, 5.1, 1.2, 4.35, 3.32, C.accentWarm);
    s.addText("备份安全（快照泄露 ≈ 磁盘泄露）", {
      x: 5.35, y: 1.35, w: 3.9, h: 0.32,
      fontSize: 12.5, fontFace: FONT.SANS, bold: true, color: C.accentWarm, margin: 0
    });
    const bk = [
      "未开静态加密时，etcd 快照包含全部明文 Secret",
      "备份文件属于最高敏感资产：加密 + 异地 + 访问控制",
      "数据目录 /var/lib/etcd 权限必须为 700 且属主 etcd",
    ];
    bk.forEach((b, i) => {
      s.addText("▸ " + b, {
        x: 5.35, y: 1.85 + i * 0.52, w: 3.9, h: 0.46,
        fontSize: 10.6, fontFace: FONT.SANS, color: C.textDark, valign: "middle", margin: 0
      });
    });
    s.addShape("roundRect", { x: 5.35, y: 3.5, w: 3.85, h: 0.8, rectRadius: 0.06, fill: { color: C.bgAccent }, line: { color: "BBF7D0", width: 0.75 } });
    s.addText("生产基线：传输靠 mTLS，落盘与备份靠静态加密 / KMS v2 信封加密。", {
      x: 5.52, y: 3.56, w: 3.5, h: 0.68,
      fontSize: 10.2, fontFace: FONT.SANS, color: C.textDark, valign: "middle", lineSpacingMultiple: 1.25, margin: 0
    });
    warnBar(s, "base64 不是加密！启用 EncryptionConfiguration 或 KMS v2 才是真正的“落盘即密文”。", 4.8);
  }
};
