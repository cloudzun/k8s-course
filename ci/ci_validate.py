# -*- coding: utf-8 -*-
"""CI 校验：
1. Markdown 代码围栏偶数检查
2. 敏感信息扫描
3. PPTX 越界检查
4. LaTeX / 损坏字符巡检
5. 实验 Lab 编号连续性检查

用法: python3 ci/ci_validate.py [--skip-pptx]
退出码: 0 = 全部通过; 1 = 存在阻断性问题
"""
import glob
import os
import re
import sys

# 仓库根 = 本文件(ci/ci_validate.py)的上两级目录
ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
COURSE = ROOT
SKIP_PPTX = "--skip-pptx" in sys.argv

# 构建产物与内部目录不参与源文档校验
SKIP_DIRS = {".git", "docs", "site", "build", "node_modules", "__pycache__"}

# 与 .gitignore 保持一致：这些文件不入库，不参与校验（本地可能存在）
IGNORED = {
    os.path.join(COURSE, "tools", "r.ps1"),
    os.path.join(COURSE, "misc", "00-Kubernetes 核心知识.md"),
}

issues = []
warnings = []


def is_skipped_path(path):
    if path in IGNORED:
        return True
    rel_parts = os.path.relpath(path, COURSE).split(os.sep)
    return any(part in SKIP_DIRS for part in rel_parts)


def check_fence():
    """[1/5] 所有 .md 代码围栏必须偶数"""
    files = [
        f for f in glob.glob(os.path.join(COURSE, "**", "*.md"), recursive=True)
        if not is_skipped_path(f)
    ]
    before = len(issues)
    for f in sorted(files):
        with open(f, encoding="utf-8") as fh:
            c = fh.read()
        n = len(re.findall(r"(?m)^```", c))
        if n % 2 != 0:
            issues.append(f"fence 奇数({n}): {os.path.relpath(f, COURSE)}")
    print(f"[1/5] fence 检查: {len(files)} 个 md 文件, 问题 {len(issues) - before}")


def check_secrets():
    """[2/5] 敏感信息扫描：禁止公网 IP / 密码 / 私钥出现在将入库的文件中"""
    pats = [
        (r"\b1\.95\.127\.232\b|\b101\.245\.100\.229\b|\b1\.95\.74\.210\b", "公网IP"),
        (r"2wsx#EDC", "密码"),
        (r"BEGIN (RSA |EC |OPENSSH )?PRIVATE KEY", "私钥"),
        (r"client-key-data:\s*[A-Za-z0-9+/]{50,}", "客户端私钥数据"),
    ]
    files = []
    for root, dirs, filenames in os.walk(COURSE):
        dirs[:] = [d for d in dirs if d not in SKIP_DIRS]
        for name in filenames:
            f = os.path.join(root, name)
            if (f in IGNORED
                    or f.endswith(".pptx")
                    or f.endswith(".gitignore")
                    or name == "ci_validate.py"):  # 排除扫描脚本自身（含模式字符串）
                continue
            files.append(f)
    before = len(issues)
    for f in sorted(files):
        try:
            with open(f, encoding="utf-8", errors="ignore") as fh:
                c = fh.read()
        except Exception:
            continue
        for pat, name in pats:
            if re.search(pat, c):
                issues.append(f"敏感信息({name}): {os.path.relpath(f, COURSE)}")
    print(f"[2/5] 敏感信息扫描: 扫描 {len(files)} 个文件, 问题 {len(issues) - before}")


def check_pptx():
    """[3/5] PPTX 越界检查"""
    if SKIP_PPTX:
        print("[3/5] PPTX 越界检查: 跳过 (--skip-pptx)")
        return
    try:
        from pptx import Presentation
        from pptx.util import Emu
    except ImportError:
        print("[3/5] PPTX 越界检查: 跳过 (无 python-pptx)")
        return
    files = sorted(glob.glob(os.path.join(COURSE, "ppt", "**", "*.pptx"), recursive=True))
    n_issue = 0
    for f in files:
        try:
            p = Presentation(f)
        except Exception as e:
            issues.append(f"PPTX 打开失败: {os.path.relpath(f, COURSE)} ({e})")
            n_issue += 1
            continue
        W, H = p.slide_width, p.slide_height
        for i, s in enumerate(p.slides, 1):
            for shp in s.shapes:
                if shp.left is None:
                    continue
                if (shp.left < 0 or shp.top < 0
                        or shp.left + shp.width > W + Emu(50000)
                        or shp.top + shp.height > H + Emu(50000)):
                    issues.append(f"越界 P{i}: {os.path.relpath(f, COURSE)}")
                    n_issue += 1
                    break
    print(f"[3/5] PPTX 越界检查: {len(files)} 个 pptx, 问题 {n_issue}")


