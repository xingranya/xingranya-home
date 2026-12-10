#!/usr/bin/env python3
"""
证书本地离线不可逆隐私脱敏 + 防盗水印 + 双规格零元数据 WebP 压制工具。

用法：
  python3 scripts/cert-pipeline/redact_certs.py
  python3 scripts/cert-pipeline/redact_certs.py --only <certKey>
  python3 scripts/cert-pipeline/redact_certs.py --base-dir tmp/cert-pipeline/_selftest
"""

from __future__ import annotations

import argparse
import hashlib
import json
import math
import os
import struct
import subprocess
import sys
import tempfile
from datetime import datetime, timezone
from pathlib import Path
from typing import Any

import numpy as np
from PIL import Image, ImageDraw, ImageFont, ImageOps

REPO_ROOT = Path(__file__).resolve().parents[2]
DEFAULT_BASE_DIR = REPO_ROOT / "tmp" / "cert-pipeline"

FONT_CANDIDATES = [
    "/System/Library/Fonts/Hiragino Sans GB.ttc",
    "/System/Library/Fonts/STHeiti Medium.ttc",
    "/System/Library/Fonts/PingFang.ttc",
]

DEFAULT_LABELS = {
    "name": "姓名已脱敏",
    "school": "院校已隐去",
    "teacher": "指导教师已脱敏",
    "id": "编号已脱敏",
    "qr": "二维码已隐藏",
    "seal": "印章已脱敏",
    "logo": "标识已隐去",
    "other": "隐私已脱敏",
}

WATERMARK_TEXT = "xran.uk · 个人荣誉展示"
WATERMARK_ANGLE = 28.0
WATERMARK_OPACITY = 0.075
FULL_MAX_EDGE = 1600
THUMB_MAX_EDGE = 640
FULL_WEBP_QUALITY = 84
THUMB_WEBP_QUALITY = 80
EXPAND_RATIO = 0.12
MIN_EXPAND_PX = 6


def ensure_tmp_gitignored() -> None:
    """启动硬性防线：确保 tmp/ 已被 .gitignore 忽略，杜绝原图误入 Git。"""
    proc = subprocess.run(
        ["git", "check-ignore", "-q", "tmp/"],
        cwd=str(REPO_ROOT),
        stdout=subprocess.DEVNULL,
        stderr=subprocess.PIPE,
        text=True,
    )
    if proc.returncode != 0:
        sys.stderr.write(
            "[ERROR] 安全校验失败：`tmp/` 未在 .gitignore 中被忽略！\n"
            "请先在仓库根目录 .gitignore 加入 `tmp/` 后再运行本脚本。\n"
        )
        sys.exit(2)


def ensure_cwebp_available() -> None:
    proc = subprocess.run(
        ["cwebp", "-version"],
        stdout=subprocess.DEVNULL,
        stderr=subprocess.DEVNULL,
    )
    if proc.returncode != 0:
        sys.stderr.write("[ERROR] 未找到 `cwebp` 命令，请先确认已安装 libwebp。\n")
        sys.exit(2)


def find_font_path() -> str:
    for candidate in FONT_CANDIDATES:
        if os.path.isfile(candidate):
            return candidate
    raise FileNotFoundError(
        f"未找到可用中文字体，已检查：{', '.join(FONT_CANDIDATES)}"
    )


def load_font(font_path: str, size: int) -> ImageFont.FreeTypeFont:
    return ImageFont.truetype(font_path, max(8, int(round(size))))


def resolve_source_image(image_ref: str, base_dir: Path) -> Path:
    raw = Path(image_ref)
    candidates = []
    if raw.is_absolute():
        candidates.append(raw)
    else:
        candidates.extend(
            [
                base_dir / "work" / raw,
                base_dir / raw,
                REPO_ROOT / raw,
                base_dir / "work" / raw.name,
            ]
        )
    for path in candidates:
        if path.is_file():
            return path
    raise FileNotFoundError(
        f"找不到待脱敏原图 `{image_ref}`，已尝试：{', '.join(str(p) for p in candidates)}"
    )


