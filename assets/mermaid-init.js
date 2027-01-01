(function () {
  function initMermaid() {
    if (typeof mermaid === "undefined") return;
    mermaid.initialize({
      startOnLoad: false,
      theme: "default",
      securityLevel: "loose",
      flowchart: { useMaxWidth: true, htmlLabels: true, curve: "basis" },
      sequence: { useMaxWidth: true, mirrorActors: false },
      themeVariables: {
        fontFamily: '"Inter", "PingFang SC", "Noto Sans SC", "Microsoft YaHei", sans-serif',
        primaryColor: "#E8F4FD",
        primaryBorderColor: "#326CE5",
        primaryTextColor: "#0F172A",
        lineColor: "#475569",
        secondaryColor: "#E8F8E8",
        tertiaryColor: "#FFF3E0"
      }
    });
    const nodes = document.querySelectorAll("pre.mermaid, div.mermaid");
    if (nodes.length > 0) {
      mermaid.run({ nodes: nodes });
    }
  }
  if (typeof document$ !== "undefined") {
    document$.subscribe(initMermaid);
  } else {
    document.addEventListener("DOMContentLoaded", initMermaid);
  }
})();
