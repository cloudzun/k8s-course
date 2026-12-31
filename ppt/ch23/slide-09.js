// slide-09.js — 扩展层：HPA + 多副本与存储边界
const { C, FONT, sectionTitle, card, warnBar, slideFooter } = require("./common");
module.exports = {
  slideConfig: { type: "content", index: 9, title: "扩展层：HPA 与存储边界" },
  createSlide(pres) {
    const s = pres.addSlide();
    sectionTitle(s, "扩展层：HPA + 多副本（与存储访问模式边界）", C.bgLight);

    card(s, 0.6, 1.2, 4.25, 1.45, C.primary);
    s.addText("① 手动扩展多副本（第 5 章）", { x: 0.9, y: 1.32, w: 3.75, h: 0.32, fontSize: 12.6, fontFace: FONT.SANS, bold: true, color: C.primaryDark, margin: 0 });
    s.addText("kubectl scale deploy wordpress --replicas=5\n→ 副本增至 5，Service 自动在多 Pod 间均衡流量", {
      x: 0.9, y: 1.7, w: 3.75, h: 0.78, fontSize: 10.6, fontFace: FONT.MONO, color: C.textBody, lineSpacingMultiple: 1.35, margin: 0
    });

    card(s, 5.15, 1.2, 4.25, 1.45, C.accent);
    s.addText("② HPA 自动扩缩（第 7 章）", { x: 5.45, y: 1.32, w: 3.75, h: 0.32, fontSize: 12.6, fontFace: FONT.SANS, bold: true, color: C.accent, margin: 0 });
    s.addText("kubectl autoscale deploy wordpress \\\n  --cpu=60% --min=2 --max=5   # 新语法", {
      x: 5.45, y: 1.7, w: 3.75, h: 0.78, fontSize: 10.4, fontFace: FONT.MONO, color: C.textBody, lineSpacingMultiple: 1.35, margin: 0
    });

    card(s, 0.6, 2.88, 8.8, 1.62, C.accentWarm);
    s.addText("⚠ 存储选型边界：local-path（RWO）vs 生产共享存储（RWX）", { x: 0.9, y: 3.02, w: 8.2, h: 0.34, fontSize: 12.8, fontFace: FONT.SANS, bold: true, color: C.gold, margin: 0 });
    s.addText(
      "• 实验环境使用 local-path（ReadWriteOnce）：同一份 wordpress-pvc 仅能挂载到单一节点，因此多副本须同节点运行。\n" +
      "• 跨节点生产高可用方案：① 挂载 RWX 共享存储（NFS / CephFS / 云文件存储）；或 ② 静态资源/上传文件外置到对象存储（S3 / GCS / MinIO），让 Web 层彻底无状态化。",
      { x: 0.9, y: 3.44, w: 8.2, h: 0.92, fontSize: 11.2, fontFace: FONT.SANS, color: C.textBody, lineSpacingMultiple: 1.36, margin: 0 }
    );

    warnBar(s, "架构铁律：存储访问模式（RWO vs RWX）决定了无状态前端是否真正具备跨节点水平扩展能力。", 4.76);
    slideFooter(s, "第 23 章 综合实战：WordPress 全流程");
  }
};
