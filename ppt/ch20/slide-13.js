// slide-13.js — 典型故障图谱（12 类高频速查表）
const { C, FONT, sectionTitle, calloutBar, slideFooter } = require("./common");
module.exports = {
  slideConfig: { type: "table", index: 13, title: "典型故障图谱速查表" },
  createSlide(pres) {
    const s = pres.addSlide();
    sectionTitle(s, "典型故障图谱（现象 → 第一步 → 根因 → 修复）", C.bgWhite, "考场速查");
    const hdr = { bold: true, color: C.textLight, fill: { color: C.primaryDark }, align: "center", valign: "middle", fontFace: FONT.SANS, fontSize: 10 };
    const celA = { fill: { color: C.bgCard }, fontFace: FONT.SANS, fontSize: 9, color: C.textDark, valign: "middle" };
    const celB = { fill: { color: C.bgWhite }, fontFace: FONT.SANS, fontSize: 9, color: C.textDark, valign: "middle" };
    const mkF = (i) => ({ fill: { color: i % 2 ? C.bgWhite : C.bgCard }, fontFace: FONT.MONO, fontSize: 8.8, color: C.primaryDark, bold: true, valign: "middle" });
    const data = [
      ["Pending", "describe pod", "资源不足 / 污点 / 亲和", "扩容 / 改调度规则"],
      ["ImagePullBackOff", "describe pod", "镜像名错 / 缺 pullSecret", "修正名或配凭据"],
      ["CrashLoop (1)", "logs --previous", "配置缺失 / DB 连不上", "修配置或依赖"],
      ["CrashLoop (137)", "describe pod", "OOMKilled 超内存 limit", "调大 limit / 查泄漏"],
      ["CrashLoop (127)", "describe pod", "镜像缺 bash / 命令错", "改 /bin/sh / 核路径"],
      ["Service 503", "get endpointslice", "selector 拼错后端为空", "对齐 Service/Pod 标签"],
      ["DNS 解析失败", "exec -- nslookup", "CoreDNS 异常 / 缺 53 放行", "修 CoreDNS / 策略"],
      ["Node NotReady", "describe node", "kubelet 挂 / DiskPressure", "启服务 / 清理磁盘"],
      ["PVC Pending", "describe pvc", "PV 不匹配 / SC 名称错", "补 PV / 修正 SC"],
      ["FailedMount", "describe pod", "Multi-Attach / 权限异常", "修正挂载模式与权限"],
      ["exceeded quota", "get resourcequota", "命名空间配额耗尽", "清理对象 / 调配额"],
      ["Forbidden", "auth can-i", "RBAC 缺 RoleBinding", "补绑定或最小权限"],
    ];
    const rows = [[{ text: "故障现象", options: hdr }, { text: "第一步命令", options: hdr }, { text: "高频根因", options: hdr }, { text: "修复方向", options: hdr }]];
    data.forEach((d, i) => {
      const c = i % 2 ? celB : celA;
      rows.push([{ text: d[0], options: mkF(i) }, { text: d[1], options: c }, { text: d[2], options: c }, { text: d[3], options: c }]);
    });
    s.addTable(rows, {
      fontFace: FONT.SANS,
      x: 0.55, y: 1.06, w: 8.9, colW: [1.75, 1.8, 2.95, 2.4],
      border: { type: "solid", pt: 0.5, color: C.border },
      rowH: 0.27,
    });
    calloutBar(s, "记忆法：这 12 类高频故障覆盖 90% 的日常运维与 CKA 域 5 考题，核心入口始终是 Events + Logs。", 4.78);
    slideFooter(s, "第 20 章 · 故障排查与可靠性");
  }
};
