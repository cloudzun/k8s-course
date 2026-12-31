// slide-08.js — condition 常用字段与 output 格式
"use strict";
const { C, FONT, sectionTitle, card, pillTag, slideFooter } = require("./common");
module.exports = {
  slideConfig: { type: "table", index: 8, title: "condition 常用字段与 priority 分级" },
  createSlide(pres) {
    const s = pres.addSlide();
    sectionTitle(s, "condition 常用字段与 priority 分级", C.bgWhite, "高频速查");

    const hdr = { bold: true, color: C.textLight, fill: { color: C.primary }, align: "center", valign: "middle", fontFace: FONT.SANS, fontSize: 9.6 };
    const mkKey = (i) => ({ fill: { color: i % 2 ? C.bgWhite : C.bgCard }, fontFace: FONT.MONO, fontSize: 8.8, color: C.primaryDark, bold: true, valign: "middle" });
    const mkVal = (i) => ({ fill: { color: i % 2 ? C.bgWhite : C.bgCard }, fontFace: FONT.SANS, fontSize: 9, color: C.textDark, valign: "middle" });

    s.addTable([
      [{ text: "字段名", options: hdr }, { text: "含义与典型写法", options: hdr }],
      [{ text: "container.id", options: mkKey(0) }, { text: "宿主机固定为 host；容器内写 container.id != host", options: mkVal(0) }],
      [{ text: "container.image.repository", options: mkKey(1) }, { text: "镜像仓库名（不含 tag）精确匹配", options: mkVal(1) }],
      [{ text: "proc.name / proc.pname", options: mkKey(2) }, { text: "进程名与父进程名，识别异常派生链（nginx → sh）", options: mkVal(2) }],
      [{ text: "proc.cmdline / exepath", options: mkKey(3) }, { text: "完整命令行与绝对路径（防二进制改名伪造）", options: mkVal(3) }],
      [{ text: "fd.name / fd.sip / fd.sport", options: mkKey(4) }, { text: "文件路径或网络目标 IP/端口/协议（fd.l4proto）", options: mkVal(4) }],
      [{ text: "user.name / user.uid", options: mkKey(5) }, { text: "执行用户或 UID，如 user.uid = 0", options: mkVal(5) }],
      [{ text: "k8s.ns.name / k8s.pod.name", options: mkKey(6) }, { text: "命名空间与 Pod 名，精准收敛告警作用域", options: mkVal(6) }],
      [{ text: "evt.type / is_open_read", options: mkKey(7) }, { text: "系统调用类型（execve/openat/connect）与读写方向", options: mkVal(7) }],
    ], {
      fontFace: FONT.SANS, x: 0.55, y: 1.12, w: 5.55, colW: [2.25, 3.3],
      border: { type: "solid", pt: 0.5, color: C.border }, rowH: 0.41,
    });

    // 右侧：output + 运算符 + priority 三张小卡
    card(s, 6.28, 1.12, 3.17, 1.1, C.cyan);
    pillTag(s, 6.48, 1.24, 1.5, "output 格式", "ECFEFF", C.cyan);
    s.addText("CKS 考题常要求严格按指定逗号格式输出（如 %evt.time,%user.uid,%proc.name,%k8s.pod.name），核对空格与大小写完全一致。", {
      x: 6.48, y: 1.58, w: 2.8, h: 0.56,
      fontSize: 9.2, fontFace: FONT.SANS, color: C.textBody, valign: "middle", margin: 0, lineSpacingMultiple: 1.2,
    });

    card(s, 6.28, 2.34, 3.17, 1.1, C.accent);
    pillTag(s, 6.48, 2.46, 1.65, "运算符与防绕过", C.bgAccent, C.accent);
    s.addText("路径前缀集合推荐 pmatch（简洁高效）；防伪造结合 proc.exepath + proc.pname；网络连接结合 fd.sip / fd.sport。", {
      x: 6.48, y: 2.8, w: 2.8, h: 0.56,
      fontSize: 9.2, fontFace: FONT.SANS, color: C.textBody, valign: "middle", margin: 0, lineSpacingMultiple: 1.2,
    });

    card(s, 6.28, 3.56, 3.17, 1.56, C.accentWarm);
    pillTag(s, 6.48, 3.68, 1.8, "8 级 priority 路由", C.bgWarn, C.accentWarm);
    s.addText("• EMERGENCY / ALERT / CRITICAL\n  失陷信号 → 直推值班电话 / IM\n• ERROR / WARNING\n  高危异常 → 进安全工单队列\n• NOTICE / INFO / DEBUG\n  审计上下文 → 沉淀日志平台", {
      x: 6.48, y: 4.02, w: 2.8, h: 1.0,
      fontSize: 8.9, fontFace: FONT.SANS, color: C.textBody, valign: "middle", margin: 0, lineSpacingMultiple: 1.26,
    });

    s.addText("关键细节：判断文件读取时应同时限定 evt.is_open_read=true 或复用 open_read 宏，避免混入正常只写或探测事件。", {
      x: 0.55, y: 4.92, w: 5.55, h: 0.34,
      fontSize: 9.1, fontFace: FONT.SANS, color: C.textMid, valign: "middle", margin: 0,
    });
    slideFooter(s, "第 17 章 · 运行时威胁检测、审计溯源与应急取证");
  },
};
