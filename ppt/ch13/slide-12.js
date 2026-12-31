// slide-12.js — SecurityContext 默认风险与关键字段
const { C, FONT, sectionTitle, codeBlock } = require("./common");
module.exports = {
  slideConfig: { type: "code", index: 12, title: "默认风险与关键字段" },
  createSlide(pres) {
    const s = pres.addSlide();
    sectionTitle(s, "SecurityContext：容器与 Pod 加固", C.bgLight);
    s.addText("默认风险：容器内 whoami 常为 root（实验 13 Lab 1 实测）——共享宿主机内核，被攻破后存在逃逸风险。", {
      x: 0.55, y: 1.08, w: 8.9, h: 0.45,
      fontSize: 11.8, fontFace: FONT.SANS, color: C.textDark, valign: "middle", margin: 0
    });
    codeBlock(s, 0.55, 1.65, 8.9, 2.85, [
      "spec:",
      "  securityContext:                      # Pod 级：对 Pod 内所有容器生效",
      "    runAsNonRoot: true                  # 禁止以 root（UID 0）运行，否则拒绝启动",
      "    runAsUser: 1000                     # 指定运行用户（UID）",
      "    fsGroup: 1000                       # 卷文件的属组",
      "    seccompProfile: { type: RuntimeDefault }",
      "  containers:",
      "  - name: app",
      "    securityContext:                    # 容器级：只对本容器生效",
      "      readOnlyRootFilesystem: true      # 根文件系统只读（防写入恶意文件）",
      "      capabilities:",
      "        drop: [\"ALL\"]                   # 丢弃全部 Linux 能力",
      "        add: [\"NET_BIND_SERVICE\"]       # 按需加回（绑定低端口）",
      "      allowPrivilegeEscalation: false   # 禁止提权（setuid 等）",
    ].join("\n"), 10);
    s.addText("提示：只写 runAsNonRoot: true 但基础镜像默认 USER root（如官方 nginx:1.27）会触发 CreateContainerConfigError，应改用 nginx-unprivileged。", {
      x: 0.55, y: 4.65, w: 8.9, h: 0.45,
      fontSize: 10.5, fontFace: FONT.SANS, color: C.textMid, valign: "middle", margin: 0
    });
  }
};
