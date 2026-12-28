// slide-11.js — RBAC 四对象关系图与 Group 绑定机制
const { C, SHAPE, FONT, sectionTitle, archBox, arrowRight, codeBlock, calloutBar } = require("./common");
module.exports = {
  slideConfig: { type: "diagram", index: 11, title: "RBAC 四对象关系图" },
  createSlide(pres) {
    const s = pres.addSlide();
    sectionTitle(s, "RBAC 四对象关系图与 Group 绑定机制", C.bgWhite, "CKA 必考");

    // 三列分组背景框
    const cols = [
      { x: 0.55, w: 2.55, title: "Subject（谁？）", fill: "FFFBEB", line: C.accentWarm, tc: "92400E" },
      { x: 3.45, w: 2.95, title: "Binding（怎么绑 · 决定范围）", fill: "EFF6FF", line: C.primary, tc: C.primaryDark },
      { x: 6.75, w: 2.7, title: "Role（能干什么 · rules）", fill: "ECFDF5", line: C.accent, tc: "065F46" },
    ];
    cols.forEach((c) => {
      s.addShape(SHAPE.ROUND_RECT, {
        x: c.x, y: 1.08, w: c.w, h: 2.48,
        rectRadius: 0.06, fill: { color: c.fill }, line: { color: c.line, width: 1.25 }
      });
      s.addText(c.title, {
        x: c.x + 0.1, y: 1.14, w: c.w - 0.2, h: 0.24,
        fontSize: 9.8, fontFace: FONT.SANS, bold: true, color: c.tc, align: "center", margin: 0
      });
    });

    // 左列：Subject
    archBox(s, 0.72, 1.48, 2.21, 0.54, "User（人）", "例：train / oidc:alice", "amber");
    archBox(s, 0.72, 2.13, 2.21, 0.54, "Group（用户组）", "例：devs / corp:ops", "amber");
    archBox(s, 0.72, 2.78, 2.21, 0.62, "ServiceAccount", "system:serviceaccount:dev:ci", "amber");

    // 中列：Binding
    archBox(s, 3.63, 1.54, 2.59, 0.84, "RoleBinding", "命名空间级绑定\n权限仅在本 Namespace 生效", "blue");
    archBox(s, 3.63, 2.54, 2.59, 0.84, "ClusterRoleBinding", "集群级绑定\n全集群生效（含集群资源）", "blue");

    // 右列：Role
    archBox(s, 6.92, 1.54, 2.36, 0.84, "Role", "命名空间级规则集合\nPod / Service / CM", "green");
    archBox(s, 6.92, 2.54, 2.36, 0.84, "ClusterRole", "全集群 / 集群级资源\nNode / PV / Namespace", "green");

    // 列间矢量箭头
    arrowRight(s, 3.13, 2.22, 0.3, "", C.accentWarm);
    arrowRight(s, 6.43, 1.84, 0.29, "✓ 绑定", C.accent);
    arrowRight(s, 6.43, 2.84, 0.29, "✓ 绑定", C.accent);

    // 关键交叉连线说明胶囊（替代复杂斜线，更清晰易读）
    s.addShape(SHAPE.ROUND_RECT, {
      x: 3.63, y: 3.66, w: 5.82, h: 0.36, rectRadius: 0.08,
      fill: { color: C.bgCard }, line: { color: C.border, width: 0.75 }
    });
    s.addText("交叉组合：RoleBinding → ClusterRole ✅（范围收窄到本 ns）  |  ClusterRoleBinding → Role ❌（非法报错）", {
      x: 3.7, y: 3.66, w: 5.68, h: 0.36,
      fontSize: 9.2, fontFace: FONT.SANS, bold: true, color: C.primaryDark, align: "center", valign: "middle", margin: 0
    });
    s.addShape(SHAPE.ROUND_RECT, {
      x: 0.55, y: 3.66, w: 2.9, h: 0.36, rectRadius: 0.08,
      fill: { color: C.bgBlue }, line: { color: C.primary, width: 0.75 }
    });
    s.addText("内置特权组：system:masters", {
      x: 0.62, y: 3.66, w: 2.76, h: 0.36,
      fontSize: 9.2, fontFace: FONT.MONO, bold: true, color: C.primaryDark, align: "center", valign: "middle", margin: 0
    });

    // 底部 Group 绑定示例
    codeBlock(s, 0.55, 4.12, 8.9, 0.6,
`kubectl create clusterrolebinding devs-readonly --clusterrole=view --group=devs
# 内置特殊组：system:authenticated（全部已认证） | system:serviceaccounts:<ns>（该 ns 全部 SA）`, 9.3);

    calloutBar(s, "核心口诀：Role/ClusterRole 定“权限清单”，RoleBinding/ClusterRoleBinding 定“生效范围”——生产优先对 Group 授权。", 4.86);
  }
};
