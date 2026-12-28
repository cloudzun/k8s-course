// ppt/shared/tokens.js — Kubernetes 课程统一现代云原生设计 Token (v3.0)
// 坐标系：LAYOUT_16x9 (10.0 x 5.625 in)
"use strict";

const CANVAS = {
  W: 10.0,
  H: 5.625,
  MARGIN_X: 0.55,
  CONTENT_W: 8.9,
  SAFE_BOTTOM: 5.45,
};

const SHAPE = {
  RECT: "rect",
  ROUND_RECT: "roundRect",
  ELLIPSE: "ellipse",
  LINE: "line",
  RIGHT_ARROW: "rightArrow",
  LEFT_ARROW: "leftArrow",
  DOWN_ARROW: "downArrow",
};

const FONT = {
  SANS: "Microsoft YaHei",
  MONO: "Consolas",
};

// 现代云原生配色体系（对标 K8s / CNCF 官网 + Stripe 质感，向后兼容旧键名）
const C = {
  // 品牌主色
  primary:     "326CE5", // Kubernetes 蓝
  primaryDark: "1E3A8A", // 深导航蓝
  primaryDeep: "0F172A", // 深岩蓝（封面/代码底）
  secondary:   "475569", // 现代石板灰蓝
  accent:      "059669", // 现代翡翠绿（结论/健康/正常路径）
  accentWarm:  "D97706", // 现代琥珀橙（警示/决策/外部）
  danger:      "DC2626", // 语义红（故障/禁止/EOL）
  gold:        "B45309", // 深琥珀点缀
  cyan:        "0284C7", // 云原生天青（网络/数据面强调）

  // 背景表面
  bgWhite:  "FFFFFF",
  bgLight:  "F8FAFC", // 云白微灰，内容页交替底
  bgCard:   "F1F5F9", // 浅灰蓝面板
  bgAccent: "ECFDF5", // 浅翡翠绿提示条
  bgWarn:   "FFFBEB", // 浅琥珀警示条
  bgDanger: "FEF2F2", // 浅红告警面板
  bgBlue:   "EFF6FF", // 浅天蓝主题面板
  bgCode:   "0F172A", // 深岩蓝代码块背景

  // 文本层级
  textDark:  "0F172A", // 主正文（高对比度）
  textBody:  "334155", // 常规说明
  textMid:   "64748B", // 副文/页脚/注释
  textLight: "FFFFFF", // 深底白字
  textMutedLight: "CBD5E1", // 深底浅灰字

  // 边框与深色背景
  border:      "DCE3EC",
  borderLight: "E2E8F0",
  darkBg:      "162E6E", // 深蓝渐变主底（封面/分隔页）
};

module.exports = { CANVAS, SHAPE, FONT, C };