def check_latex_and_corrupted():
    """[4/5] LaTeX/损坏字符巡检：扫描 textbook/ch*.md 与 manual/[0-9][0-9]-*.md"""
    targets = sorted(
        glob.glob(os.path.join(COURSE, "textbook", "ch*.md"))
        + glob.glob(os.path.join(COURSE, "manual", "[0-9][0-9]-*.md"))
    )
    corrupted_tokens = [
        ("podeelector", "损坏字段 podeelector"),
        ("namespaceeelector", "损坏字段 namespaceeelector"),
        ("PORT(e)", "损坏字符 PORT(e)"),
        ("HOSTe", "损坏字符 HOSTe"),
        ("Ready/Ready", "重复损坏字符串 Ready/Ready"),
        ("$O(", "未渲染 LaTeX 公式 $O("),
    ]
    # 代码围栏与行内反引号之外，提醒可能残留的 $...$ 数学公式（如 $x + y$）
    inline_latex_re = re.compile(r"(?<!\\)\$(?!\s)([^$\n]*[\\^_{}=+\-*/][^$\n]*)(?<!\s)\$")
    inline_code_re = re.compile(r"`[^`\n]+`")

    before = len(issues)
    warn_before = len(warnings)
    for f in targets:
        rel = os.path.relpath(f, COURSE)
        with open(f, encoding="utf-8") as fh:
            lines = fh.readlines()

        in_fence = False
        for lineno, line in enumerate(lines, 1):
            for token, desc in corrupted_tokens:
                if token in line:
                    issues.append(f"{desc}: {rel}:{lineno}")

            if re.match(r"^```", line):
                in_fence = not in_fence
                continue
            if not in_fence:
                scrubbed = inline_code_re.sub("", line)
                if inline_latex_re.search(scrubbed):
                    warnings.append(f"疑似行内 LaTeX ($...$): {rel}:{lineno}")

    print(
        f"[4/5] LaTeX/损坏字符巡检: 扫描 {len(targets)} 个文件, "
        f"错误 {len(issues) - before}, 警告 {len(warnings) - warn_before}"
    )


def check_lab_numbering():
    """[5/5] 实验 Lab 编号连续性检查：manual/[0-9][0-9]-*.md 中 ## Lab N 须从 1 连续递增"""
    targets = sorted(glob.glob(os.path.join(COURSE, "manual", "[0-9][0-9]-*.md")))
    lab_heading_re = re.compile(r"^##\s+Lab\s+(\d+)\b")
    checked = 0
    before = len(issues)

    for f in targets:
        rel = os.path.relpath(f, COURSE)
        with open(f, encoding="utf-8") as fh:
            nums = []
            in_fence = False
            for line in fh:
                if re.match(r"^```", line):
                    in_fence = not in_fence
                    continue
                if in_fence:
                    continue
                m = lab_heading_re.match(line)
                if m:
                    nums.append(int(m.group(1)))

        if not nums:
            continue
        checked += 1
        expected = list(range(1, len(nums) + 1))
        if nums != expected:
            issues.append(f"Lab 编号不连续/重复: {rel} 实际={nums} 期望={expected}")

    print(
        f"[5/5] 实验 Lab 编号连续性检查: 校验 {checked} 个含 Lab 手册 "
        f"(共扫描 {len(targets)} 个), 问题 {len(issues) - before}"
    )


def main():
    check_fence()
    check_secrets()
    check_pptx()
    check_latex_and_corrupted()
    check_lab_numbering()
    if warnings:
        print("\n⚠️ 警告:")
        for w in warnings:
            print("  -", w)
    if issues:
        print("\n❌ 发现问题:")
        for i in issues:
            print("  -", i)
        sys.exit(1)
    print("\n✅ 全部校验通过")


if __name__ == "__main__":
    main()
