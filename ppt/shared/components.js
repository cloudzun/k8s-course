// ppt/shared/components.js — 统一课件组件库（兼容旧 API + 现代云原生增强组件）
"use strict";
const { CANVAS, SHAPE, FONT, C } = require("./tokens");

// 轻柔和阴影
const mkSh = () => ({
  type: "outer",
  color: "0F172A",
  blur: 8,
  offset: 2,
  angle: 135,
  opacity: 0.08,
});

// 顶部/底部强调条
function topAccentBar(s, color) {
  s.addShape(SHAPE.RECT, {
    x: 0, y: 0, w: CANVAS.W, h: 0.06,
    fill: { color: color || C.primary },
  });
}

function bottomAccentBar(s, color) {
  s.addShape(SHAPE.RECT, {
    x: 0, y: CANVAS.H - 0.06, w: CANVAS.W, h: 0.06,
    fill: { color: color || C.cyan },
  });
}

// 页脚（章节标识 + 课程名，克制不抢视觉）
function slideFooter(s, label, dark) {
  const fg = dark ? C.textMutedLight : C.textMid;
  s.addText(label || "Kubernetes 容器云原生实战课程 · v3.0 (K8s v1.38)", {
    x: 0.6, y: 5.34, w: 8.8, h: 0.22,
    fontSize: 8.5, fontFace: FONT.SANS, color: fg,
    align: "right", valign: "middle", margin: 0,
  });
}

// 内容页标题 + 强调色线（可选右上角标签徽章）
function sectionTitle(s, title, bgColor, badgeText) {
  s.background = { color: bgColor || C.bgWhite };
  topAccentBar(s, C.primary);
  s.addText(title, {
    x: 0.6, y: 0.26, w: badgeText ? 6.8 : 8.8, h: 0.58,
    fontSize: 24, fontFace: FONT.SANS,
    bold: true, color: C.textDark, margin: 0, valign: "middle",
  });
  s.addShape(SHAPE.RECT, {
    x: 0.6, y: 0.88, w: 0.9, h: 0.04,
    fill: { color: C.primary },
  });
  s.addShape(SHAPE.RECT, {
    x: 1.56, y: 0.88, w: 0.28, h: 0.04,
    fill: { color: C.cyan },
  });
  if (badgeText) {
    pillTag(s, 7.65, 0.36, 1.75, badgeText, C.bgBlue, C.primary);
  }
}

// 胶囊标签
function pillTag(s, x, y, w, text, bgColor, textColor) {
  s.addShape(SHAPE.ROUND_RECT, {
    x, y, w, h: 0.3,
    rectRadius: 0.15,
    fill: { color: bgColor || C.bgBlue },
    line: { color: textColor || C.primary, width: 0.75 },
  });
  s.addText(text, {
    x, y, w, h: 0.3,
    fontSize: 9.5, fontFace: FONT.SANS, bold: true,
    color: textColor || C.primary, align: "center", valign: "middle", margin: 0,
  });
}

// 数字圆标
function numBadge(s, x, y, num, color) {
  s.addShape(SHAPE.ELLIPSE, {
    x, y, w: 0.42, h: 0.42,
    fill: { color: color || C.primary },
  });
  s.addText(String(num).padStart(2, "0"), {
    x, y, w: 0.42, h: 0.42,
    fontSize: 13, fontFace: FONT.SANS,
    color: C.textLight, bold: true,
    align: "center", valign: "middle", margin: 0,
  });
}

// 现代卡片（微边框 + 轻阴影 + 左侧色条）
function card(s, x, y, w, h, stripColor) {
  s.addShape(SHAPE.ROUND_RECT, {
    x, y, w, h,
    rectRadius: 0.06,
    fill: { color: C.bgWhite },
    line: { color: C.borderLight, width: 0.75 },
    shadow: mkSh(),
  });
  s.addShape(SHAPE.RECT, {
    x, y: y + 0.04, w: 0.06, h: Math.max(0.1, h - 0.08),
    fill: { color: stripColor || C.primary },
  });
}

// 底部结论调用条（自动安全钳位，彻底杜绝底部越界）
function calloutBar(s, text, y, color) {
  const bh = 0.46;
  const by = Math.min(y || 4.76, CANVAS.SAFE_BOTTOM - bh);
  s.addShape(SHAPE.ROUND_RECT, {
    x: 0.6, y: by, w: 8.8, h: bh,
    rectRadius: 0.06,
    fill: { color: color || C.bgAccent },
    line: { color: "BBF7D0", width: 0.75 },
  });
  s.addShape(SHAPE.RECT, {
    x: 0.6, y: by + 0.04, w: 0.06, h: bh - 0.08,
    fill: { color: C.accent },
  });
  s.addText(text, {
    x: 0.82, y: by, w: 8.42, h: bh,
    fontSize: 11.5, fontFace: FONT.SANS,
    color: C.textDark, valign: "middle", margin: 0,
  });
}

