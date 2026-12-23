#!/usr/bin/env node
/**
 * 模板身份残留检查。
 *
 * 目的：品牌名、库名、桶名等只能出现在 project.config.json 与生成文件里，
 * 源码中一律走常量或 env，避免换项目时出现「改了 A 忘了 B」。
 * 由 `pnpm identity:check` 在 CI 中执行。
 */
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const cfg = JSON.parse(
  fs.readFileSync(path.join(root, 'project.config.json'), 'utf8'),
);

// docker/config 下的可观测性配置由 init-project.mjs 同步，已在 identity:check 第一步校验
const SCAN_DIRS = ['apps/server/src', 'apps/web/src', 'apps/admin/src'];

const ALLOWED_FILES = new Set([
  'apps/server/src/config/app.identity.ts',
  'apps/web/src/lib/brand.identity.ts',
  'apps/admin/src/brand.identity.ts',
]);

const EXTENSIONS = new Set(['.ts', '.tsx', '.js', '.jsx', '.yml', '.yaml', '.json', '.html']);

// 当前项目的身份字面量 + 模板原始名称（改项目后旧名字不应再出现在源码里）
const tokens = new Set(
  [
    cfg.name,
    cfg.title,
    cfg.dbName,
    cfg.storageBucket,
    cfg.defaultEmailFrom,
    'nest-isle',
    'nest_isle',
    'Nest Isle',
  ].filter(Boolean),
);

function walk(dir, files = []) {
  if (!fs.existsSync(dir)) return files;
  for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
    const abs = path.join(dir, entry.name);
    if (entry.isDirectory()) {
      if (entry.name === 'node_modules' || entry.name === 'dist') continue;
      walk(abs, files);
    } else if (EXTENSIONS.has(path.extname(entry.name))) {
      files.push(abs);
    }
  }
  return files;
}

const findings = [];
for (const dir of SCAN_DIRS) {
  for (const abs of walk(path.join(root, dir))) {
    const rel = path.relative(root, abs).split(path.sep).join('/');
    if (ALLOWED_FILES.has(rel)) continue;
    const lines = fs.readFileSync(abs, 'utf8').split('\n');
    lines.forEach((line, index) => {
      // 共享包名是 workspace 依赖标识，不属于品牌硬编码
      const sanitized = line
        .replaceAll(cfg.sharedPackage, '')
        .replaceAll('@nest-isle/shared', '');
      for (const token of tokens) {
        if (sanitized.includes(token)) {
          findings.push(`${rel}:${index + 1} 出现硬编码身份 "${token}"`);
          break;
        }
      }
    });
  }
}

if (findings.length > 0) {
  console.error(
    '发现硬编码的项目身份，请改为引用常量/环境变量：\n' +
      findings.map((item) => `  - ${item}`).join('\n'),
  );
  process.exit(1);
}

console.log('identity residue check passed');
