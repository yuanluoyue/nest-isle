import { readdirSync, readFileSync, statSync, existsSync } from 'node:fs';
import path from 'node:path';
import { gzipSync } from 'node:zlib';

/**
 * 前端产物体积预算：防止 JS 悄悄膨胀。
 * 只统计 dist/assets 下的 .js 文件（gzip 后），CSS / 图片不计入。
 */
const root = path.resolve(import.meta.dirname, '..');
const BUDGET_KB = {
  web: 160,
  admin: 900,
};

const gzipKb = (file) => Math.round(gzipSync(readFileSync(file)).length / 1024);

const failures = [];
for (const [app, budget] of Object.entries(BUDGET_KB)) {
  const dir = path.join(root, 'apps', app, 'dist', 'assets');
  if (!existsSync(dir)) {
    failures.push(`${app}: 找不到构建产物 ${path.relative(root, dir)}`);
    continue;
  }
  let total = 0;
  const files = [];
  for (const entry of readdirSync(dir)) {
    if (!entry.endsWith('.js')) continue;
    const file = path.join(dir, entry);
    if (!statSync(file).isFile()) continue;
    const kb = gzipKb(file);
    total += kb;
    files.push(`${entry} ${kb}KB`);
  }
  if (total > budget) {
    failures.push(
      `${app}: gzip ${total}KB 超过预算 ${budget}KB（${files.sort().join(', ')}）`,
    );
  } else {
    console.log(`${app}: ${total}KB / ${budget}KB gzip`);
  }
}

if (failures.length > 0) {
  console.error('\n产物体积预算失败：');
  for (const failure of failures) console.error(`  - ${failure}`);
  process.exit(1);
}
