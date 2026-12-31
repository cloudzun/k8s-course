// slide-21.js — 思考题
const { C, FONT, sectionTitle, numBadge, warnBar } = require("./common");
module.exports = {
  slideConfig: { type: "questions", index: 21, title: "思考题" },
  createSlide(pres) {
    const s = pres.addSlide();
    sectionTitle(s, "思考题");
    const qs = [
      "容器内写的文件，Pod 删除后还在吗？emptyDir 和 hostPath 的数据分别在什么情况下会丢？",
      "PV 与 PVC 各自是谁创建的？为什么应用只写 PVC 不写 PV？",
      "PVC 一直 Pending，可能的原因有哪些（至少三个）？怎么排查（describe 看 Events）？",
      "local-path 和多可用区云盘为什么强烈建议使用 WaitForFirstConsumer 绑定模式？",
      "PVC 扩容有哪两个阶段？为什么 Kubernetes 严禁直接缩小 PVC 容量？",
      "一个 3 副本应用要共享同一个 PVC，local-path 行吗？etcd 快照与 VolumeSnapshot 有什么区别？",
    ];
    qs.forEach((q, i) => {
      const y = 1.15 + i * 0.56;
      numBadge(s, 0.7, y + 0.04, i + 1);
      s.addText(q, {
        x: 1.32, y, w: 8.1, h: 0.5,
        fontSize: 12, fontFace: FONT.SANS,
        color: C.textDark, valign: "middle", margin: 0
      });
    });
    warnBar(s, "CKA 考点（域 4 存储 10%）：PV/PVC 绑定、RWO/RWX/RWOP、Retain/Delete、WaitForFirstConsumer、PVC 在线扩容与 Pending 排障。", 4.82);
  }
};
