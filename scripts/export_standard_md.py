# -*- coding: utf-8 -*-
"""一源多出标准 Markdown 降级转译脚本
把包含 MkDocs Material 扩展语法（Admonition `!!!`、折叠答案 `???`、标签页 `===`、
章节 HTML 速览卡 `<div class="k8s-chapter-meta">`）的教材与实验手册，自动降级为
100% 兼容飞书导入与 GitHub 原生预览的标准 Markdown，并合并输出到 `合集/`。

用法:
  python3 scripts/export_standard_md.py
"""
import glob
import os
import re
import sys

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
OUT_DIR = os.path.join(ROOT, "合集")

TYPE_EMOJI = {
    "abstract": "💡",
    "summary": "💡",
    "info": "ℹ️",
    "note": "📝",
    "tip": "🎯",
    "hint": "🎯",
    "success": "✅",
    "check": "✅",
    "question": "❓",
    "warning": "⚠️",
    "caution": "⚠️",
    "danger": "🚨",
    "failure": "🔧",
    "bug": "🐛",
    "example": "📌",
    "quote": "💬",
}

ADMONITION_RE = re.compile(r'^([ \t]*)(!{3}|\?{3}\+?)\s+(\w+)(?:\s+"((?:\\.|[^"\\])*)")?\s*$')
TAB_RE = re.compile(r'^([ \t]*)===\s+"([^"]+)"\s*$')
META_BLOCK_RE = re.compile(
    r'<div\s+class="k8s-chapter-meta">.*?\n</div>\s*\n?',
    re.DOTALL,
)
META_ITEM_RE = re.compile(
    r'<span\s+class="k8s-meta-label">(.*?)</span>\s*'
    r'<span\s+class="k8s-meta-value">(.*?)</span>',
    re.DOTALL,
)
HTML_TAG_RE = re.compile(r"<[^>]+>")


def strip_html(text: str) -> str:
    return re.sub(r"\s+", " ", HTML_TAG_RE.sub("", text)).strip()


def convert_meta_block(match: re.Match) -> str:
    block = match.group(0)
    items = META_ITEM_RE.findall(block)
    if not items:
        return ""
    parts = [f"**{strip_html(k)}**：{strip_html(v)}" for k, v in items]
    return "> " + " ｜ ".join(parts) + "\n\n"


def downgrade_mkdocs_md(content: str) -> str:
    """将 MkDocs 扩展 Markdown 无损降级为标准 Markdown。"""
    # 1. 章节顶部 HTML 导航卡 → 简洁单行 blockquote
    content = META_BLOCK_RE.sub(convert_meta_block, content)

    lines = content.splitlines()
    out = []
    i = 0
    n = len(lines)

    while i < n:
        line = lines[i]

        # 2. Admonition (`!!!`) 与 Details (`???` / `???+`)（支持顶格与列表内缩进）
        m_adm = ADMONITION_RE.match(line)
        if m_adm:
            indent, marker, kind, title = (
                m_adm.group(1), m_adm.group(2), m_adm.group(3).lower(), m_adm.group(4)
            )
            body_prefix = indent + "    "
            emoji = TYPE_EMOJI.get(kind, "📌")
            heading = title if title else kind.upper()
            prefix = "参考展开 · " if marker.startswith("?") and "答案" not in heading else ""

            body = []
            i += 1
            while i < n:
                nxt = lines[i]
                if nxt.startswith(body_prefix):
                    body.append(nxt[len(body_prefix):])
                    i += 1
                elif nxt.strip() == "":
                    j = i + 1
                    while j < n and lines[j].strip() == "":
                        j += 1
                    if j < n and lines[j].startswith(body_prefix):
                        body.append("")
                        i += 1
                    else:
                        break
                else:
                    break

            has_fence = any(b.lstrip().startswith("```") for b in body)
            if has_fence:
                out.append(f"{indent}> {emoji} **{prefix}{heading}**")
                out.append("")
                for b in body:
                    out.append(f"{indent}{b}" if b else "")
                out.append("")
            else:
                out.append(f"{indent}> {emoji} **{prefix}{heading}**")
                for b in body:
                    out.append(f"{indent}>" if b == "" else f"{indent}> {b}")
                out.append("")
            continue

        # 3. Tabbed (`=== "Tab"`)
        m_tab = TAB_RE.match(line)
        if m_tab:
            indent, tab_title = m_tab.group(1), m_tab.group(2)
            body_prefix = indent + "    "
            body = []
            i += 1
            while i < n:
                nxt = lines[i]
                if nxt.startswith(body_prefix):
                    body.append(nxt[len(body_prefix):])
                    i += 1
                elif nxt.strip() == "":
                    j = i + 1
                    while j < n and lines[j].strip() == "":
                        j += 1
                    if j < n and lines[j].startswith(body_prefix):
                        body.append("")
                        i += 1
                    else:
                        break
                else:
                    break

            out.append(f"{indent}**【{tab_title}】**")
            out.append("")
            for b in body:
                out.append(f"{indent}{b}" if b else "")
            out.append("")
            continue

        out.append(line)
        i += 1

    # 折叠多余连续空行（最多保留 2 个换行）
    result = "\n".join(out).rstrip() + "\n"
    result = re.sub(r"\n{4,}", "\n\n\n", result)
    return result


