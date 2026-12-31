// slide-12.js — 清理规范：先入口、再应用、后数据（archBox 重绘）
const { C, FONT, sectionTitle, archBox, arrowRight, codeBlock, warnBar, slideFooter } = require("./common");
module.exports = {
  slideConfig: { type: "content", index: 12, title: "清理规范：先入口后数据" },
  createSlide(pres) {
    const s = pres.addSlide();
    sectionTitle(s, "清理规范：先入口、再应用、后数据", C.bgWhite);

    archBox(s, 0.55, 1.25, 1.92, 1.32, "① 停入口与弹性", "删 HTTPRoute\n删 Gateway / HPA\n先切断外部流量", "blue");
    arrowRight(s, 2.53, 1.8, 0.34, "", C.primary);
    archBox(s, 2.93, 1.25, 1.92, 1.32, "② 删应用负载", "删 Deployment\n删 StatefulSet\n删 Service / PDB", "cyan");
    arrowRight(s, 4.91, 1.8, 0.34, "", C.cyan);
    archBox(s, 5.31, 1.25, 1.92, 1.32, "③ 审数据卷", "确认无需保留后\n再删 PVC\n（高危不可逆！）", "red");
    arrowRight(s, 7.29, 1.8, 0.34, "", C.danger);
    archBox(s, 7.69, 1.25, 1.76, 1.32, "④ 收尾凭据", "删 Secret / NP\n最后删 Namespace\n确认无残留对象", "slate");

    codeBlock(s, 0.55, 2.86, 8.9, 1.56,
      "# 推荐安全清理顺序（实验 11 Lab 5 对应 Gateway API 清单）\n" +
      "kubectl delete -f wordpress-gateway.yaml -n wordpress   # ① 入口\n" +
      "kubectl delete hpa,pdb -l app=wordpress -n wordpress    # ① 弹性与中断策略\n" +
      "kubectl delete deploy,sts,svc --all -n wordpress        # ② 应用与服务\n" +
      "kubectl delete pvc --all -n wordpress                   # ③ 确认已备份再执行！\n" +
      "kubectl delete ns wordpress                             # ④ 清理命名空间与 Secret",
      10.2);

    warnBar(s, "高危提醒：默认 local-path 回收策略为 Delete，删除 PVC 即物理删除数据——生产变更前务必先做备份！", 4.76);
    slideFooter(s, "第 18 章 综合实战：WordPress 全流程");
  }
};
