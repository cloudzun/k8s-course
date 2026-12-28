// slide-20.js — 2.3.2/2.3.3 控制循环（重构矢量流程 + 修复底部越界）
const { C, FONT, sectionTitle, archBox, arrowRight, card, calloutBar } = require("./common");
module.exports = {
  slideConfig: { type: "diagram", index: 20, title: "控制循环" },
  createSlide(pres) {
    const s = pres.addSlide();
    sectionTitle(s, "控制循环（Control Loop）", C.bgWhite, "核心引擎");

    // 三步调和流程
    archBox(s, 0.6, 1.35, 2.55, 1.3, "① 观察当前状态", "Informer / Watch 订阅\nAPI Server 资源事件", "blue");
    arrowRight(s, 3.22, 1.88, 0.48, "事件入队", C.primary);
    archBox(s, 3.78, 1.35, 2.45, 1.3, "② 对比期望差异", "Desired (spec)\nvs Current (status)", "amber");
    arrowRight(s, 6.3, 1.88, 0.48, "有差异", C.accentWarm);
    archBox(s, 6.86, 1.35, 2.54, 1.3, "③ 执行调和动作", "创建 / 删除 / 更新对象\n推动趋近期望状态", "green");

    // 闭环回路提示条
    s.addText("↺  状态一致则继续观察；执行调和后同样回到 ① 观察（无限循环永不停止）", {
      x: 0.6, y: 2.82, w: 8.8, h: 0.34,
      fontSize: 11, fontFace: FONT.SANS, bold: true, color: C.secondary, align: "center", valign: "middle", margin: 0
    });

    // 控制器内部组成卡片
    card(s, 0.6, 3.32, 8.8, 1.32, C.primary);
    s.addText("控制器内部三件套（所有内置控制器与第三方 Operator 通用模式）", {
      x: 0.88, y: 3.44, w: 8.2, h: 0.34,
      fontSize: 13, fontFace: FONT.SANS, bold: true, color: C.primaryDark, margin: 0
    });
    s.addText("• Informer / Reflector：Watch 监听变更并维护本地缓存，降低 API Server 压力\n• WorkQueue：将变化对象的 Key 去重、限速排队\n• Worker（Reconciler）：取出对象对比 spec 与 status，执行幂等调和", {
      x: 0.88, y: 3.82, w: 8.2, h: 0.76,
      fontSize: 11, fontFace: FONT.SANS, color: C.textBody, lineSpacingMultiple: 1.28, margin: 0
    });

    calloutBar(s, "自愈（删了自动补）与弹性（改 replicas 自动扩缩）本质上是同一套控制循环引擎。", 4.86);
  }
};