// 底部警示条（琥珀风，自动安全钳位）
function warnBar(s, text, y) {
  const bh = 0.46;
  const by = Math.min(y || 4.76, CANVAS.SAFE_BOTTOM - bh);
  s.addShape(SHAPE.ROUND_RECT, {
    x: 0.6, y: by, w: 8.8, h: bh,
    rectRadius: 0.06,
    fill: { color: C.bgWarn },
    line: { color: "FDE68A", width: 0.75 },
  });
  s.addShape(SHAPE.RECT, {
    x: 0.6, y: by + 0.04, w: 0.06, h: bh - 0.08,
    fill: { color: C.accentWarm },
  });
  s.addText(text, {
    x: 0.82, y: by, w: 8.42, h: bh,
    fontSize: 11.5, fontFace: FONT.SANS,
    color: C.textDark, valign: "middle", margin: 0,
  });
}

// 分隔页（现代深蓝科技风：装饰几何块 + 大节号 + 节标题 + 要点）
function divider(s, num, title, points) {
  s.background = { color: C.darkBg };
  topAccentBar(s, C.cyan);
  bottomAccentBar(s, C.primary);
  // 右侧微透明装饰条
  s.addShape(SHAPE.RECT, {
    x: 9.25, y: 0.06, w: 0.75, h: 5.505,
    fill: { color: "1E3A8A" },
  });
  s.addShape(SHAPE.RECT, {
    x: 0.8, y: 1.0, w: 0.06, h: 2.0,
    fill: { color: C.cyan },
  });
  s.addText(num, {
    x: 1.15, y: 0.85, w: 2.8, h: 0.85,
    fontSize: 42, fontFace: FONT.SANS, bold: true,
    color: "93C5FD", margin: 0,
  });
  s.addText(title, {
    x: 1.15, y: 1.78, w: 7.7, h: 0.78,
    fontSize: 28, fontFace: FONT.SANS, bold: true,
    color: C.textLight, margin: 0,
  });
  let y = 2.85;
  (points || []).forEach((pt) => {
    s.addText("▸  " + pt, {
      x: 1.2, y, w: 7.7, h: 0.44,
      fontSize: 14.5, fontFace: FONT.SANS,
      color: "E2E8F0", margin: 0, valign: "middle",
    });
    y += 0.48;
  });
}

// 强调结论卡片
function bigCallout(s, text, y, h) {
  const by = y || 2.1, bh = h || 1.2;
  s.addShape(SHAPE.ROUND_RECT, {
    x: 0.6, y: by, w: 8.8, h: bh,
    rectRadius: 0.08,
    fill: { color: C.bgBlue },
    line: { color: "BFDBFE", width: 1 },
    shadow: mkSh(),
  });
  s.addShape(SHAPE.RECT, {
    x: 0.6, y: by + 0.06, w: 0.08, h: bh - 0.12,
    fill: { color: C.primary },
  });
  s.addText(text, {
    x: 0.95, y: by, w: 8.2, h: bh,
    fontSize: 19, fontFace: FONT.SANS, bold: true,
    color: C.primaryDark, valign: "middle", margin: 0,
  });
}

// 暗色代码块（带顶部装饰栏 + 等宽字体）
function codeBlock(s, x, y, w, h, code, size) {
  s.addShape(SHAPE.ROUND_RECT, {
    x, y, w, h,
    rectRadius: 0.08,
    fill: { color: C.bgCode },
    line: { color: "1E293B", width: 0.75 },
    shadow: mkSh(),
  });
  // 顶部装饰彩点
  const dotY = y + 0.11;
  s.addShape(SHAPE.ELLIPSE, { x: x + 0.14, y: dotY, w: 0.09, h: 0.09, fill: { color: "EF4444" } });
  s.addShape(SHAPE.ELLIPSE, { x: x + 0.28, y: dotY, w: 0.09, h: 0.09, fill: { color: "F59E0B" } });
  s.addShape(SHAPE.ELLIPSE, { x: x + 0.42, y: dotY, w: 0.09, h: 0.09, fill: { color: "10B981" } });
  const padTop = h > 1.0 ? 0.28 : 0.08;
  s.addText(code, {
    x: x + 0.18, y: y + padTop, w: w - 0.36, h: Math.max(0.25, h - padTop - 0.06),
    fontSize: size || 11.5, fontFace: FONT.MONO,
    color: "E2E8F0", valign: "top", margin: 0, lineSpacingMultiple: 1.22,
  });
}