def open_rgb_clean(image_path: Path) -> Image.Image:
    """加载原图并按 EXIF 方向旋正，统一转换为无透明通道、无元数据的纯 RGB 画布。"""
    with Image.open(image_path) as src:
        img = ImageOps.exif_transpose(src)
        if img.mode in ("RGBA", "LA") or (
            img.mode == "P" and "transparency" in img.info
        ):
            rgba = img.convert("RGBA")
            bg = Image.new("RGB", rgba.size, (255, 255, 255))
            bg.paste(rgba, mask=rgba.split()[3])
            rgb = bg
        else:
            rgb = img.convert("RGB")
        # 复制像素到全新画布，彻底剥离源图 info/metadata
        clean = Image.frombytes("RGB", rgb.size, rgb.tobytes())
        return clean


def normalize_box_to_pixels(
    box: dict[str, Any], img_w: int, img_h: int, mask_w: float | None, mask_h: float | None
) -> tuple[int, int, int, int]:
    """将归一化或像素坐标转为画布内像素框，并外扩 12%（最小 6px）。"""
    bx = float(box.get("x", 0.0))
    by = float(box.get("y", 0.0))
    bw = float(box.get("w", 0.0))
    bh = float(box.get("h", 0.0))

    if max(abs(bx), abs(by), abs(bw), abs(bh)) <= 1.5:
        px = bx * img_w
        py = by * img_h
        pw = bw * img_w
        ph = bh * img_h
    else:
        scale_x = img_w / mask_w if mask_w and mask_w > 0 else 1.0
        scale_y = img_h / mask_h if mask_h and mask_h > 0 else 1.0
        px = bx * scale_x
        py = by * scale_y
        pw = bw * scale_x
        ph = bh * scale_y

    if pw <= 0 or ph <= 0:
        return (0, 0, 0, 0)

    pad_y = max(MIN_EXPAND_PX, int(round(ph * EXPAND_RATIO)))
    # 水平外扩按 12%（≥6px），对扁长条文本框限制上限避免误盖左侧「姓名：/编号：」标签
    raw_pad_x = max(MIN_EXPAND_PX, int(round(pw * EXPAND_RATIO)))
    max_pad_x = max(MIN_EXPAND_PX + 6, int(round(ph * 0.35)))
    pad_x = min(raw_pad_x, max_pad_x) if pw > ph * 2.5 else raw_pad_x

    x0 = max(0, int(math.floor(px - pad_x)))
    y0 = max(0, int(math.floor(py - pad_y)))
    x1 = min(img_w, int(math.ceil(px + pw + pad_x)))
    y1 = min(img_h, int(math.ceil(py + ph + pad_y)))

    if x1 <= x0 or y1 <= y0:
        return (0, 0, 0, 0)
    return (x0, y0, x1, y1)


