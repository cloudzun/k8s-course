// slide-16.js — 思考题与 CKS 考点标注
const { C, FONT, sectionTitle, numBadge, warnBar, slideFooter } = require("./common");
module.exports = {
  slideConfig: { type: "questions", index: 16, title: "思考题与考点标注" },
  createSlide(pres) {
    const s = pres.addSlide();
    sectionTitle(s, "思考题与 CKS 考点标注", C.bgLight);
    const qs = [
      "完成 RBAC、NetworkPolicy 与 PSA 加固后，为何仍需停用多余服务并清理 gcc/nc 等宿主机工具？",
      "K8s v1.30+ 原生 securityContext.appArmorProfile 相比旧版 Beta 注解有哪些实质性改进？",
      "为何 Localhost Seccomp 的 localhostProfile 不能写绝对路径？灰度上线白名单应先用哪个 action？",
      "对比 gVisor 与 Kata Containers，为何无 /dev/kvm 云主机优先选 gVisor？何时改选 Kata？",
      "开启 Calico WireGuard 后能否宣称“所有 Pod 流量已加密且实现零信任认证”？为什么？",
      "containerd 2.4.x 新增 gVisor 后报 no runtime for \"runsc\" is configured，应优先核查哪 3 点？",
    ];
    qs.forEach((q, i) => {
      const y = 1.12 + i * 0.57;
      numBadge(s, 0.65, y + 0.04, i + 1);
      s.addText(q, {
        x: 1.25, y, w: 8.15, h: 0.5,
        fontSize: 11.2, fontFace: FONT.SANS,
        color: C.textDark, valign: "middle", margin: 0, lineSpacingMultiple: 1.16,
      });
    });
    warnBar(s, "CKS 考点（域 3 10% · 域 4 20%）：ss -tulnp · SSH 加固 · appArmorProfile GA · Seccomp Localhost · RuntimeClass runsc · Istio STRICT mTLS。", 4.8);
    slideFooter(s, "第 15 章 操作系统、内核加固与微服务隔离 · Kubernetes v1.38");
  },
};
