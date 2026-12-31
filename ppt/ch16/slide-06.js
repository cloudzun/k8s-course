// slide-06.js — Dockerfile 安全反模式与多阶段改造
const { C, FONT, sectionTitle, codeBlock, warnBar, slideFooter } = require("./common");
module.exports = {
  slideConfig: { type: "code", index: 6, title: "Dockerfile 安全反模式与改造" },
  createSlide(pres) {
    const s = pres.addSlide();
    sectionTitle(s, "Dockerfile 六大反模式与安全改造", C.bgWhite, "左移防线");

    const hdr = { bold: true, color: C.textLight, fill: { color: C.primary }, align: "center", valign: "middle", fontFace: FONT.SANS, fontSize: 9.2 };
    const celA = { fill: { color: C.bgCard }, fontFace: FONT.SANS, fontSize: 8.5, color: C.textDark, valign: "middle" };
    const celB = { fill: { color: C.bgWhite }, fontFace: FONT.SANS, fontSize: 8.5, color: C.textDark, valign: "middle" };
    const mkBad = (i) => ({ fill: { color: i % 2 ? "FEF2F2" : "FFF5F5" }, fontFace: FONT.MONO, fontSize: 8.0, color: C.danger, valign: "middle" });

    s.addTable([
      [{ text: "反模式（禁止）", options: hdr }, { text: "安全加固写法（推荐）", options: hdr }],
      [{ text: "无 USER / USER root", options: mkBad(0) }, { text: "数字非 root：USER 65532:65532", options: celA }],
      [{ text: "ADD https://... tar", options: mkBad(1) }, { text: "COPY 本地；远端 curl + sha256sum -c", options: celB }],
      [{ text: "ENV/ARG 密钥+rm", options: mkBad(0) }, { text: "BuildKit --mount=type=secret", options: celA }],
      [{ text: "保留 curl/wget/sh", options: mkBad(1) }, { text: "多阶段只拷产物入 distroless/scratch", options: celB }],
      [{ text: "FROM nginx:latest", options: mkBad(0) }, { text: "基础镜像锁 @sha256，包固定版本", options: celA }],
      [{ text: "无 .dockerignore", options: mkBad(1) }, { text: "排除 .git / .env / id_rsa / kubeconfig", options: celB }],
    ], {
      fontFace: FONT.SANS, x: 0.55, y: 1.12, w: 4.55, colW: [1.85, 2.7],
      border: { type: "solid", pt: 0.5, color: C.border }, rowH: 0.49,
    });

    codeBlock(s, 5.26, 1.12, 4.19, 3.5,
`# 安全多阶段 Dockerfile（Go 示例）
FROM golang:1.24-bookworm AS builder
WORKDIR /src
COPY go.mod go.sum ./
RUN --mount=type=secret,id=netrc,\\
    target=/root/.netrc go mod download
COPY . .
RUN CGO_ENABLED=0 GOOS=linux GOARCH=amd64 \\
    go build -trimpath -ldflags="-s -w" \\
    -o /out/server .

FROM gcr.io/distroless/static-debian12:nonroot
COPY --from=builder --chown=65532:65532 \\
    /out/server /server
USER 65532:65532
EXPOSE 8080
ENTRYPOINT ["/server"]`, 8.3);

    warnBar(s, "分层陷阱：RUN rm -f .env 仅写入 whiteout 标记，旧层明文仍留在仓库 Blob——凭据不进层，若泄露必立即吊销轮换。", 4.8);
    slideFooter(s, "第 16 章 容器与软件供应链安全 · Kubernetes v1.38");
  },
};
