// slide-15.js — 真实入侵应急微案例
"use strict";
const { C, SHAPE, FONT, sectionTitle, card, pillTag, calloutBar, slideFooter } = require("./common");
module.exports = {
  slideConfig: { type: "case", index: 15, title: "真实生产入侵应急微案例" },
  createSlide(pres) {
    const s = pres.addSlide();
    sectionTitle(s, "生产微案例：Shell 读取 shadow 外连", C.bgLight, "真实复盘");

    // 顶部告警场景条
    s.addShape(SHAPE.ROUND_RECT, {
      x: 0.55, y: 1.06, w: 8.9, h: 0.72,
      rectRadius: 0.06, fill: { color: C.bgDanger }, line: { color: C.danger, width: 1 },
    });
    s.addText("凌晨 02:14 · 核心命名空间 prod / checkout-web-7d9c6（node2）8 秒内连发 3 条 Falco 告警：", {
      x: 0.75, y: 1.11, w: 8.5, h: 0.28,
      fontSize: 10.6, fontFace: FONT.SANS, bold: true, color: "991B1B", margin: 0,
    });
    s.addText("① WARNING: nginx 派生 /bin/sh   →   ② WARNING: uid=0 读取 /etc/shadow   →   ③ CRITICAL: 非白名单公网高位端口出站", {
      x: 0.75, y: 1.4, w: 8.5, h: 0.3,
      fontSize: 9.8, fontFace: FONT.SANS, color: C.textDark, margin: 0,
    });

    // 2x2 四步实战卡片
    const steps = [
      {
        x: 0.55, y: 1.94, color: C.accentWarm, bg: C.bgWarn, tag: "步骤 1 · 隔离止血（不删 Pod）",
        text: "为 Pod 追加隔离标签 security.example.com/quarantine=true，使其脱离 Service 负载均衡并命中全阻断 NetworkPolicy，切断外传同时保住现场。",
      },
      {
        x: 5.08, y: 1.94, color: C.primary, bg: C.bgBlue, tag: "步骤 2 · node2 现场取证",
        text: "crictl ps / inspect 提取宿主机 PID 48219；查 /proc/48219/cmdline、environ 与挂载；用 lsof -nP 与 nsenter ss -tupn 确认异常外连目标 IP。",
      },
      {
        x: 0.55, y: 3.34, color: C.cyan, bg: "ECFEFF", tag: "步骤 3 · Audit 日志跨层溯源",
        text: "检索 02:00–02:20 审计日志：无 pods/exec 记录（排除内部账号盗用），但发现默认 SA 多次 403；结合业务日志锁定未打补丁的依赖组件 RCE。",
      },
      {
        x: 5.08, y: 3.34, color: C.accent, bg: C.bgAccent, tag: "步骤 4 · 根除与纵深加固",
        text: "重构建补丁镜像并轮换全部凭据；开启 readOnlyRootFilesystem + 最小 emptyDir、nonRoot、drop ALL、关 SA 自动挂载、默认拒绝 Egress 与 Trivy 扫描。",
      },
    ];
    steps.forEach((st) => {
      card(s, st.x, st.y, 4.37, 1.24, st.color);
      pillTag(s, st.x + 0.2, st.y + 0.14, 2.35, st.tag, st.bg, st.color);
      s.addText(st.text, {
        x: st.x + 0.2, y: st.y + 0.5, w: 3.98, h: 0.64,
        fontSize: 9.6, fontFace: FONT.SANS, color: C.textBody,
        valign: "middle", margin: 0, lineSpacingMultiple: 1.24,
      });
    });

    calloutBar(s, "15 分钟闭环关键：Falco 毫秒级捕获 → 隔离保现场取证 → Audit 日志排除内部 exec 锁定外部 RCE——直接删 Pod 就全丢了。", 4.76);
    slideFooter(s, "第 17 章 · 运行时威胁检测、审计溯源与应急取证");
  },
};
