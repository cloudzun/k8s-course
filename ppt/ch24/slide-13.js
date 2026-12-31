// slide-13.js — 冷启动缓解、Dynamic Pods 与高频生产避坑
const { C, FONT, sectionTitle, card, slideFooter } = require("./common");
module.exports = {
  slideConfig: { type: "cases", index: 13, title: "冷启动、Dynamic Pods 与避坑" },
  createSlide(pres) {
    const s = pres.addSlide();
    sectionTitle(s, "冷启动缓解、Dynamic Pods 与生产避坑", C.bgLight, "实战与演进");

    // 左列：冷启动三招 + Dynamic Pods 前沿演进
    card(s, 0.55, 1.08, 4.3, 1.88, C.cyan);
    s.addText("大模型冷启动缓解工程清单", {
      x: 0.72, y: 1.18, w: 3.96, h: 0.25,
      fontSize: 10.8, fontFace: FONT.SANS, bold: true, color: C.primaryDark, margin: 0
    });
    s.addText("1. 权重与容器镜像解耦：数十 GB 权重严禁打入业务镜像，优先挂本地 NVMe 缓存、只读对象存储或分布式缓存。\n2. 节点镜像预热：利用 DaemonSet 或镜像流式拉取（Lazy Pulling）压缩节点拉起时间。\n3. 优雅缩容保护长连接：拉高 terminationGracePeriodSeconds 并配 preStop 摘流，防截断 SSE 流式输出。", {
      x: 0.72, y: 1.48, w: 3.96, h: 1.38,
      fontSize: 9.2, fontFace: FONT.SANS, color: C.textBody, lineSpacingMultiple: 1.28, margin: 0
    });

    card(s, 0.55, 3.12, 4.3, 1.88, C.accent);
    s.addText("前沿演进：Dynamic Pods（v1.39/v1.40 方向）", {
      x: 0.72, y: 3.22, w: 3.96, h: 0.25,
      fontSize: 10.8, fontFace: FONT.SANS, bold: true, color: "065F46", margin: 0
    });
    s.addText("• 原地弹性扩展：In-Place Pod Vertical Scaling（v1.38 GA）免重启调 CPU/内存，未来联动 DRA Consumable capacity 细粒度伸缩显存与算力。\n• Dynamic Pods 与快照恢复：探索运行态微调与容器快照快速拉起，在不触发沉重冷启动的前提下增减副本或热替故障 Worker（关注上游 KEP 演进）。", {
      x: 0.72, y: 3.52, w: 3.96, h: 1.36,
      fontSize: 9.2, fontFace: FONT.SANS, color: C.textBody, lineSpacingMultiple: 1.28, margin: 0
    });

    // 右列：3 大生产避坑微案例
    const pitfalls = [
      {
        t: "避坑 1 · GPU 碎片化（配额满、显存闲）",
        d: "现象：新服务报 Insufficient nvidia.com/gpu，显存总利用率却 < 35%。\n解法：短期静态 MIG + 节点池分级；中长期迁至 v1.38 DRA 分区/共享。",
        c: C.danger
      },
      {
        t: "避坑 2 · 多机训练死锁（16/16 满、Loss=0）",
        d: "现象：两任务各占 5/3 张卡，NCCL 一直等其余 Rank 超时。\n解法：先暂停一方释放资源；上线 Kueue / Volcano 配 minMember 准入。",
        c: C.accentWarm
      },
      {
        t: "避坑 3 · 升级 v1.38 kubelet 拒绝启动",
        d: "现象：报错 unknown feature gate: DynamicResourceAllocation。\n解法：清理残留历史门控后重启组件，升级前必查 apiserver / kubelet。",
        c: C.primary
      },
    ];
    pitfalls.forEach((pf, i) => {
      const y = 1.08 + i * 1.34;
      card(s, 5.1, y, 4.35, 1.22, pf.c);
      s.addText(pf.t, {
        x: 5.28, y: y + 0.1, w: 4.0, h: 0.25,
        fontSize: 10.4, fontFace: FONT.SANS, bold: true, color: pf.c, margin: 0
      });
      s.addText(pf.d, {
        x: 5.28, y: y + 0.4, w: 4.0, h: 0.72,
        fontSize: 9.1, fontFace: FONT.SANS, color: C.textBody, lineSpacingMultiple: 1.28, margin: 0
      });
    });

    slideFooter(s, "第 24 章 · 云原生 AI 算力与异构调度（选修）");
  }
};
