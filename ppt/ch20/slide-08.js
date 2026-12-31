// slide-08.js — 五大经典故障速查全景图（archBox + 矢量分流重绘）
const { C, FONT, sectionTitle, archBox, arrowDown, calloutBar, slideFooter } = require("./common");
module.exports = {
  slideConfig: { type: "diagram", index: 8, title: "五大经典故障速查" },
  createSlide(pres) {
    const s = pres.addSlide();
    sectionTitle(s, "五大经典故障速查全景图", C.bgLight, "CKA 高频必考");

    // 顶层入口节点
    archBox(s, 2.7, 1.06, 4.6, 0.54, "发现集群或业务异常（kubectl get nodes / pods -A）", "", "slate");

    // 5 条向下箭头
    [1.26, 3.06, 4.86, 6.66, 8.46].forEach((ax) => arrowDown(s, ax, 1.64, 0.28, "", C.primary));

    // 五大经典故障卡片（archBox）
    const faults = [
      {
        x: 0.55, t: "① Pending", th: "amber",
        d: "含义：未调度成功\n\n第一命令：\ndescribe pod\n\n高频根因：\n• CPU/内存不足\n• 污点/亲和不匹配\n• PVC 未 Bound\n• 配额超限"
      },
      {
        x: 2.35, t: "② ImagePull", th: "red",
        d: "含义：拉镜像失败\n\n第一命令：\ndescribe pod\n\n高频根因：\n• 镜像名/Tag 拼错\n• 私有仓库缺 Secret\n• 节点无外网/超时\n• 限流 429"
      },
      {
        x: 4.15, t: "③ CrashLoop", th: "red",
        d: "含义：反复崩溃退避\n\n第一命令：\nlogs --previous\n\n高频根因：\n• 配置/DB 连不上\n• 137 OOMKilled\n• 127 命令不存在\n• 探针误杀 143"
      },
      {
        x: 5.95, t: "④ Service 不通", th: "cyan",
        d: "含义：502/503/超时\n\n第一命令：\nget endpointslice\n\n高频根因：\n• selector 拼错\n• targetPort 错\n• CoreDNS/策略拦截\n• Gateway 未就绪"
      },
      {
        x: 7.75, t: "⑤ Node NotReady", th: "blue",
        d: "含义：节点心跳丢失\n\n第一命令：\ndescribe node\n\n高频根因：\n• kubelet 服务挂了\n• Disk/MemPressure\n• CNI 网络异常\n• 节点证书过期"
      },
    ];
    faults.forEach((f) => {
      archBox(s, f.x, 1.98, 1.7, 2.58, f.t, f.d, f.th);
    });

    calloutBar(s, "考场提速心法：先看 STATUS / 条件锁定这五大故障之一，再用对应的“第一命令”直接击中 Events 或报错堆栈。", 4.76);
    slideFooter(s, "第 20 章 · 故障排查与可靠性");
  }
};