def build_bundle(files, title, subtitle, out_path):
    parts = [
        f"# {title}\n",
        f"> {subtitle}\n",
        "> 本文件由 `scripts/export_standard_md.py` 自动从源码转译合并，已将网页版交互组件降级为标准 Markdown，可直接导入飞书或离线阅读。\n",
        "\n---\n",
    ]
    for path in files:
        raw = open(path, encoding="utf-8").read()
        converted = downgrade_mkdocs_md(raw)
        # 校验单章转换后围栏偶数
        fences = len(re.findall(r"(?m)^```", converted))
        if fences % 2 != 0:
            raise ValueError(f"转译后代码围栏为奇数 ({fences}): {path}")
        parts.append(converted)
        parts.append("\n---\n")

    os.makedirs(os.path.dirname(out_path), exist_ok=True)
    final = "\n".join(parts).rstrip() + "\n"
    with open(out_path, "w", encoding="utf-8", newline="\n") as fh:
        fh.write(final)
    total_fences = len(re.findall(r"(?m)^```", final))
    print(f"✅ 已生成 {os.path.relpath(out_path, ROOT)} ({len(files)} 篇, {len(final.splitlines())} 行, fence={total_fences})")


def main():
    tb_files = sorted(
        glob.glob(os.path.join(ROOT, "textbook", "ch*.md")),
        key=lambda p: int(re.search(r"ch(\d+)", os.path.basename(p)).group(1)),
    )
    mn_files = sorted(
        [f for f in glob.glob(os.path.join(ROOT, "manual", "[0-9][0-9]-*.md"))]
    )

    manual_count = sum(1 for f in mn_files if not os.path.basename(f).startswith("00-"))

    build_bundle(
        tb_files,
        f"Kubernetes 容器云原生实战课程 · 教材合集（{len(tb_files)} 章）",
        "一源多出标准 Markdown 合集 · v4.0 CKA + CKAD + CKS 三证合一版（Kubernetes v1.38）",
        os.path.join(OUT_DIR, "Kubernetes-教材合集.md"),
    )
    build_bundle(
        mn_files,
        f"Kubernetes 容器云原生实战课程 · 实验手册合集（{manual_count} 本实验手册 + 镜像清单）",
        "一源多出标准 Markdown 合集 · v4.0 三证合一 · 3 节点集群实操体系",
        os.path.join(OUT_DIR, "Kubernetes-实验手册合集.md"),
    )


if __name__ == "__main__":
    try:
        main()
    except Exception as exc:
        print(f"❌ 导出失败: {exc}", file=sys.stderr)
        sys.exit(1)
