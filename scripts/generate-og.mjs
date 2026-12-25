import { spawnSync } from 'node:child_process';
import path from 'node:path';

/**
 * 构建期静态 OG 分享图生成脚本（1200×630 粉笺质感 PNG）
 * 输出：public/og/{home,about,archives,diaries,says,friends,wallpapers,now}.png
 * 环境缺失 python3 / Pillow / 中文字体时安全跳过并退出 0，兼容 Linux CI。
 */
const root = process.cwd();
const outDir = path.join(root, 'public', 'og');
const avatarPath = path.join(root, 'public', 'avatar.png');

const CARDS = [
  { file: 'home.png', section: 'HOME', title: '星苒鸭', subtitle: '热爱代码 · 持续折腾 · 享受创造' },
  { file: 'about.png', section: 'ABOUT', title: '关于我', subtitle: '简介 · 荣誉奖项 · 精选项目 · 联系方式' },
  { file: 'archives.png', section: 'ARCHIVES', title: '归档', subtitle: '按时间回看手记与双站动态' },
  { file: 'diaries.png', section: 'DIARIES', title: '手记', subtitle: '零散记录与思考片段' },
  { file: 'says.png', section: 'SAYS', title: '说说', subtitle: '日常近况与随想' },
  { file: 'friends.png', section: 'FRIENDS', title: '友链', subtitle: '志同道合的朋友们' },
  { file: 'wallpapers.png', section: 'WALLPAPERS', title: '番剧墙', subtitle: '追过的故事与光影切片' },
  { file: 'now.png', section: 'NOW', title: '近况', subtitle: '此刻专注与常用工具' },
];

