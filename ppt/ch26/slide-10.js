// slide-10.js — 速写卡 3 & 4：RBAC 收紧、SA 与二进制校验
"use strict";
const { C, FONT, sectionTitle, codeBlock, pillTag, slideFooter } = require("./common");
module.exports = {
  slideConfig: { type: "code", index: 10, title: "速写卡：RBAC 收紧与二进制校验" },
  createSlide(pres) {
    const s = pres.addSlide();
    sectionTitle(s, "攻防速写卡：RBAC / SA 与宿主机减面", C.bgLight, "速写卡 3 & 4");

    pillTag(s, 0.55, 1.06, 2.55, "卡 3 · RBAC 收紧 & SA 双重关闭", C.bgBlue, C.primary);
    codeBlock(s, 0.55, 1.44, 4.35, 3.28, [
      "# ① 审计高危绑定与当前有效权限",
      "kubectl get rolebinding,clusterrolebinding -A \\",
      "  -o custom-columns=K:.kind,NS:.metadata.namespace,\\",
      "  NAME:.metadata.name,ROLE:.roleRef.name",
      "kubectl auth can-i --list \\",
      "  --as=system:serviceaccount:prod:app-sa -n prod",
      "",
      "# ② 生成最小 Role + RoleBinding",
      "kubectl create role app-reader -n prod \\",
      "  --verb=get,list --resource=configmaps",
      "kubectl create rolebinding app-reader-rb -n prod \\",
      "  --role=app-reader --serviceaccount=prod:app-sa",
      "",
      "# ③ SA 与 Pod 双重关闭自动挂载 Token：",
      "automountServiceAccountToken: false",
      "# ④ apiserver 开启 NodeRestriction（逗号无空格）",
    ].join("\n"), 8.0);

    pillTag(s, 5.1, 1.06, 2.75, "卡 4 · sha512 校验与宿主机端口审计", C.bgWarn, C.accentWarm);
    codeBlock(s, 5.1, 1.44, 4.35, 3.28, [
      "# ① 平台二进制 SHA-512 完整性校验",
      "sha512sum /usr/local/bin/kube-apiserver",
      "echo \"$(cat kube-apiserver.sha512)  \\",
      "  /usr/local/bin/kube-apiserver\" | sha512sum -c -",
      "",
      "# ② 审计监听端口与异常高危服务",
      "ss -tulnp",
      "ps -ef | grep -E \"nc|sshd|apache|nginx|telnet\"",
      "",
      "# ③ 停用并卸载不必要服务与软件包",
      "systemctl disable --now <高危服务名>",
      "apt-get purge -y <冗余包名>",
      "",
      "# ④ UFW 最小放行（先放 SSH 22 防断联！）",
      "ufw allow 22/tcp && ufw allow 6443/tcp",
      "ufw default deny incoming && ufw --force enable",
    ].join("\n"), 8.1);

    s.addText("记忆口诀：绝不用 ClusterRoleBinding 替代 RoleBinding；开启 UFW 默认拒绝入站前，永远先放行 22/tcp 和 6443/tcp。", {
      x: 0.55, y: 4.88, w: 8.9, h: 0.34, fontSize: 10, fontFace: FONT.SANS, color: C.danger, bold: true, valign: "middle", margin: 0,
    });
    slideFooter(s, "第 26 章 · CKS 安全专家考试指南与攻防速查");
  },
};
