// slide-10.js — 分隔页 03
const { divider } = require("./common");
module.exports = {
  slideConfig: { type: "divider", index: 10, title: "日志（Logs）与现代日志栈" },
  createSlide(pres) {
    const s = pres.addSlide();
    divider(s, "03", "日志（Logs）与现代日志栈", [
      "kubectl logs 的排障核心参数（--previous / -c / --tail）",
      "K8s 日志铁律：stdout / stderr 是唯一标准",
      "集中采集模式：DaemonSet（主流）vs Sidecar（老应用）",
      "存储选型对比：Grafana Loki vs Elasticsearch + LogQL"
    ]);
  }
};
