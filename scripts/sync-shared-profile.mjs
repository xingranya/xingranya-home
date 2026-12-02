import fs from 'node:fs';
import path from 'node:path';

/**
 * 双站共享资料核对与单源同步工具（默认 --check 只读比对，传 --apply 将主页荣誉奖项同步至博客关于页）
 * 单源真值：xingranya-home/src/content/config/site.config.json -> about.awards
 */
const applyMode = process.argv.includes('--apply');
const homeRoot = process.cwd();
const blogRoot = path.resolve(process.env.XINGRANYA_BLOG_ROOT || path.join(homeRoot, '../xingranya-blog'));

const siteConfigPath = path.join(homeRoot, 'src/content/config/site.config.json');
const blogAboutPath = path.join(blogRoot, 'source/about/index.md');

if (!fs.existsSync(blogAboutPath)) {
  console.error(`未找到博客关于页：${blogAboutPath}`);
  process.exit(1);
}

const siteConfig = JSON.parse(fs.readFileSync(siteConfigPath, 'utf8'));
const awards = Array.isArray(siteConfig.about?.awards) ? siteConfig.about.awards : [];
const expectedBlock = [
  '<!-- shared:awards:start -->',
  ...awards.map((item) => `- **${String(item).trim()}**`),
  '<!-- shared:awards:end -->',
].join('\n');

const blogAbout = fs.readFileSync(blogAboutPath, 'utf8');
const pattern = /<!-- shared:awards:start -->[\s\S]*?<!-- shared:awards:end -->/;

if (!pattern.test(blogAbout)) {
  console.error('博客关于页缺少 <!-- shared:awards:start --> / <!-- shared:awards:end --> 标记。');
  process.exit(1);
}

const currentBlock = blogAbout.match(pattern)[0];
if (currentBlock === expectedBlock) {
  console.log(`双站荣誉奖项已完全一致（共 ${awards.length} 项）。`);
  process.exit(0);
}

if (!applyMode) {
  console.log('检测到双站荣誉奖项存在差异！运行 `npm run sync:shared -- --apply` 即可自动同步。');
  process.exit(1);
}

const updated = blogAbout.replace(pattern, expectedBlock);
fs.writeFileSync(blogAboutPath, updated, 'utf8');
console.log(`已将主页 ${awards.length} 项荣誉奖项同步至博客 ${blogAboutPath}。`);
