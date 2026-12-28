// slide-33.js — 2.6.2 写请求旅程（两行可视化接力流）
const { C, FONT, sectionTitle, archBox, arrowRight, arrowDown, calloutBar } = require("./common");
module.exports = {
  slideConfig: { type: "process", index: 33, title: "旅程二：写请求" },
  createSlide(pres) {
    const s = pres.addSlide();
    sectionTitle(s, "旅程二：kubectl apply 创建 Deployment", C.bgLight, "组件协作走查");

    // 第一行（1 -> 2 -> 3 -> 4）
    archBox(s, 0.55, 1.32, 1.9, 1.3, "① kubectl", "提交 Deployment\n期望状态 YAML", "amber");
    arrowRight(s, 2.5, 1.86, 0.35, "", C.primary);
    archBox(s, 2.9, 1.32, 2.0, 1.3, "② API Server", "认证 → 授权 → 准入\n写入 etcd 并广播", "blue");
    arrowRight(s, 4.95, 1.86, 0.35, "Watch", C.primary);
    archBox(s, 5.35, 1.32, 1.85, 1.3, "③ Deploy 控制器", "调和创建子对象\nReplicaSet", "blue");
    arrowRight(s, 7.25, 1.86, 0.35, "Watch", C.primary);
    archBox(s, 7.65, 1.32, 1.8, 1.3, "④ RS 控制器", "按 replicas=3\n创建 3 个 Pod", "blue");

    // 向下折返箭头
    arrowDown(s, 8.44, 2.68, 0.36, "", C.primary);

    // 第二行（从右往左或清晰左到右：⑤ -> ⑥ -> ⑦）
    archBox(s, 6.75, 3.12, 2.7, 1.3, "⑤ kube-scheduler", "过滤 + 打分选节点\n回写 Pod.spec.nodeName", "cyan");
    s.addText("← Watch 通知", {
      x: 5.75, y: 3.6, w: 0.98, h: 0.3,
      fontSize: 9.5, fontFace: FONT.SANS, bold: true, color: C.accent, align: "center", margin: 0
    });
    archBox(s, 3.35, 3.12, 2.38, 1.3, "⑥ kubelet + CRI", "调 containerd 建 pause\n拉镜像、启动业务容器", "green");
    s.addText("← 回写状态", {
      x: 2.38, y: 3.6, w: 0.94, h: 0.3,
      fontSize: 9.5, fontFace: FONT.SANS, bold: true, color: C.accent, align: "center", margin: 0
    });
    archBox(s, 0.55, 3.12, 1.82, 1.3, "⑦ 状态闭环", "上报 Running + IP\n写入 etcd 达成期望", "green");

    calloutBar(s, "全程通过 API Server + Watch 异步接力，组件间零直连——每个组件只盯上游状态、只改自己的字段。", 4.82);
  }
};
