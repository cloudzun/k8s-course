// slide-12.js — 速写卡 7：etcd 静态加密与 PSA restricted
"use strict";
const { C, FONT, sectionTitle, codeBlock, pillTag, warnBar, slideFooter } = require("./common");
module.exports = {
  slideConfig: { type: "code", index: 12, title: "速写卡：etcd 加密与 PSA" },
  createSlide(pres) {
    const s = pres.addSlide();
    sectionTitle(s, "攻防速写卡：etcd 加密与 PSA restricted", C.bgLight, "速写卡 7");

    pillTag(s, 0.55, 1.06, 2.7, "EncryptionConfiguration 骨架", C.bgBlue, C.primary);
    codeBlock(s, 0.55, 1.44, 4.75, 3.16, [
      "# ① 生成密钥：head -c 32 /dev/urandom | base64",
      "# ② /etc/kubernetes/enc/enc.yaml",
      "apiVersion: apiserver.config.k8s.io/v1",
      "kind: EncryptionConfiguration",
      "resources:",
      "  - resources: [secrets]",
      "    providers:",
      "      - aescbc:",
      "          keys:",
      "            - name: key1",
      "              secret: <base64-32-bytes>",
      "      - identity: {}   # 必须放最后！",
      "",
      "# ③ 重写存量 Secret + 验证前缀",
      "kubectl get secrets -A -o json | kubectl replace -f -",
      "# etcdctl get 前缀应为 k8s:enc:aescbc:v1:key1",
    ].join("\n"), 8.1);

    pillTag(s, 5.5, 1.06, 2.65, "PSA 强制启用 restricted:v1.38", C.bgAccent, C.accent);
    codeBlock(s, 5.5, 1.44, 3.95, 1.88, [
      "kubectl label ns prod \\",
      "  pod-security.kubernetes.io/enforce=restricted \\",
      "  pod-security.kubernetes.io/enforce-version=v1.38 \\",
      "  pod-security.kubernetes.io/warn=restricted \\",
      "  pod-security.kubernetes.io/audit=restricted \\",
      "  --overwrite",
    ].join("\n"), 8.1);

    codeBlock(s, 5.5, 3.46, 3.95, 1.14, [
      "# apiserver 挂载（readOnly: true）与参数：",
      "--encryption-provider-config=\\",
      "  /etc/kubernetes/enc/enc.yaml",
      "# PSA 行为：不杀存量违规 Pod，",
      "# 只拦截后续任何违规创建或重建！",
    ].join("\n"), 8.2);

    warnBar(s, "写入永远用 providers 第一位，读取按顺序尝试：identity: {} 放第一等于失效，漏掉则老明文 Secret 当场无法读取！", 4.76);
    slideFooter(s, "第 26 章 · CKS 安全专家考试指南与攻防速查");
  },
};
