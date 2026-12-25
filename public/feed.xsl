<?xml version="1.0" encoding="UTF-8"?>
<xsl:stylesheet version="1.0"
  xmlns:xsl="http://www.w3.org/1999/XSL/Transform"
  xmlns:atom="http://www.w3.org/2005/Atom">
  <xsl:output method="html" encoding="UTF-8" indent="yes" doctype-system="about:legacy-compat" />

  <xsl:template match="/">
    <html lang="zh-CN">
      <head>
        <meta charset="UTF-8" />
        <meta name="viewport" content="width=device-width, initial-scale=1.0" />
        <title><xsl:value-of select="/rss/channel/title" /> · RSS 订阅</title>
        <style>
          :root {
            color-scheme: light dark;
            --paper: #FDF6F8;
            --card: rgba(255, 255, 255, 0.9);
            --card-hover: #FFFFFF;
            --border: rgba(255, 192, 203, 0.55);
            --border-strong: rgba(255, 143, 166, 0.72);
            --ink: #1E293B;
            --ink-body: #334155;
            --ink-muted: #64748B;
            --accent: #C43D61;
            --accent-fill: #C43D61;
            --accent-wash: #FFF5F7;
            --accent-text-on-fill: #FFFFFF;
            --shadow: 0 1px 3px rgba(15, 23, 42, 0.03), 0 8px 24px -10px rgba(15, 23, 42, 0.06);
          }

          @media (prefers-color-scheme: dark) {
            :root {
              --paper: #17131E;
              --card: rgba(36, 27, 42, 0.9);
              --card-hover: rgba(45, 34, 52, 0.96);
              --border: rgba(255, 143, 180, 0.24);
              --border-strong: rgba(255, 168, 192, 0.45);
              --ink: #F1F5F9;
              --ink-body: #CBD5E1;
              --ink-muted: #94A3B8;
              --accent: #FFA8C0;
              --accent-fill: #FFA8C0;
              --accent-wash: rgba(255, 168, 192, 0.12);
              --accent-text-on-fill: #17131E;
              --shadow: 0 1px 3px rgba(0, 0, 0, 0.24), 0 10px 28px -12px rgba(0, 0, 0, 0.42);
            }
          }

          * { box-sizing: border-box; }

          body {
            margin: 0;
            padding: 36px 16px 64px;
            background: var(--paper);
            color: var(--ink);
            font-family: -apple-system, BlinkMacSystemFont, "PingFang SC", "Hiragino Sans GB", "Noto Sans SC", "Microsoft YaHei", "Segoe UI", sans-serif;
            line-height: 1.7;
            -webkit-font-smoothing: antialiased;
          }

          .wrap {
            max-width: 720px;
            margin: 0 auto;
          }

          .sheet {
            background: var(--card);
            border: 1px solid var(--border);
            border-radius: 5px;
            padding: 28px 28px 24px;
            box-shadow: var(--shadow);
          }

          .eyebrow {
            font-family: ui-monospace, SFMono-Regular, Menlo, Consolas, monospace;
            font-size: 11px;
            letter-spacing: 0.08em;
            text-transform: uppercase;
            color: var(--accent);
            margin-bottom: 10px;
          }

          h1 {
            margin: 0 0 8px;
            font-family: "Noto Serif SC", "Source Han Serif SC", "Songti SC", Georgia, serif;
            font-size: clamp(1.5rem, 3.6vw, 2rem);
            line-height: 1.3;
            color: var(--ink);
          }

          .desc {
            margin: 0 0 18px;
            font-size: 0.94rem;
            color: var(--ink-body);
          }

          .actions {
            display: flex;
            flex-wrap: wrap;
            align-items: center;
            gap: 8px;
            margin-bottom: 18px;
          }

          .btn {
            display: inline-flex;
            align-items: center;
            gap: 6px;
            padding: 6px 12px;
            border-radius: 4px;
            border: 1px solid var(--border);
            background: var(--card);
            color: var(--ink-body);
            font-size: 12px;
            font-weight: 500;
            text-decoration: none;
            cursor: pointer;
            transition: border-color 0.18s ease, background-color 0.18s ease, color 0.18s ease;
          }

          .btn:hover {
            border-color: var(--border-strong);
            color: var(--accent);
            background: var(--accent-wash);
          }

          .btn-primary {
            border-color: transparent;
            background: var(--accent-fill);
            color: var(--accent-text-on-fill);
          }

          .btn-primary:hover {
            opacity: 0.9;
            background: var(--accent-fill);
            color: var(--accent-text-on-fill);
          }

          .feed-url-box {
            display: flex;
            align-items: center;
            gap: 8px;
            padding: 8px 12px;
            border-radius: 5px;
            border: 1px solid var(--border);
            background: var(--accent-wash);
            font-family: ui-monospace, SFMono-Regular, Menlo, Consolas, monospace;
            font-size: 12px;
            color: var(--ink-body);
            word-break: break-all;
          }

          .meta-bar {
            display: flex;
            flex-wrap: wrap;
            justify-content: space-between;
            gap: 6px 16px;
            margin-top: 14px;
            padding-top: 14px;
            border-top: 1px solid var(--border);
            font-family: ui-monospace, SFMono-Regular, Menlo, Consolas, monospace;
            font-size: 11px;
            color: var(--ink-muted);
          }

          .list-head {
            display: flex;
            align-items: baseline;
            justify-content: space-between;
            margin: 26px 0 12px;
            padding: 0 2px;
          }

          .list-head h2 {
            margin: 0;
            font-family: "Noto Serif SC", "Source Han Serif SC", "Songti SC", Georgia, serif;
            font-size: 1.05rem;
            color: var(--ink);
          }

          .count {
            font-family: ui-monospace, SFMono-Regular, Menlo, Consolas, monospace;
            font-size: 11px;
            color: var(--ink-muted);
          }

          .item {
            display: block;
            padding: 16px 18px;
            margin-bottom: 10px;
            border-radius: 5px;
            border: 1px solid var(--border);
            background: var(--card);
            text-decoration: none;
            color: inherit;
            box-shadow: var(--shadow);
            transition: transform 0.18s ease, border-color 0.18s ease, background-color 0.18s ease;
          }

          .item:hover {
            transform: translateY(-1.5px);
            border-color: var(--border-strong);
            background: var(--card-hover);
          }

          .item-title {
            margin: 0 0 6px;
            font-family: "Noto Serif SC", "Source Han Serif SC", "Songti SC", Georgia, serif;
            font-size: 1.04rem;
            font-weight: 700;
            line-height: 1.45;
            color: var(--ink);
          }

          .item:hover .item-title {
            color: var(--accent);
          }

          .item-desc {
            margin: 0 0 10px;
            font-size: 0.875rem;
            color: var(--ink-body);
            line-height: 1.65;
          }

          .item-meta {
            display: flex;
            flex-wrap: wrap;
            align-items: center;
            gap: 8px;
            font-family: ui-monospace, SFMono-Regular, Menlo, Consolas, monospace;
            font-size: 11px;
            color: var(--ink-muted);
          }

          .tag {
            padding: 1px 7px;
            border-radius: 4px;
            background: var(--accent-wash);
            border: 1px solid var(--border);
            color: var(--accent);
          }

          .empty {
            padding: 28px 18px;
            border: 1px dashed var(--border);
            border-radius: 5px;
            text-align: center;
            font-size: 0.9rem;
            color: var(--ink-muted);
          }

          footer {
            margin-top: 28px;
            text-align: center;
            font-size: 12px;
            color: var(--ink-muted);
          }

          footer a {
            color: var(--accent);
            text-decoration: none;
          }

          footer a:hover {
            text-decoration: underline;
          }

          @media (max-width: 520px) {
            body { padding: 20px 12px 48px; }
            .sheet { padding: 20px 18px; }
            .item { padding: 14px 14px; }
          }
        </style>
      </head>
      <body>
        <main class="wrap">
          <section class="sheet">
            <div class="eyebrow">RSS 2.0 · 订阅预览</div>
            <h1><xsl:value-of select="/rss/channel/title" /></h1>
            <p class="desc"><xsl:value-of select="/rss/channel/description" /></p>

            <div class="actions">
              <button type="button" class="btn btn-primary" id="copy-feed-btn">复制订阅地址</button>
              <a class="btn" href="https://xran.uk/">返回主页</a>
              <a class="btn" href="https://blog.xran.uk/atom.xml" target="_blank" rel="noopener noreferrer">博客 Atom 订阅 ↗</a>
            </div>

            <div class="feed-url-box">
              <span id="feed-url">
                <xsl:choose>
                  <xsl:when test="/rss/channel/atom:link/@href">
                    <xsl:value-of select="/rss/channel/atom:link/@href" />
                  </xsl:when>
                  <xsl:otherwise>https://xran.uk/feed.xml</xsl:otherwise>
                </xsl:choose>
              </span>
            </div>

            <div class="meta-bar">
              <span>语言：<xsl:value-of select="/rss/channel/language" /></span>
              <span>更新：<xsl:value-of select="/rss/channel/lastBuildDate" /></span>
            </div>
          </section>

          <div class="list-head">
            <h2>公开手记</h2>
            <span class="count">共 <xsl:value-of select="count(/rss/channel/item)" /> 篇</span>
          </div>

          <xsl:choose>
            <xsl:when test="count(/rss/channel/item) &gt; 0">
              <xsl:for-each select="/rss/channel/item">
                <a class="item">
                  <xsl:attribute name="href"><xsl:value-of select="link" /></xsl:attribute>
                  <h3 class="item-title"><xsl:value-of select="title" /></h3>
                  <p class="item-desc"><xsl:value-of select="description" /></p>
                  <div class="item-meta">
                    <xsl:if test="category != ''">
                      <span class="tag"><xsl:value-of select="category" /></span>
                    </xsl:if>
                    <span><xsl:value-of select="pubDate" /></span>
                  </div>
                </a>
              </xsl:for-each>
            </xsl:when>
            <xsl:otherwise>
              <div class="empty">暂无已公开的手记条目，欢迎订阅博客 Atom 获取技术长文更新。</div>
            </xsl:otherwise>
          </xsl:choose>

          <footer>
            复制上方链接添加到任意 RSS 阅读器即可订阅。技术长文见
            <a href="https://blog.xran.uk/" target="_blank" rel="noopener noreferrer">blog.xran.uk</a>
            ·
            <a href="https://blog.xran.uk/atom.xml" target="_blank" rel="noopener noreferrer">atom.xml</a>
          </footer>
        </main>

        <script><![CDATA[
          (function () {
            var btn = document.getElementById('copy-feed-btn');
            var urlEl = document.getElementById('feed-url');
            if (!btn || !urlEl) return;
            var rawUrl = (urlEl.textContent || '').trim() || window.location.href;
            btn.addEventListener('click', function () {
              var done = function () {
                btn.textContent = '已复制地址';
                window.setTimeout(function () {
                  btn.textContent = '复制订阅地址';
                }, 1800);
              };
              if (navigator.clipboard && navigator.clipboard.writeText) {
                navigator.clipboard.writeText(rawUrl).then(done).catch(function () {
                  fallback();
                });
              } else {
                fallback();
              }
              function fallback() {
                var input = document.createElement('textarea');
                input.value = rawUrl;
                input.setAttribute('readonly', 'readonly');
                input.style.position = 'fixed';
                input.style.opacity = '0';
                document.body.appendChild(input);
                input.select();
                try {
                  document.execCommand('copy');
                  done();
                } catch (_err) {
                  btn.textContent = '请手动复制下方地址';
                }
                document.body.removeChild(input);
              }
            });
          })();
        ]]></script>
      </body>
    </html>
  </xsl:template>
</xsl:stylesheet>
