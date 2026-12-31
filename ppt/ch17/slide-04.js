// slide-04.js — 静态防线的三大运行期盲区
"use strict";
const { C, FONT, sectionTitle, card, pillTag, calloutBar, slideFooter } = require("./common");
module.exports = {
  slideConfig: { type: "concept", index: 4, title: "静态防线的三大运行期盲区" },
  createSlide(pres) {
    const s = pres.addSlide();
    sectionTitle(s, "为什么静态扫描挡不住所有威胁？", C.bgWhite, "核心认知");

    // 左侧：部署前防线（Shift-Left）
    card(s, 0.6, 1.15, 3.05, 3.4, C.primary);
    pillTag(s, 0.85, 1.32, 1.75, "部署前 · Shift-Left", C.bgBlue, C.primary);
    s.addText("静态准入防线", {
      x: 0.85, y: 1.76, w: 2.55, h: 0.36,
      fontSize: 15, fontFace: FONT.SANS, bold: true, color: C.textDark, margin: 0,
    });
    const leftPts = [
      "• Trivy 镜像漏洞扫描",
      "• Cosign 镜像签名验证",
      "• PSA / CEL 准入策略校验",
      "• 回答同一个静态问题：",
      "  “这个工作负载能否启动？”",
    ];
    s.addText(leftPts.join("\n"), {
      x: 0.85, y: 2.22, w: 2.55, h: 2.1,
      fontSize: 11.4, fontFace: FONT.SANS, color: C.textBody,
      valign: "top", lineSpacingMultiple: 1.45, margin: 0,
    });

    // 右侧：三大运行期盲区卡片
    const blinds = [
      {
        tag: "盲区 01 · 0-Day",
        title: "零日漏洞绕过 CVE 扫描",
        desc: "框架反序列化或 RCE 漏洞在漏洞库收录前，镜像扫描器会亮起“0 高危漏洞”的绿灯。",
        color: C.danger,
        bg: C.bgDanger,
      },
      {
        tag: "盲区 02 · 凭据滥用",
        title: "合法身份被盗用横向移动",
        desc: "攻击者窃取 kubeconfig 或数据库密码，通过合法 kubectl exec 或正常 API 通道潜入。",
        color: C.accentWarm,
        bg: C.bgWarn,
      },
      {
        tag: "盲区 03 · 状态漂移",
        title: "运行期被动态植入恶意载荷",
        desc: "启动时镜像干净，运行期间被写入未知脚本、下载二进制或篡改关键配置与系统目录。",
        color: C.cyan,
        bg: "ECFEFF",
      },
    ];
    blinds.forEach((b, i) => {
      const y = 1.15 + i * 1.18;
      card(s, 3.92, y, 5.48, 1.04, b.color);
      pillTag(s, 4.16, y + 0.14, 1.55, b.tag, b.bg, b.color);
      s.addText(b.title, {
        x: 5.86, y: y + 0.12, w: 3.35, h: 0.32,
        fontSize: 12.8, fontFace: FONT.SANS, bold: true, color: C.textDark, valign: "middle", margin: 0,
      });
      s.addText(b.desc, {
        x: 4.16, y: y + 0.5, w: 5.05, h: 0.44,
        fontSize: 10.6, fontFace: FONT.SANS, color: C.textBody, valign: "middle", margin: 0, lineSpacingMultiple: 1.2,
      });
    });

    calloutBar(s, "核心认知：静态扫描抓“已知的坏东西”，运行时行为分析抓“正在发生的异常动作”——内核系统调用永远无法被用户态绕过。", 4.76);
    slideFooter(s, "第 17 章 · 运行时威胁检测、审计溯源与应急取证");
  },
};