def _sample_edge_profile(
    arr: np.ndarray,
    valid_mask: np.ndarray,
    y0: int,
    y1: int,
    x0: int,
    x1: int,
    axis: int,
    segments: int = 6,
) -> tuple[np.ndarray | None, np.ndarray]:
    """
    从指定环带矩形 [y0:y1, x0:x1] 中采样分段中位数颜色剖面与有效样本集合。
    axis=1 表示沿水平方向（上/下边）分段，axis=0 表示沿垂直方向（左/右边）分段。
    """
    if y1 <= y0 or x1 <= x0:
        return None, np.empty((0, 3), dtype=np.float32)

    region = arr[y0:y1, x0:x1]
    mask = valid_mask[y0:y1, x0:x1]
    valid_pixels = region[mask]
    if valid_pixels.shape[0] == 0:
        return None, np.empty((0, 3), dtype=np.float32)

    length = (x1 - x0) if axis == 1 else (y1 - y0)
    n_seg = max(1, min(segments, length // 8 if length >= 16 else 1))
    overall_med = np.median(valid_pixels, axis=0)

    seg_colors = np.zeros((n_seg, 3), dtype=np.float32)
    for i in range(n_seg):
        s0 = (i * length) // n_seg
        s1 = max(s0 + 1, ((i + 1) * length) // n_seg)
        if axis == 1:
            sub = region[:, s0:s1]
            sub_m = mask[:, s0:s1]
        else:
            sub = region[s0:s1, :]
            sub_m = mask[s0:s1, :]
        pts = sub[sub_m]
        if pts.shape[0] >= 4:
            # 过滤极端深色前景墨迹（如紧挨着的文字边缘），偏纸底高分位/中位数融合
            luma = 0.299 * pts[:, 0] + 0.587 * pts[:, 1] + 0.114 * pts[:, 2]
            q45 = np.percentile(luma, 45)
            paper_pts = pts[luma >= q45]
            if paper_pts.shape[0] >= 3:
                seg_colors[i] = np.median(paper_pts, axis=0)
            else:
                seg_colors[i] = np.median(pts, axis=0)
        else:
            seg_colors[i] = overall_med

    # 插值扩展到目标长度
    if n_seg == 1:
        profile = np.repeat(seg_colors, length, axis=0)
    else:
        src_pos = np.linspace(0.0, 1.0, n_seg)
        dst_pos = np.linspace(0.0, 1.0, length)
        profile = np.stack(
            [np.interp(dst_pos, src_pos, seg_colors[:, c]) for c in range(3)],
            axis=1,
        ).astype(np.float32)
    return profile, valid_pixels


def reconstruct_paper_patch(
    src_arr: np.ndarray,
    valid_mask: np.ndarray,
    rect: tuple[int, int, int, int],
    rng: np.random.Generator,
) -> tuple[np.ndarray, np.ndarray]:
    """
    采样外围 10–16px 环带背景色，基于 Coons Patch 双线性插值平滑重建纸底，
    并叠加独立随机微纸纹噪声（完全丢弃矩形内所有原始像素）。
    返回 (patch_float32, avg_rgb_float32)。
    """
    img_h, img_w, _ = src_arr.shape
    x0, y0, x1, y1 = rect
    rw = x1 - x0
    rh = y1 - y0
    ring = int(np.clip(round(min(rw, rh) * 0.18), 10, 16))

    top_p, top_px = _sample_edge_profile(
        src_arr, valid_mask, max(0, y0 - ring), y0, x0, x1, axis=1
    )
    bot_p, bot_px = _sample_edge_profile(
        src_arr, valid_mask, y1, min(img_h, y1 + ring), x0, x1, axis=1
    )
    left_p, left_px = _sample_edge_profile(
        src_arr, valid_mask, y0, y1, max(0, x0 - ring), x0, axis=0
    )
    right_p, right_px = _sample_edge_profile(
        src_arr, valid_mask, y0, y1, x1, min(img_w, x1 + ring), axis=0
    )

    all_samples = [p for p in (top_px, bot_px, left_px, right_px) if p.shape[0] > 0]
    if all_samples:
        stacked = np.concatenate(all_samples, axis=0)
        luma = 0.299 * stacked[:, 0] + 0.587 * stacked[:, 1] + 0.114 * stacked[:, 2]
        q40 = np.percentile(luma, 40)
        clean_samples = stacked[luma >= q40]
        if clean_samples.shape[0] < 8:
            clean_samples = stacked
        fallback_color = np.median(clean_samples, axis=0).astype(np.float32)
        # 用 MAD 估算真实纸张纹理颗粒标准差，避免受到文字边缘离群值放大
        mad = np.median(np.abs(clean_samples - fallback_color), axis=0)
        noise_sigma = float(np.clip(np.mean(mad) * 1.4826 * 0.55, 1.3, 4.8))
    else:
        fallback_color = np.array([247.0, 244.0, 238.0], dtype=np.float32)
        noise_sigma = 2.0

    # 缺失单边时用对边或全局纸底回退
    if top_p is None and bot_p is not None:
        top_p = bot_p.copy()
    elif bot_p is None and top_p is not None:
        bot_p = top_p.copy()
    elif top_p is None and bot_p is None:
        top_p = np.repeat(fallback_color[None, :], rw, axis=0)
        bot_p = np.repeat(fallback_color[None, :], rw, axis=0)

    if left_p is None and right_p is not None:
        left_p = right_p.copy()
    elif right_p is None and left_p is not None:
        right_p = left_p.copy()
    elif left_p is None and right_p is None:
        left_p = np.repeat(fallback_color[None, :], rh, axis=0)
        right_p = np.repeat(fallback_color[None, :], rh, axis=0)

    # Coons patch 双线性插值：兼容渐变纸底与纯色纸底
    u = np.linspace(0.0, 1.0, rw, dtype=np.float32)[None, :, None]  # (1, rw, 1)
    v = np.linspace(0.0, 1.0, rh, dtype=np.float32)[:, None, None]  # (rh, 1, 1)

    c_tl = 0.5 * (top_p[0] + left_p[0])
    c_tr = 0.5 * (top_p[-1] + right_p[0])
    c_bl = 0.5 * (bot_p[0] + left_p[-1])
    c_br = 0.5 * (bot_p[-1] + right_p[-1])

    lr_interp = (1.0 - u) * left_p[:, None, :] + u * right_p[:, None, :]
    tb_interp = (1.0 - v) * top_p[None, :, :] + v * bot_p[None, :, :]
    corner_interp = (
        (1.0 - u) * (1.0 - v) * c_tl
        + u * (1.0 - v) * c_tr
        + (1.0 - u) * v * c_bl
        + u * v * c_br
    )
    base = lr_interp + tb_interp - corner_interp

    # 独立随机微纸纹噪声（75% 亮度相关颗粒 + 25% 轻度通道独立颗粒）
    grain_luma = rng.normal(0.0, noise_sigma, size=(rh, rw, 1)).astype(np.float32)
    grain_chroma = rng.normal(0.0, noise_sigma * 0.32, size=(rh, rw, 3)).astype(
        np.float32
    )
    # 轻微空间平滑模拟纸纤维肌理（3x3 盒滤波混合）
    if rh >= 3 and rw >= 3:
        pad_g = np.pad(grain_luma, ((1, 1), (1, 1), (0, 0)), mode="reflect")
        fiber = (
            pad_g[:-2, :-2]
            + pad_g[:-2, 1:-1]
            + pad_g[:-2, 2:]
            + pad_g[1:-1, :-2]
            + pad_g[1:-1, 1:-1]
            + pad_g[1:-1, 2:]
            + pad_g[2:, :-2]
            + pad_g[2:, 1:-1]
            + pad_g[2:, 2:]
        ) / 9.0
        grain = 0.55 * grain_luma + 0.45 * fiber + grain_chroma
    else:
        grain = grain_luma + grain_chroma

    patch = np.clip(base + grain, 0.0, 255.0)
    avg_rgb = np.mean(base, axis=(0, 1))
    return patch, avg_rgb


def draw_paper_pill(
    canvas: Image.Image,
    rect: tuple[int, int, int, int],
    avg_rgb: np.ndarray,
    label: str,
    font_path: str,
) -> None:
    """在已销毁原像素的纸底区域内叠加精致纸感柔和磨砂胶囊与自适应居中标签。"""
    x0, y0, x1, y1 = rect
    rw = x1 - x0
    rh = y1 - y0
    if rw < 8 or rh < 8:
        return

    # 略微内收 2~3px，露出外扩安全边的一圈自然纸底，显得克制精致
    inset_x = min(3, max(1, int(round(rw * 0.025)))) if rw >= 24 else 0
    inset_y = min(3, max(1, int(round(rh * 0.04)))) if rh >= 18 else 0
    px0 = x0 + inset_x
    py0 = y0 + inset_y
    px1 = x1 - inset_x
    py1 = y1 - inset_y
    pw = px1 - px0
    ph = py1 - py0
    if pw < 6 or ph < 6:
        px0, py0, px1, py1 = x0, y0, x1, y1
        pw, ph = rw, rh

    r, g, b = float(avg_rgb[0]), float(avg_rgb[1]), float(avg_rgb[2])
    luma = 0.299 * r + 0.587 * g + 0.114 * b

    # 基于局部纸色微暗/微暖半透明纸感磨砂底，绝非死板黑条或荧光色块
    if luma >= 120.0:
        fill_r = int(np.clip(r * 0.90 + 236 * 0.06, 0, 255))
        fill_g = int(np.clip(g * 0.89 + 226 * 0.06, 0, 255))
        fill_b = int(np.clip(b * 0.87 + 218 * 0.06, 0, 255))
        fill_rgba = (fill_r, fill_g, fill_b, 218)
        border_rgba = (
            int(np.clip(r * 0.72, 0, 255)),
            int(np.clip(g * 0.69, 0, 255)),
            int(np.clip(b * 0.66, 0, 255)),
            195,
        )
        text_rgba = (76, 64, 58, 228)
    else:
        fill_r = int(np.clip(r + 28, 0, 255))
        fill_g = int(np.clip(g + 26, 0, 255))
        fill_b = int(np.clip(b + 24, 0, 255))
        fill_rgba = (fill_r, fill_g, fill_b, 220)
        border_rgba = (
            int(np.clip(r + 74, 0, 255)),
            int(np.clip(g + 70, 0, 255)),
            int(np.clip(b + 66, 0, 255)),
            185,
        )
        text_rgba = (242, 237, 232, 232)

    radius = int(np.clip(round(min(pw, ph) * 0.24), 4, 12))

    overlay = Image.new("RGBA", (pw, ph), (0, 0, 0, 0))
    draw = ImageDraw.Draw(overlay)
    draw.rounded_rectangle(
        [(0, 0), (pw - 1, ph - 1)],
        radius=radius,
        fill=fill_rgba,
        outline=border_rgba,
        width=1,
    )

    clean_label = label.strip()
    if clean_label and pw >= 44 and ph >= 16:
        max_text_w = pw * 0.84
        max_text_h = ph * 0.64
        max_font_size = int(min(max_text_h, max(12, canvas.width * 0.017), 34))
        min_font_size = 10

        chosen_font: ImageFont.FreeTypeFont | None = None
        for fsize in range(max_font_size, min_font_size - 1, -1):
            font = load_font(font_path, fsize)
            bbox = draw.textbbox((0, 0), clean_label, font=font)
            tw = bbox[2] - bbox[0]
            th = bbox[3] - bbox[1]
            if tw <= max_text_w and th <= max_text_h:
                chosen_font = font
                break

        if chosen_font is not None:
            draw.text(
                (pw / 2.0, ph / 2.0),
                clean_label,
                font=chosen_font,
                fill=text_rgba,
                anchor="mm",
            )

    base_crop = canvas.crop((px0, py0, px1, py1)).convert("RGBA")
    merged = Image.alpha_composite(base_crop, overlay).convert("RGB")
    canvas.paste(merged, (px0, py0))


def burn_diagonal_watermark(
    canvas: Image.Image, font_path: str
) -> Image.Image:
    """
    整图像素级烧录 28° 斜向平铺防盗水印 `xran.uk · 个人荣誉展示`，
    透明度约 7.5%，自动按局部亮度选择深褐或浅灰。
    """
    w, h = canvas.size
    font_size = max(14, min(36, int(round(w * 0.0165))))
    font = load_font(font_path, font_size)

    # 先测单个水印文字尺寸，构造单块倾斜水印再高速平铺
    probe = ImageDraw.Draw(Image.new("L", (4, 4), 0))
    tb = probe.textbbox((0, 0), WATERMARK_TEXT, font=font)
    tw = max(1, tb[2] - tb[0])
    th = max(1, tb[3] - tb[1])

    pad_x = int(round(tw * 0.58))
    pad_y = int(round(th * 4.4))
    cell_w = tw + pad_x
    cell_h = th + pad_y

    # 在更大的旋转画布上平铺，再裁切中心 w x h，确保任意角落全覆盖无断层
    diag = int(math.ceil(math.hypot(w, h))) + max(cell_w, cell_h) * 2
    grid = Image.new("L", (diag, diag), 0)
    gdraw = ImageDraw.Draw(grid)

    row_idx = 0
    for y in range(0, diag, cell_h):
        x_offset = (cell_w // 2) if (row_idx % 2 == 1) else 0
        for x in range(-cell_w, diag, cell_w):
            gdraw.text((x + x_offset, y), WATERMARK_TEXT, font=font, fill=255)
        row_idx += 1

    rotated = grid.rotate(
        WATERMARK_ANGLE, resample=Image.Resampling.BICUBIC, expand=False
    )
    cx = (diag - w) // 2
    cy = (diag - h) // 2
    wm_mask = rotated.crop((cx, cy, cx + w, cy + h))

    wm_alpha = (np.asarray(wm_mask, dtype=np.float32) / 255.0) * WATERMARK_OPACITY
    if float(np.max(wm_alpha)) <= 0.0:
        return canvas

    img_arr = np.asarray(canvas, dtype=np.float32)
    # 计算低频局部亮度图（缩放到 ~32px 网格再平滑放大），按局部底色决定深褐或浅灰
    small_w = max(8, min(64, w // 32))
    small_h = max(8, min(64, h // 32))
    luma_img = canvas.convert("L").resize(
        (small_w, small_h), Image.Resampling.BILINEAR
    ).resize((w, h), Image.Resampling.BILINEAR)
    local_luma = np.asarray(luma_img, dtype=np.float32)

    # 亮底用深暖褐 (70, 52, 46)，暗底用浅米灰 (236, 232, 228)
    dark_ink = np.array([70.0, 52.0, 46.0], dtype=np.float32)
    light_ink = np.array([236.0, 232.0, 228.0], dtype=np.float32)
    is_light_bg = (local_luma >= 128.0)[:, :, None]
    wm_color = np.where(is_light_bg, dark_ink, light_ink)

    alpha_3 = wm_alpha[:, :, None]
    blended = img_arr * (1.0 - alpha_3) + wm_color * alpha_3
    return Image.fromarray(np.clip(blended, 0, 255).astype(np.uint8), mode="RGB")


def resize_max_edge(img: Image.Image, max_edge: int) -> Image.Image:
    w, h = img.size
    longest = max(w, h)
    if longest <= max_edge:
        return img
    scale = max_edge / float(longest)
    new_w = max(1, int(round(w * scale)))
    new_h = max(1, int(round(h * scale)))
    return img.resize((new_w, new_h), Image.Resampling.LANCZOS)


def encode_webp_zero_meta(
    img: Image.Image, out_path: Path, quality: int
) -> tuple[int, int, str, int]:
    """经由无元数据 PNG 喂给 cwebp -metadata none 压制 WebP，并严格验证零元数据。"""
    out_path.parent.mkdir(parents=True, exist_ok=True)
    with tempfile.NamedTemporaryFile(suffix=".png", delete=False) as tf:
        tmp_png = Path(tf.name)
    try:
        # 新建纯像素图像写 PNG，不携带任何 pnginfo
        pure = Image.frombytes("RGB", img.size, img.tobytes())
        pure.save(tmp_png, format="PNG", optimize=False)

        cmd = [
            "cwebp",
            "-quiet",
            "-q",
            str(quality),
            "-m",
            "6",
            "-metadata",
            "none",
            str(tmp_png),
            "-o",
            str(out_path),
        ]
        proc = subprocess.run(cmd, capture_output=True, text=True)
        if proc.returncode != 0:
            raise RuntimeError(f"cwebp 压制失败（{out_path.name}）：{proc.stderr.strip()}")
    finally:
        if tmp_png.exists():
            tmp_png.unlink()

    verify_webp_metadata_clean(out_path)
    raw_bytes = out_path.read_bytes()
    sha256 = hashlib.sha256(raw_bytes).hexdigest()
    with Image.open(out_path) as check_img:
        cw, ch = check_img.size
    return cw, ch, sha256, len(raw_bytes)


def verify_webp_metadata_clean(webp_path: Path) -> None:
    """双重校验 WebP 零元数据：PIL info 字段检查 + RIFF Chunk 字节级扫描。"""
    with Image.open(webp_path) as im:
        for key in ("exif", "xmp", "iptc", "icc_profile", "comment"):
            val = im.info.get(key)
            if val:
                raise RuntimeError(
                    f"元数据清零验证失败：{webp_path.name} 仍包含 `{key}` 字段！"
                )

    data = webp_path.read_bytes()
    if len(data) < 12 or data[0:4] != b"RIFF" or data[8:12] != b"WEBP":
        raise RuntimeError(f"非有效 WebP 文件：{webp_path}")

    pos = 12
    forbidden_chunks = {b"EXIF", b"XMP ", b"ICCP"}
    while pos + 8 <= len(data):
        fourcc = data[pos : pos + 4]
        chunk_size = struct.unpack("<I", data[pos + 4 : pos + 8])[0]
        if fourcc in forbidden_chunks:
            raise RuntimeError(
                f"元数据清零验证失败：{webp_path.name} 含有禁止的 RIFF chunk `{fourcc.decode('ascii', 'ignore')}`！"
            )
        pos += 8 + chunk_size + (chunk_size % 2)


def process_one_mask(
    mask_path: Path, base_dir: Path, dist_dir: Path, font_path: str
) -> dict[str, Any]:
    cert_key = mask_path.name[: -len(".mask.json")]
    mask_data = json.loads(mask_path.read_text(encoding="utf-8"))

    image_ref = mask_data.get("image")
    if not image_ref or not isinstance(image_ref, str):
        raise ValueError(f"{mask_path.name} 缺少有效的 `image` 字段")

    src_path = resolve_source_image(image_ref, base_dir)
    canvas = open_rgb_clean(src_path)
    img_w, img_h = canvas.size

    mask_w = mask_data.get("width")
    mask_h = mask_data.get("height")
    raw_boxes = mask_data.get("boxes") or []

    parsed_boxes: list[dict[str, Any]] = []
    valid_mask = np.ones((img_h, img_w), dtype=bool)

    for b in raw_boxes:
        rect = normalize_box_to_pixels(b, img_w, img_h, mask_w, mask_h)
        if rect[2] <= rect[0] or rect[3] <= rect[1]:
            continue
        x0, y0, x1, y1 = rect
        valid_mask[y0:y1, x0:x1] = False
        btype = str(b.get("type") or "other").strip().lower()
        mode = str(b.get("mode") or "pill").strip().lower()
        if mode not in ("pill", "paper"):
            mode = "pill"
        if "label" in b and b["label"] is not None:
            label = str(b["label"])
        else:
            label = DEFAULT_LABELS.get(btype, DEFAULT_LABELS["other"])
        parsed_boxes.append(
            {
                "rect": rect,
                "type": btype,
                "mode": mode,
                "label": label,
            }
        )

    # 阶段 1：彻底销毁全部框内原始像素并按外围环带重建纸底 + 微纸纹
    src_arr = np.asarray(canvas, dtype=np.float32)
    out_arr = src_arr.copy()
    rng = np.random.default_rng()

    reconstructed_avg: list[np.ndarray] = []
    for pb in parsed_boxes:
        rect = pb["rect"]
        x0, y0, x1, y1 = rect
        patch, avg_rgb = reconstruct_paper_patch(src_arr, valid_mask, rect, rng)
        out_arr[y0:y1, x0:x1] = patch
        reconstructed_avg.append(avg_rgb)

    canvas = Image.fromarray(np.clip(out_arr, 0, 255).astype(np.uint8), mode="RGB")

    # 阶段 2：对 mode == "pill" 叠加精致纸感柔和磨砂胶囊
    for pb, avg_rgb in zip(parsed_boxes, reconstructed_avg):
        if pb["mode"] == "pill":
            draw_paper_pill(canvas, pb["rect"], avg_rgb, pb["label"], font_path)

    # 阶段 3：整图像素级烧录 28° 斜向轻水印
    canvas = burn_diagonal_watermark(canvas, font_path)

    # 阶段 4：生成双规格零元数据 WebP
    full_img = resize_max_edge(canvas, FULL_MAX_EDGE)
    thumb_img = resize_max_edge(canvas, THUMB_MAX_EDGE)

    full_file = f"cert-{cert_key}-full.webp"
    thumb_file = f"cert-{cert_key}-thumb.webp"
    full_out = dist_dir / full_file
    thumb_out = dist_dir / thumb_file

    fw, fh, f_sha, f_bytes = encode_webp_zero_meta(
        full_img, full_out, FULL_WEBP_QUALITY
    )
    tw, th, t_sha, t_bytes = encode_webp_zero_meta(
        thumb_img, thumb_out, THUMB_WEBP_QUALITY
    )

    try:
        rel_full = str(full_out.relative_to(REPO_ROOT)).replace("\\", "/")
        rel_thumb = str(thumb_out.relative_to(REPO_ROOT)).replace("\\", "/")
    except ValueError:
        rel_full = str(full_out)
        rel_thumb = str(thumb_out)

    return {
        "certKey": cert_key,
        "sourceImage": str(image_ref),
        "thumbPath": rel_thumb,
        "fullPath": rel_full,
        "thumbFile": thumb_file,
        "fullFile": full_file,
        "width": fw,
        "height": fh,
        "thumbWidth": tw,
        "thumbHeight": th,
        "sha256": f_sha,
        "thumbSha256": t_sha,
        "bytes": f_bytes,
        "thumbBytes": t_bytes,
        "boxesCount": len(parsed_boxes),
        "metadataClean": True,
        "renderedAt": datetime.now(timezone.utc).isoformat(timespec="seconds"),
    }


def parse_args() -> argparse.Namespace:
    parser = argparse.ArgumentParser(
        description="证书本地离线不可逆隐私脱敏 + 防盗水印 + 双规格零元数据 WebP 压制"
    )
    parser.add_argument(
        "--base-dir",
        type=Path,
        default=DEFAULT_BASE_DIR,
        help="流水线临时工作根目录（默认 tmp/cert-pipeline）",
    )
    parser.add_argument(
        "--only",
        action="append",
        default=[],
        help="仅重新渲染指定 certKey（支持逗号分隔或重复传参）",
    )
    return parser.parse_args()


def main() -> None:
    ensure_tmp_gitignored()
    ensure_cwebp_available()
    font_path = find_font_path()
    args = parse_args()

    base_dir = args.base_dir
    if not base_dir.is_absolute():
        base_dir = (REPO_ROOT / base_dir).resolve()
    masks_dir = base_dir / "masks"
    dist_dir = base_dir / "dist"
    dist_dir.mkdir(parents=True, exist_ok=True)

    if not masks_dir.is_dir():
        sys.stderr.write(f"[ERROR] 找不到打码配置目录：{masks_dir}\n")
        sys.exit(1)

    only_keys: set[str] = set()
    for raw_item in args.only:
        for part in raw_item.split(","):
            k = part.strip()
            if k.endswith(".mask.json"):
                k = k[: -len(".mask.json")]
            if k:
                only_keys.add(k)

    mask_files = sorted(masks_dir.glob("*.mask.json"))
    if only_keys:
        mask_files = [
            p for p in mask_files if p.name[: -len(".mask.json")] in only_keys
        ]
        found_keys = {p.name[: -len(".mask.json")] for p in mask_files}
        missing = sorted(only_keys - found_keys)
        if missing:
            sys.stderr.write(
                f"[ERROR] 未在 {masks_dir} 中找到以下 certKey 对应的 .mask.json：{', '.join(missing)}\n"
            )
            sys.exit(1)

    if not mask_files:
        sys.stderr.write(f"[ERROR] {masks_dir} 下没有找到任何 *.mask.json 文件。\n")
        sys.exit(1)

    manifest_path = dist_dir / "manifest.json"
    existing_items: dict[str, Any] = {}
    if only_keys and manifest_path.is_file():
        try:
            old_manifest = json.loads(manifest_path.read_text(encoding="utf-8"))
            if isinstance(old_manifest.get("items"), dict):
                existing_items = dict(old_manifest["items"])
        except Exception:
            existing_items = {}

    print(f"[redact] 字体：{font_path}")
    print(f"[redact] 待处理证书数：{len(mask_files)}")

    for idx, mp in enumerate(mask_files, start=1):
        entry = process_one_mask(mp, base_dir, dist_dir, font_path)
        existing_items[entry["certKey"]] = entry
        print(
            f"  [{idx}/{len(mask_files)}] {entry['certKey']}: "
            f"full {entry['width']}x{entry['height']} ({entry['bytes'] / 1024:.1f} KB), "
            f"thumb {entry['thumbWidth']}x{entry['thumbHeight']} ({entry['thumbBytes'] / 1024:.1f} KB), "
            f"boxes={entry['boxesCount']}, meta=clean"
        )

    ordered_keys = sorted(existing_items.keys())
    manifest = {
        "generatedAt": datetime.now(timezone.utc).isoformat(timespec="seconds"),
        "baseDir": str(base_dir),
        "count": len(ordered_keys),
        "items": {k: existing_items[k] for k in ordered_keys},
        "list": [existing_items[k] for k in ordered_keys],
    }
    tmp_manifest = manifest_path.with_suffix(".json.tmp")
    tmp_manifest.write_text(
        json.dumps(manifest, ensure_ascii=False, indent=2) + "\n", encoding="utf-8"
    )
    tmp_manifest.replace(manifest_path)
    print(f"[redact] 完成！清单已写入：{manifest_path}")


if __name__ == "__main__":
    main()
