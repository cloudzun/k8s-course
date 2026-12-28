// slide-16.js — API Server 审计日志：四阶段与合规策略
const { C, FONT, sectionTitle, archBox, arrowRight, codeBlock, warnBar } = require("./common");
module.exports = {
  slideConfig: { type: "content", index: 16, title: "API Server 审计日志四阶段" },
  createSlide(pres) {
    const s = pres.addSlide();
    sectionTitle(s, "API Server 审计日志：四阶段与合规策略", C.bgLight, "安全合规");

    // 审计四阶段矢量流程
    archBox(s, 0.55, 1.08, 2.02, 0.88, "① RequestReceived", "刚收到请求尚未处理\n常通过 omitStages 跳过", "slate");
    arrowRight(s, 2.61, 1.41, 0.25, "", C.secondary);
    archBox(s, 2.9, 1.08, 2.02, 0.88, "② ResponseStarted", "响应头已发出\n仅 Watch/Logs/Exec 流", "amber");
    arrowRight(s, 4.96, 1.41, 0.25, "", C.accentWarm);
    archBox(s, 5.25, 1.08, 2.02, 0.88, "③ ResponseComplete", "响应全部发送完毕\n含最终 HTTP 状态码", "green");
    arrowRight(s, 7.31, 1.41, 0.25, "异常", C.danger);
    archBox(s, 7.6, 1.08, 1.85, 0.88, "④ Panic", "发生内部崩溃\n记录严重异常现场", "red");

    // 四个级别横条
    const levels = [
      { x: 0.55, t: "None（不记录）", th: "slate" },
      { x: 2.82, t: "Metadata（推荐基线）", th: "green" },
      { x: 5.09, t: "Request（+请求体）", th: "amber" },
      { x: 7.36, t: "RequestResponse（最贵）", th: "red" },
    ];
    levels.forEach((lv) => {
      archBox(s, lv.x, 2.12, 2.09, 0.44, lv.t, "", lv.th);
    });

    // 左：audit-policy.yaml；右：启用与降本技巧
    codeBlock(s, 0.55, 2.72, 5.25, 1.92,
`apiVersion: audit.k8s.io/v1
kind: Policy
omitStages: ["RequestReceived"]  # 砍掉近 50% 冗余日志！
rules:
- level: None                    # 丢弃 /healthz /metrics / watch
  nonResourceURLs: ["/healthz*", "/readyz*", "/metrics"]
- level: Metadata                # 【关键】Secret 仅记元数据！
  resources: [{ group: "", resources: ["secrets", "configmaps"] }]
- level: Request                 # 高危入侵：exec / portforward
  resources: [{ group: "", resources: ["pods/exec", "pods/portforward"] }]
- level: RequestResponse         # RBAC/准入策略变更全量取证`, 8.2);

    archBox(s, 6.02, 2.72, 3.43, 0.9, "Audit vs Events 本质区别", "Events：状态变化流水账（1h TTL）\nAudit：全量 API 请求不可篡改留痕", "blue");
    archBox(s, 6.02, 3.74, 3.43, 0.9, "日志轮转参数（防打爆磁盘）", "--audit-log-maxage=30  --maxbackup=10\n--audit-log-maxsize=100 (MB)", "cyan");

    warnBar(s, "生产红线：严禁对 secrets 配 Request / RequestResponse！否则明文密码直接泄露进审计日志平台。", 4.82);
  }
};