const PYTHON_SCRIPT = `
import json
import os
import random
import sys
from pathlib import Path

try:
    from PIL import Image, ImageDraw, ImageFilter, ImageFont
except Exception as exc:
    print(f"[og] 跳过生成：未检测到 Pillow（{exc}）")
    sys.exit(0)

FONT_CANDIDATES = [
    ("/System/Library/Fonts/Hiragino Sans GB.ttc", 2, 0),
    ("/System/Library/Fonts/STHeiti Medium.ttc", 1, 1),
    ("/System/Library/Fonts/STHeiti Light.ttc", 1, 1),
]

def load_fonts():
    for font_path, bold_idx, reg_idx in FONT_CANDIDATES:
        if os.path.exists(font_path):
            try:
                return (
                    font_path,
                    ImageFont.truetype(font_path, 76, index=bold_idx),
                    ImageFont.truetype(font_path, 30, index=reg_idx),
                    ImageFont.truetype(font_path, 20, index=bold_idx),
                    ImageFont.truetype(font_path, 22, index=reg_idx),
                    ImageFont.truetype(font_path, 24, index=bold_idx),
                )
            except Exception:
                continue
    return None

fonts = load_fonts()
if not fonts:
    print("[og] 跳过生成：未检测到可用中文字体。")
    sys.exit(0)

font_path, title_font, sub_font, eyebrow_font, footer_font, domain_font = fonts
payload = json.loads(sys.stdin.read())
out_dir = Path(payload["outDir"])
avatar_path = Path(payload["avatarPath"])
cards = payload["cards"]
out_dir.mkdir(parents=True, exist_ok=True)

W, H = 1200, 630
BG = (253, 246, 248, 255)          # #FDF6F8 粉笺纸
CARD_FILL = (255, 252, 253, 244)   # 近白信笺面
BORDER = (242, 198, 211, 220)      # 淡粉细边
SAKURA_INK = (196, 61, 97, 255)    # #C43D61 樱花墨
INK = (30, 41, 59, 255)            # #1E293B 主墨
MUTED = (100, 116, 139, 255)       # #64748B 次墨
FAINT = (148, 163, 184, 255)       # #94A3B8 淡墨
DIVIDER = (242, 210, 220, 200)

# 预生成一张确定性微纸纹，保证克制出版纸感且构建可复现
rng = random.Random(20261225)
grain_layer = Image.new("RGBA", (W, H), (0, 0, 0, 0))
grain_px = grain_layer.load()
for y in range(0, H, 2):
    for x in range(0, W, 2):
        delta = rng.randint(0, 100)
        if delta < 18:
            grain_px[x, y] = (196, 130, 148, 14)
        elif delta > 88:
            grain_px[x, y] = (255, 255, 255, 18)

# 预裁剪圆形头像（4× 超采样抗锯齿）
avatar_img = None
if avatar_path.exists():
    raw_av = Image.open(avatar_path).convert("RGBA")
    size = 116
    ss = 4
    hi = size * ss
    ring_pad = 6
    canvas_size = size + ring_pad * 2 + 4
    hi_canvas = canvas_size * ss
    raw_av = raw_av.resize((hi, hi), Image.Resampling.LANCZOS)
    mask = Image.new("L", (hi, hi), 0)
    ImageDraw.Draw(mask).ellipse((0, 0, hi - 1, hi - 1), fill=255)
    hi_avatar = Image.new("RGBA", (hi_canvas, hi_canvas), (0, 0, 0, 0))
    offset = (ring_pad + 2) * ss
    hi_avatar.paste(raw_av, (offset, offset), mask)
    ImageDraw.Draw(hi_avatar).ellipse(
        (2 * ss, 2 * ss, hi_canvas - 2 * ss - 1, hi_canvas - 2 * ss - 1),
        outline=BORDER,
        width=2 * ss,
    )
    avatar_img = hi_avatar.resize((canvas_size, canvas_size), Image.Resampling.LANCZOS)

def render_card(card):
    canvas = Image.new("RGBA", (W, H), BG)

    # 右上与左下极克制的樱粉圆晕（无廉价渐变）
    petal_layer = Image.new("RGBA", (W, H), (0, 0, 0, 0))
    pd = ImageDraw.Draw(petal_layer)
    pd.ellipse((915, -135, 1345, 295), fill=(255, 205, 218, 92))
    pd.ellipse((-120, 410, 260, 790), fill=(255, 224, 232, 85))
    pd.ellipse((1020, 420, 1140, 540), fill=(255, 214, 224, 70))
    petal_layer = petal_layer.filter(ImageFilter.GaussianBlur(radius=36))
    canvas = Image.alpha_composite(canvas, petal_layer)
    canvas = Image.alpha_composite(canvas, grain_layer)

    # 内层粉笺卡片极轻漫射阴影
    card_box = (64, 56, W - 64, H - 56)
    shadow = Image.new("RGBA", (W, H), (0, 0, 0, 0))
    ImageDraw.Draw(shadow).rounded_rectangle(
        (card_box[0], card_box[1] + 6, card_box[2], card_box[3] + 6),
        radius=12,
        fill=(100, 48, 66, 18),
    )
    shadow = shadow.filter(ImageFilter.GaussianBlur(radius=14))
    canvas = Image.alpha_composite(canvas, shadow)

    overlay = Image.new("RGBA", (W, H), (0, 0, 0, 0))
    draw = ImageDraw.Draw(overlay)
    draw.rounded_rectangle(card_box, radius=12, fill=CARD_FILL, outline=BORDER, width=2)

    # 顶部眉标与抗锯齿圆点
    left_x = 128
    top_y = 116
    dot = Image.new("RGBA", (40, 40), (0, 0, 0, 0))
    ImageDraw.Draw(dot).ellipse((0, 0, 39, 39), fill=SAKURA_INK)
    dot = dot.resize((10, 10), Image.Resampling.LANCZOS)
    overlay.paste(dot, (left_x, top_y + 7), dot)
    eyebrow = f"XRAN.UK  ·  {card['section']}"
    draw.text((left_x + 22, top_y), eyebrow, font=eyebrow_font, fill=SAKURA_INK)

    # 右上角圆形头像 + 极细樱粉环（已含 4× 超采样抗锯齿外环）
    if avatar_img is not None:
        ax = W - 128 - avatar_img.width + 8
        ay = 100
        overlay.paste(avatar_img, (ax, ay), avatar_img)

    # 主标题与副标
    draw.text((left_x, 224), card["title"], font=title_font, fill=INK)
    draw.text((left_x, 336), card["subtitle"], font=sub_font, fill=MUTED)

    # 右下极淡装饰短线 + 底部细分割线
    line_y = H - 146
    draw.line((left_x, line_y, W - 128, line_y), fill=DIVIDER, width=2)

    motto = "把复杂问题拆简单，把简单方案做扎实。"
    draw.text((left_x, line_y + 30), motto, font=footer_font, fill=FAINT)

    domain = "xran.uk"
    bbox = draw.textbbox((0, 0), domain, font=domain_font)
    domain_w = bbox[2] - bbox[0]
    draw.text((W - 128 - domain_w, line_y + 28), domain, font=domain_font, fill=SAKURA_INK)

    out = Image.alpha_composite(canvas, overlay).convert("RGB")
    target = out_dir / card["file"]
    out.save(target, format="PNG", optimize=True)

for item in cards:
    render_card(item)

print(f"[og] 已使用 {os.path.basename(font_path)} 生成 {len(cards)} 张 OG 卡片 → {out_dir}")
`;

function main() {
  const probe = spawnSync('python3', ['--version'], { stdio: 'pipe', encoding: 'utf8' });
  if (probe.error || probe.status !== 0) {
    console.log('[og] 跳过生成：未检测到 python3 环境。');
    process.exit(0);
  }

  const run = spawnSync('python3', ['-c', PYTHON_SCRIPT], {
    input: JSON.stringify({ outDir, avatarPath, cards: CARDS }),
    encoding: 'utf8',
    stdio: ['pipe', 'inherit', 'inherit'],
  });

  if (run.error || run.status !== 0) {
    console.warn(`[og] 生成过程返回异常（code=${run.status}），按 CI 容错规则跳过。`);
    process.exit(0);
  }
}

main();
