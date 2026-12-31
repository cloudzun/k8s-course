// slide-12.js — ImagePolicyWebhook 三文件联动与 Fail-Closed
const { C, SHAPE, FONT, sectionTitle, archBox, arrowRight, codeBlock, card, warnBar, slideFooter } = require("./common");
module.exports = {
  slideConfig: { type: "diagram", index: 12, title: "ImagePolicyWebhook 三文件联动" },
  createSlide(pres) {
    const s = pres.addSlide();
    sectionTitle(s, "ImagePolicyWebhook 三文件联动与契约", C.bgWhite, "CKS 经典必考");

    // 顶部调用链
    s.addShape(SHAPE.ROUND_RECT, {
      x: 0.55, y: 1.06, w: 8.9, h: 1.32,
      rectRadius: 0.06, fill: { color: C.bgLight }, line: { color: C.border, width: 1 },
    });
    archBox(s, 0.72, 1.24, 1.56, 0.94, "开发者 / CI", "kubectl apply\npod.yaml", "amber");
    arrowRight(s, 2.33, 1.6, 0.3, "创建", C.primary);
    archBox(s, 2.68, 1.24, 1.98, 0.94, "kube-apiserver", "ImagePolicyWebhook\n准入插件", "blue");
    arrowRight(s, 4.71, 1.6, 0.36, "mTLS", C.cyan);
    archBox(s, 5.12, 1.24, 2.04, 0.94, "外部策略 Webhook", "校验 ImageReview\n返回 status.allowed", "cyan");
    arrowRight(s, 7.21, 1.6, 0.34, "裁决", C.accent);
    archBox(s, 7.6, 1.24, 1.68, 0.94, "放行 / 拒绝", "true → 写入 etcd\nfalse → 403 拒绝", "green");

    // 下左：admission_config.yaml
    codeBlock(s, 0.55, 2.54, 4.6, 2.1,
`# ① /etc/kubernetes/admission/admission_config.yaml
apiVersion: apiserver.config.k8s.io/v1
kind: AdmissionConfiguration
plugins:
  - name: ImagePolicyWebhook
    configuration:
      imagePolicy:
        kubeConfigFile: /etc/kubernetes/admission/webhook-kubeconfig.yaml
        allowTTL: 50
        denyTTL: 50
        retryBackoff: 500
        defaultAllow: false   # Fail-Closed 故障闭锁`, 8.0);

    // 下右：file 2 & file 3 要点卡
    card(s, 5.32, 2.54, 4.13, 0.98, C.cyan);
    s.addText("② webhook-kubeconfig.yaml（mTLS 通道）", {
      x: 5.5, y: 2.64, w: 3.8, h: 0.26,
      fontSize: 10.6, fontFace: FONT.SANS, bold: true, color: C.cyan, margin: 0,
    });
    s.addText("标准 kubeconfig 格式：clusters[].cluster.server 指向 HTTPS 后端 + certificate-authority；users[] 配 apiserver-client.crt / .key。", {
      x: 5.5, y: 2.94, w: 3.8, h: 0.5,
      fontSize: 8.9, fontFace: FONT.SANS, color: C.textBody, margin: 0, lineSpacingMultiple: 1.2,
    });

    card(s, 5.32, 3.64, 4.13, 1.0, C.primary);
    s.addText("③ kube-apiserver.yaml（静态 Pod 三处改动）", {
      x: 5.5, y: 3.74, w: 3.8, h: 0.26,
      fontSize: 10.6, fontFace: FONT.SANS, bold: true, color: C.primaryDark, margin: 0,
    });
    s.addText("• --enable-admission-plugins 追加 ImagePolicyWebhook（保留原插件）\n• --admission-control-config-file 指向 ①\n• volumeMounts/volumes 以 readOnly: true 挂载 admission 目录", {
      x: 5.5, y: 4.02, w: 3.82, h: 0.56,
      fontSize: 8.5, fontFace: FONT.SANS, color: C.textBody, margin: 0, lineSpacingMultiple: 1.18,
    });

    warnBar(s, "改静态清单前必先备份到 /tmp！defaultAllow: false 时一旦后端失联或证书过期，全集群新建/更新 Pod 将全部被拒绝。", 4.8);
    slideFooter(s, "第 16 章 容器与软件供应链安全 · Kubernetes v1.38");
  },
};
