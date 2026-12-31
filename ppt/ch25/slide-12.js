// slide-12.js — 效率技巧：alias + kuberc (v1.38 GA) + dry-run + jsonpath
const { C, FONT, sectionTitle, codeBlock, calloutBar, slideFooter } = require("./common");
module.exports = {
  slideConfig: { type: "code", index: 12, title: "kubectl 与 kuberc 提效技巧" },
  createSlide(pres) {
    const s = pres.addSlide();
    sectionTitle(s, "效率技巧：alias · kuberc (v1.38 GA) · dry-run · jsonpath", C.bgWhite, "速度翻倍");

    s.addText("① 开考 2 分钟初始化（alias / 环境变量 / Vim 缩进）", { x: 0.55, y: 1.04, w: 5.0, h: 0.26, fontSize: 11, fontFace: FONT.SANS, bold: true, color: C.primaryDark, margin: 0 });
    codeBlock(s, 0.55, 1.32, 4.95, 1.5,
      "alias k=kubectl\n" +
      "export do='--dry-run=client -o yaml'\n" +
      "export now='--force --grace-period=0'\n" +
      "cat >> ~/.vimrc <<'EOF'\n" +
      "set et ts=2 sw=2 sts=2 ai\n" +
      "EOF",
      9.4);

    s.addText("② kuberc（v1.38 GA 标准偏好配置 ~/.kube/kuberc）", { x: 5.65, y: 1.04, w: 3.8, h: 0.26, fontSize: 11, fontFace: FONT.SANS, bold: true, color: C.accent, margin: 0 });
    codeBlock(s, 5.65, 1.32, 3.8, 1.5,
      "apiVersion: kubectl.config.k8s.io/v1beta1\n" +
      "kind: Preference\n" +
      "defaults:\n" +
      "  - command: delete\n" +
      "    options: [{name: interactive, default: \"true\"}]\n" +
      "aliases: [{name: gpw, command: get, appendArgs: [pods,-owide]}]",
      8.0);

    s.addText("③ dry-run 骨架生成 & jsonpath / custom-columns 高频提取", { x: 0.55, y: 2.98, w: 8.9, h: 0.26, fontSize: 11, fontFace: FONT.SANS, bold: true, color: C.primaryDark, margin: 0 });
    codeBlock(s, 0.55, 3.26, 8.9, 1.34,
      "k create deploy web --image=nginx $do > web.yaml              # 禁止从零手写 YAML\n" +
      "k run debug --image=busybox $do -- sleep 3600 > debug.yaml    # 临时排障 Pod 骨架\n" +
      "k get nodes -o jsonpath='{.items[*].status.addresses[?(@.type==\"InternalIP\")].address}'\n" +
      "k get pods -A -o custom-columns=NS:.metadata.namespace,NAME:.metadata.name,NODE:.spec.nodeName",
      9.3);

    calloutBar(s, "tmux 分屏提效：Ctrl+B 后 % 左右分屏 / \" 上下分屏——左屏跑命令与日志，右屏编辑 YAML 清单。", 4.76);
    slideFooter(s, "第 25 章 CKA & CKAD 双证考试指南");
  }
};
