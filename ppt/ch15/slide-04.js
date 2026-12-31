// slide-04.js — OS 减面、最小权限 IAM 与 SSH 加固
const { C, FONT, sectionTitle, card, warnBar, slideFooter } = require("./common");
module.exports = {
  slideConfig: { type: "cards", index: 4, title: "宿主机减面、最小权限 IAM 与 SSH 加固" },
  createSlide(pres) {
    const s = pres.addSlide();
    sectionTitle(s, "OS 减面、最小权限 IAM 与 SSH 加固", C.bgWhite, "CKS 域 3");

    const cols = [
      {
        x: 0.55, color: C.primary, tag: "① 服务与软件包减面",
        lines: [
          "• 停用非必要监听服务：\n  smbd / avahi / cups / rpcbind",
          "• 移除攻击借力工具：\n  gcc / make / nc / tcpdump / telnet",
          "• 禁止双运行时混跑：\n  勿长期并存 dockerd 与 containerd",
          "• 变更顺序：\n  disable --now → 观察 → mask",
          "• 保留核心依赖：\n  sshd / chrony / containerd / kubelet",
        ],
      },
      {
        x: 3.6, color: C.cyan, tag: "② 用户/组与 sudoers",
        lines: [
          "• 排查隐藏 UID=0 超管账号：\n  awk -F: '$3==0' /etc/passwd",
          "• 服务账号禁交互 Shell：\n  /usr/sbin/nologin 或 /bin/false",
          "• 严控高危用户组：\n  docker / lxd 组等同宿主机 root",
          "• 收紧 /etc/sudoers.d/：\n  禁 NOPASSWD: ALL，改用 visudo 校验",
          "• 关键文件权限基线：\n  passwd 644 / shadow 640 / sshd 600",
        ],
      },
      {
        x: 6.65, color: C.accent, tag: "③ OpenSSH 9.x 加固",
        lines: [
          "• PermitRootLogin no\n  禁 root 直登，强制低权 + sudo 溯源",
          "• PasswordAuthentication no\n  KbdInteractiveAuthentication no",
          "• PubkeyAuthentication yes\n  仅允 ed25519 或 ≥3072 位 rsa",
          "• AllowUsers / AllowGroups\n  MaxAuthTries 3 · 空密码禁止",
          "• 会话与转发收敛：\n  ClientAlive 300×2 · 关 X11/TCP 转发",
        ],
      },
    ];

    cols.forEach((col) => {
      card(s, col.x, 1.12, 2.82, 3.52, col.color);
      s.addText(col.tag, {
        x: col.x + 0.16, y: 1.24, w: 2.5, h: 0.34,
        fontSize: 12, fontFace: FONT.SANS, bold: true, color: col.color, valign: "middle", margin: 0,
      });
      s.addText(col.lines.join("\n\n"), {
        x: col.x + 0.16, y: 1.66, w: 2.5, h: 2.86,
        fontSize: 9.6, fontFace: FONT.SANS, color: C.textBody,
        valign: "top", margin: 0, lineSpacingMultiple: 1.18,
      });
    });

    warnBar(s, "SSH 加固铁律：修改后先 sshd -t 校验再 systemctl reload ssh，保留旧会话、新终端验证登录通过后再断开。", 4.8);
    slideFooter(s, "第 15 章 操作系统、内核加固与微服务隔离 · Kubernetes v1.38");
  },
};
