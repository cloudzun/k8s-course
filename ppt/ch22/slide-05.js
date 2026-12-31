// slide-05.js — CRD 核心结构解剖
const { C, FONT, sectionTitle, codeBlock, card, slideFooter } = require("./common");
module.exports = {
  slideConfig: { type: "code", index: 5, title: "CRD 核心结构解剖" },
  createSlide(pres) {
    const s = pres.addSlide();
    sectionTitle(s, "CRD 核心结构解剖（v1）", C.bgLight, "注册新资源");

    codeBlock(s, 0.55, 1.08, 4.9, 4.02, [
      "apiVersion: apiextensions.k8s.io/v1",
      "kind: CustomResourceDefinition",
      "metadata:",
      "  name: backups.db.example.com  # ① <plural>.<group>",
      "spec:",
      "  group: db.example.com",
      "  scope: Namespaced             # 或 Cluster",
      "  names:",
      "    kind: Backup",
      "    plural: backups",
      "    shortNames: [\"bk\"]          # ② kubectl get bk",
      "  versions:",
      "  - name: v1alpha1",
      "    served: true",
      "    storage: true               # ③ 仅允许 1 个 true",
      "    subresources:",
      "      status: {}                # ④ 分离 spec/status",
      "    additionalPrinterColumns:   # ⑤ 自定义展示列",
      "    - { name: Target, jsonPath: .spec.targetService }",
      "    - { name: Phase,  jsonPath: .status.phase }",
      "    schema:",
      "      openAPIV3Schema:          # 入库前强类型校验",
      "        type: object",
      "        properties:",
      "          spec:",
      "            required: [\"targetService\", \"schedule\"]",
      "            properties:",
      "              retentionDays: { type: integer, minimum: 1, default: 7 }",
    ].join("\n"), 7.9);

    const pts = [
      { t: "① 命名与原生集成", d: "强制 <plural>.<group>；注册后天然获得 REST API、RBAC、Audit Log、Watch 与 etcd 存储。", c: C.primary },
      { t: "② 短名与打印列", d: "shortNames 支持 kubectl get bk；additionalPrinterColumns 让表格直观显示关键业务字段。", c: C.cyan },
      { t: "③ subresources.status", d: "生产黄金规范：分离 spec 与 status 更新通道与 RBAC，避免用户改 spec 覆盖状态。", c: C.accent },
      { t: "④ openAPIV3Schema", d: "所有对外版本必填；缺失字段或越界值在写入 etcd 前即被拒绝，default 自动补齐。", c: C.accentWarm },
      { t: "⑤ 两大就绪条件", d: "应用后必须检查 NamesAccepted: True 与 Established: True，方能接收 CR 读写。", c: C.secondary },
    ];
    pts.forEach((p, i) => {
      const y = 1.08 + i * 0.81;
      card(s, 5.65, y, 3.8, 0.72, p.c);
      s.addText(p.t, {
        x: 5.82, y: y + 0.08, w: 3.5, h: 0.22,
        fontSize: 10.5, fontFace: FONT.SANS, bold: true, color: C.textDark, margin: 0
      });
      s.addText(p.d, {
        x: 5.82, y: y + 0.3, w: 3.5, h: 0.38,
        fontSize: 8.8, fontFace: FONT.SANS, color: C.textBody, lineSpacingMultiple: 1.15, margin: 0
      });
    });

    slideFooter(s, "第 22 章 · 平台扩展与 GitOps 持续交付");
  }
};