// 架构节点框（用于架构图 / 流程图，配色语义统一）
function archBox(s, x, y, w, h, title, desc, theme) {
  const palettes = {
    blue:   { fill: "EFF6FF", border: "326CE5", title: "1E3A8A" },
    green:  { fill: "ECFDF5", border: "059669", title: "065F46" },
    amber:  { fill: "FFFBEB", border: "D97706", title: "92400E" },
    red:    { fill: "FEF2F2", border: "DC2626", title: "991B1B" },
    slate:  { fill: "F8FAFC", border: "64748B", title: "1E293B" },
    cyan:   { fill: "ECFEFF", border: "0284C7", title: "075985" },
  };
  const p = palettes[theme || "blue"] || palettes.blue;
  s.addShape(SHAPE.ROUND_RECT, {
    x, y, w, h,
    rectRadius: 0.08,
    fill: { color: p.fill },
    line: { color: p.border, width: 1.25 },
    shadow: mkSh(),
  });
  if (desc) {
    s.addText(title, {
      x: x + 0.1, y: y + 0.08, w: w - 0.2, h: Math.min(0.32, h * 0.4),
      fontSize: 12, fontFace: FONT.SANS, bold: true,
      color: p.title, align: "center", valign: "middle", margin: 0,
    });
    s.addText(desc, {
      x: x + 0.1, y: y + Math.min(0.38, h * 0.42), w: w - 0.2, h: h - Math.min(0.44, h * 0.46),
      fontSize: 10, fontFace: FONT.SANS,
      color: C.textBody, align: "center", valign: "middle", margin: 0, lineSpacingMultiple: 1.2,
    });
  } else {
    s.addText(title, {
      x: x + 0.1, y: y + 0.06, w: w - 0.2, h: h - 0.12,
      fontSize: 11.5, fontFace: FONT.SANS, bold: true,
      color: p.title, align: "center", valign: "middle", margin: 0, lineSpacingMultiple: 1.2,
    });
  }
}

// 矢量右箭头 + 可选标注
function arrowRight(s, x, y, w, label, color) {
  const c = color || C.primary;
  s.addShape(SHAPE.RIGHT_ARROW, {
    x, y, w: w || 0.42, h: 0.22,
    fill: { color: c },
  });
  if (label) {
    s.addText(label, {
      x: x - 0.25, y: y - 0.24, w: (w || 0.42) + 0.5, h: 0.22,
      fontSize: 9, fontFace: FONT.SANS, bold: true,
      color: c, align: "center", valign: "middle", margin: 0,
    });
  }
}

// 矢量下箭头 + 可选标注
function arrowDown(s, x, y, h, label, color) {
  const c = color || C.primary;
  s.addShape(SHAPE.DOWN_ARROW, {
    x, y, w: 0.22, h: h || 0.34,
    fill: { color: c },
  });
  if (label) {
    s.addText(label, {
      x: x + 0.26, y: y + 0.02, w: 1.6, h: h || 0.3,
      fontSize: 9, fontFace: FONT.SANS, bold: true,
      color: c, align: "left", valign: "middle", margin: 0,
    });
  }
}

// 矢量左箭头 + 可选标注
function arrowLeft(s, x, y, w, label, color) {
  const c = color || C.primary;
  s.addShape(SHAPE.LEFT_ARROW, {
    x, y, w: w || 0.42, h: 0.22,
    fill: { color: c },
  });
  if (label) {
    s.addText(label, {
      x: x - 0.35, y: y - 0.24, w: (w || 0.42) + 0.7, h: 0.22,
      fontSize: 9, fontFace: FONT.SANS, bold: true,
      color: c, align: "center", valign: "middle", margin: 0,
    });
  }
}

module.exports = {
  CANVAS,
  SHAPE,
  FONT,
  C,
  mkSh,
  topAccentBar,
  bottomAccentBar,
  slideFooter,
  sectionTitle,
  pillTag,
  numBadge,
  card,
  calloutBar,
  warnBar,
  divider,
  bigCallout,
  codeBlock,
  archBox,
  arrowRight,
  arrowLeft,
  arrowDown,
};
