// slide-05.js — DRA 四对象协作链路架构图
const { C, SHAPE, FONT, sectionTitle, archBox, arrowRight, arrowDown, calloutBar, slideFooter } = require("./common");
module.exports = {
  slideConfig: { type: "diagram", index: 5, title: "DRA 四对象协作链路" },
  createSlide(pres) {
    const s = pres.addSlide();
    sectionTitle(s, "DRA 四对象协作链路（resource.k8s.io/v1）", C.bgLight, "核心架构");

    // 平台与厂商层
    s.addShape(SHAPE.ROUND_RECT, {
      x: 0.55, y: 1.06, w: 8.9, h: 1.12,
      rectRadius: 0.06, fill: { color: "EFF6FF" }, line: { color: C.primary, width: 1.1 }
    });
    s.addText("平台团队与硬件厂商 DRA 驱动（集群级）", {
      x: 0.72, y: 1.12, w: 4.2, h: 0.22,
      fontSize: 9.4, fontFace: FONT.SANS, bold: true, color: C.primaryDark, margin: 0
    });
    archBox(s, 0.75, 1.38, 3.85, 0.66, "DeviceClass  (类比 StorageClass)", "定义一类设备模板、驱动范围与默认约束", "blue");
    archBox(s, 5.4, 1.38, 3.85, 0.66, "ResourceSlice  (物理设备池清单)", "驱动上报每台设备型号 / 显存 / 拓扑 / 可分区组合", "cyan");

    // 向下连接
    arrowDown(s, 2.56, 2.22, 0.28, "默认约束", C.primary);
    arrowDown(s, 7.21, 2.22, 0.28, "上报可用设备", C.cyan);

    // 业务申领与调度层
    archBox(s, 0.55, 2.56, 2.5, 1.0, "ResourceClaimTemplate", "类比 volumeClaimTemplates\n按 Pod 自动派生并回收", "green");
    arrowRight(s, 3.1, 2.95, 0.34, "实例化", C.accent);
    archBox(s, 3.49, 2.56, 2.45, 1.0, "ResourceClaim", "类比 PVC · CEL 条件过滤\n支持同 Pod 多容器共享", "green");
    arrowRight(s, 5.99, 2.95, 0.34, "提交", C.accentWarm);
    archBox(s, 6.38, 2.56, 3.07, 1.0, "kube-scheduler", "Filter / Score / Reserve\n无重叠分区校验 + Binding conditions", "amber");

    // 底部 Pod 引用与生命周期
    s.addShape(SHAPE.ROUND_RECT, {
      x: 0.55, y: 3.74, w: 8.9, h: 0.84,
      rectRadius: 0.06, fill: { color: C.bgWhite }, line: { color: C.border, width: 1 }
    });
    const steps = [
      { t: "1. Pending", d: "Pod 通过 spec.resourceClaims\n引用申领单或模板" },
      { t: "2. Allocated", d: "调度器匹配 ResourceSlice\n并写入分配结果" },
      { t: "3. Binding Ready", d: "若配 Binding conditions\n等驱动完成初始化再绑定" },
      { t: "4. Deallocating", d: "Pod 销毁后自动解除预留\n并回收设备份额" },
    ];
    steps.forEach((st, i) => {
      const x = 0.7 + i * 2.18;
      s.addText(st.t, {
        x, y: 3.84, w: 2.02, h: 0.24,
        fontSize: 9.8, fontFace: FONT.SANS, bold: true, color: C.primaryDark, align: "center", margin: 0
      });
      s.addText(st.d, {
        x, y: 4.1, w: 2.02, h: 0.4,
        fontSize: 8.4, fontFace: FONT.SANS, color: C.textBody, align: "center", lineSpacingMultiple: 1.15, margin: 0
      });
    });

    calloutBar(s, "心智映射：DeviceClass ↔ StorageClass，ResourceClaim ↔ PVC，ResourceClaimTemplate ↔ volumeClaimTemplates。", 4.74);
    slideFooter(s, "第 24 章 · 云原生 AI 算力与异构调度（选修）");
  }
};
