#!/usr/bin/env node
/**
 * 项目身份同步脚本。
 *
 * 用法：
 *   pnpm identity:sync    按 project.config.json 写入所有身份相关文件
 *   pnpm identity:check   只校验是否同步，不写文件（CI 用）
 *
 * 设计原则：project.config.json 是唯一事实来源；其他文件都由本脚本生成或改写，
 * 不靠人肉全局替换。生成文件带「请勿手改」注释，改完配置重跑一次即可。
 */
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const checkOnly = process.argv.includes('--check');

const cfg = JSON.parse(
  fs.readFileSync(path.join(root, 'project.config.json'), 'utf8'),
);

const REQUIRED_KEYS = [
  'name',
  'sharedPackage',
  'title',
  'dbName',
  'storageBucket',
  'defaultTenantCode',
  'defaultTenantName',
  'defaultEmailFrom',
  'defaultAdminUsername',
  'defaultAdminPassword',
  'storageKey',
  'adminTitle',
  'webTitle',
  'webDescription',
  'brandTagline',
  'brandDescription',
  'brandEmail',
  'brandGithub',
];

const missing = REQUIRED_KEYS.filter(
  (key) => typeof cfg[key] !== 'string' || cfg[key].trim() === '',
);
if (missing.length > 0) {
  console.error(`project.config.json 缺少字段: ${missing.join(', ')}`);
  process.exit(1);
}

const q = (value) =>
  `'${String(value).replace(/\\/g, '\\\\').replace(/'/g, "\\'")}'`;

const htmlEscape = (value) =>
  String(value)
    .replace(/&/g, '&amp;')
    .replace(/"/g, '&quot;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;');

const targets = new Map();

// 同步前记录旧值：用于把 README 目录树、共享包引用等从旧名字改成新名字
const oldProjectName = JSON.parse(
  fs.readFileSync(path.join(root, 'package.json'), 'utf8'),
).name;
const oldSharedPackage = JSON.parse(
  fs.readFileSync(path.join(root, 'packages/shared/package.json'), 'utf8'),
).name;
const oldIdentityPath = path.join(root, 'apps/server/src/config/app.identity.ts');
const oldTitle = fs.existsSync(oldIdentityPath)
  ? /title:\s*'([^']*)'/.exec(fs.readFileSync(oldIdentityPath, 'utf8'))?.[1]
  : undefined;

function setContent(relPath, content) {
  targets.set(relPath, content);
}

function transform(relPath, fn) {
  const abs = path.join(root, relPath);
  const before = fs.readFileSync(abs, 'utf8');
  const eol = before.includes('\r\n') ? '\r\n' : '\n';
  // 保持原文件的换行风格，避免同步时产生整文件 diff
  setContent(relPath, fn(before).replace(/\r?\n/g, eol));
}

function mustReplace(content, regex, replacer, label) {
  if (!regex.test(content)) {
    throw new Error(`同步失败：${label} 未匹配到目标内容`);
  }
  return content.replace(regex, replacer);
}

// ───────────── 生成文件 ─────────────

setContent(
  'apps/server/src/config/app.identity.ts',
  `/**
 * 项目身份配置。
 * 由 scripts/init-project.mjs 根据根目录 project.config.json 同步生成，请勿手改。
 * 换项目：修改 project.config.json 后执行 \`pnpm identity:sync\`。
 */
export const PROJECT_IDENTITY = {
  name: ${q(cfg.name)},
  title: ${q(cfg.title)},
  dbName: ${q(cfg.dbName)},
  storageBucket: ${q(cfg.storageBucket)},
  defaultTenantCode: ${q(cfg.defaultTenantCode)},
  defaultTenantName: ${q(cfg.defaultTenantName)},
  defaultEmailFrom: ${q(cfg.defaultEmailFrom)},
  defaultAdminUsername: ${q(cfg.defaultAdminUsername)},
  defaultAdminPassword: ${q(cfg.defaultAdminPassword)},
} as const;
`,
);

setContent(
  'apps/web/src/lib/brand.identity.ts',
  `/**
 * 品牌默认值。
 * 由 scripts/init-project.mjs 根据根目录 project.config.json 同步生成，请勿手改。
 * 运行时可用 VITE_APP_NAME / VITE_BRAND_* / VITE_APP_STORAGE_KEY 覆盖（见 lib/config.ts）。
 */
export const BRAND_IDENTITY = {
  name: ${q(cfg.title)},
  tagline: ${q(cfg.brandTagline)},
  description: ${q(cfg.brandDescription)},
  email: ${q(cfg.brandEmail)},
  github: ${q(cfg.brandGithub)},
  storageKey: ${q(cfg.storageKey)},
} as const;
`,
);

setContent(
  'apps/admin/src/brand.identity.ts',
  `/**
 * 后台品牌默认值。
 * 由 scripts/init-project.mjs 根据根目录 project.config.json 同步生成，请勿手改。
 * 运行时优先取后端返回的组织名称，这里只作为接口不可用时的兜底。
 */
export const ADMIN_BRAND_IDENTITY = {
  name: ${q(cfg.title)},
} as const;
`,
);

// ───────────── 改写文件 ─────────────

transform('package.json', (content) =>
  mustReplace(
    content,
    /("name":\s*")[^"]+(")/,
    `$1${cfg.name}$2`,
    'package.json name',
  ),
);

transform('packages/shared/package.json', (content) =>
  mustReplace(
    content,
    /("name":\s*")[^"]+(")/,
    `$1${cfg.sharedPackage}$2`,
    'shared package name',
  ),
);

for (const file of ['apps/admin/package.json', 'apps/web/package.json']) {
  transform(file, (content) => {
    if (oldSharedPackage === cfg.sharedPackage) return content;
    if (!content.includes(oldSharedPackage)) {
      throw new Error(`同步失败：${file} 未找到依赖 ${oldSharedPackage}`);
    }
    return content.replaceAll(oldSharedPackage, cfg.sharedPackage);
  });
}

/** 把源码里对共享包的旧引用改成新包名 */
function syncSharedImports(relDir) {
  const dir = path.join(root, relDir);
  if (!fs.existsSync(dir)) return;
  const walk = (current) => {
    for (const entry of fs.readdirSync(current, { withFileTypes: true })) {
      const abs = path.join(current, entry.name);
      if (entry.isDirectory()) {
        if (entry.name === 'node_modules' || entry.name === 'dist') continue;
        walk(abs);
      } else if (/\.(ts|tsx)$/.test(entry.name)) {
        const content = fs.readFileSync(abs, 'utf8');
        if (oldSharedPackage !== cfg.sharedPackage && content.includes(oldSharedPackage)) {
          setContent(
            path.relative(root, abs).split(path.sep).join('/'),
            content.replaceAll(oldSharedPackage, cfg.sharedPackage),
          );
        }
      }
    }
  };
  walk(dir);
}

syncSharedImports('apps/admin/src');
syncSharedImports('apps/web/src');

transform('apps/web/index.html', (content) => {
  let next = mustReplace(
    content,
    /<meta\s+name="description"\s+content="[^"]*"\s*\/?>/,
    `<meta name="description" content="${htmlEscape(cfg.webDescription)}" />`,
    'web index.html description',
  );
  next = mustReplace(
    next,
    /<title>[^<]*<\/title>/,
    `<title>${htmlEscape(cfg.webTitle)}</title>`,
    'web index.html title',
  );
  return next;
});

transform('apps/admin/index.html', (content) =>
  mustReplace(
    content,
    /<title>[^<]*<\/title>/,
    `<title>${htmlEscape(cfg.adminTitle)}</title>`,
    'admin index.html title',
  ),
);

function setEnvValue(content, key, value) {
  const regex = new RegExp(`^${key}=.*$`, 'm');
  if (!regex.test(content)) {
    throw new Error(`同步失败：环境变量示例缺少 ${key}`);
  }
  return content.replace(regex, `${key}=${value}`);
}

function setCommentedEnvValue(content, key, value) {
  const regex = new RegExp(`^# ${key}=.*$`, 'm');
  if (!regex.test(content)) {
    throw new Error(`同步失败：环境变量示例缺少 # ${key}`);
  }
  return content.replace(regex, `# ${key}=${value}`);
}

transform('apps/server/.env.example', (content) => {
  let next = content;
  next = setEnvValue(next, 'DB_NAME', cfg.dbName);
  next = setEnvValue(next, 'MINIO_BUCKET', cfg.storageBucket);
  next = setEnvValue(next, 'EMAIL_FROM', cfg.defaultEmailFrom);
  next = setEnvValue(next, 'OTEL_SERVICE_NAME', cfg.name);
  next = setCommentedEnvValue(next, 'TENANT_CODE', cfg.defaultTenantCode);
  next = setCommentedEnvValue(next, 'TENANT_NAME', cfg.defaultTenantName);
  return next;
});

transform('docker/.env.example', (content) => {
  let next = content;
  if (!/^COMPOSE_PROJECT_NAME=/m.test(next)) {
    next = `COMPOSE_PROJECT_NAME=${cfg.name}\n${next}`;
  } else {
    next = setEnvValue(next, 'COMPOSE_PROJECT_NAME', cfg.name);
  }
  next = setEnvValue(next, 'POSTGRES_DB', cfg.dbName);
  next = setEnvValue(next, 'MINIO_BUCKET', cfg.storageBucket);
  next = setEnvValue(next, 'VITE_APP_NAME', cfg.title);
  next = setEnvValue(next, 'OTEL_SERVICE_NAME', cfg.name);
  return next;
});

setContent(
  'apps/web/.env.example',
  `# 品牌与展示（不填则使用 apps/web/src/lib/brand.identity.ts 的默认值）
VITE_APP_NAME=${cfg.title}
VITE_BRAND_TAGLINE=${cfg.brandTagline}
VITE_BRAND_DESCRIPTION=${cfg.brandDescription}
VITE_BRAND_EMAIL=${cfg.brandEmail}
VITE_BRAND_GITHUB=${cfg.brandGithub}
# 登录态在 localStorage 中的 key
VITE_APP_STORAGE_KEY=${cfg.storageKey}
`,
);

transform('apps/admin/.env.example', (content) =>
  mustReplace(
    content,
    /^VITE_APP_NAME=.*$/m,
    `VITE_APP_NAME="${cfg.title}"`,
    'admin .env.example VITE_APP_NAME',
  ),
);

function syncCompose(content) {
  let next = content;
  next = next.replace(
    /\$\{COMPOSE_PROJECT_NAME:-[^}]+\}/g,
    () => `\${COMPOSE_PROJECT_NAME:-${cfg.name}}`,
  );
  next = next.replace(
    /\$\{POSTGRES_DB:-[^}]+\}/g,
    () => `\${POSTGRES_DB:-${cfg.dbName}}`,
  );
  next = next.replace(
    /\$\{MINIO_BUCKET:-[^}]+\}/g,
    () => `\${MINIO_BUCKET:-${cfg.storageBucket}}`,
  );
  next = next.replace(
    /\$\{OTEL_SERVICE_NAME:-[^}]+\}/g,
    () => `\${OTEL_SERVICE_NAME:-${cfg.name}}`,
  );
  next = next.replace(
    /\$\{VITE_APP_NAME:-[^}]+\}/g,
    () => `\${VITE_APP_NAME:-${cfg.title}}`,
  );
  return next;
}

for (const file of [
  'docker/docker-compose.yml',
  'docker/docker-compose.dev.yml',
  'docker/docker-compose.observability.yml',
]) {
  transform(file, syncCompose);
}

transform('apps/web/Dockerfile', (content) =>
  mustReplace(
    content,
    /^ARG VITE_APP_NAME=.*$/m,
    `ARG VITE_APP_NAME=${cfg.title}`,
    'web Dockerfile VITE_APP_NAME',
  ),
);

transform('apps/admin/Dockerfile', (content) =>
  mustReplace(
    content,
    /^ARG VITE_APP_NAME=.*$/m,
    `ARG VITE_APP_NAME=${cfg.title}`,
    'admin Dockerfile VITE_APP_NAME',
  ),
);

transform('docker/config/prometheus.yml', (content) =>
  mustReplace(
    content,
    /^(\s*-\s*job_name:\s*')[^']+(')/m,
    `$1${cfg.name}-server$2`,
    'prometheus job_name',
  ),
);

transform('docker/config/tempo.yml', (content) =>
  mustReplace(
    content,
    /^(\s*service:\s*).*$/m,
    `$1${cfg.name}`,
    'tempo service',
  ),
);

transform(
  'docker/config/grafana/provisioning/datasources/datasources.yml',
  (content) =>
    mustReplace(
      content,
      /^(\s*value:\s*')[^']+(')/m,
      `$1${cfg.name}$2`,
      'grafana datasource service value',
    ),
);

transform(
  'docker/config/grafana/provisioning/dashboards/json/http-overview.json',
  (content) => {
    let next = mustReplace(
      content,
      /("uid":\s*")[^"]+(")/,
      `$1${cfg.name}-http$2`,
      'grafana dashboard uid',
    );
    next = mustReplace(
      next,
      /("title":\s*")[^"]+(")/,
      `$1${cfg.title} / HTTP Overview$2`,
      'grafana dashboard title',
    );
    next = mustReplace(
      next,
      /("tags":\s*)\[[^\]]*\]/,
      `$1["${cfg.name}", "starter"]`,
      'grafana dashboard tags',
    );
    return next;
  },
);

transform('README.md', (content) => {
  let next = mustReplace(
    content,
    /^# .+$/m,
    `# ${cfg.title}`,
    'README title',
  );
  if (oldProjectName && oldProjectName !== cfg.name) {
    next = next.replaceAll(`${oldProjectName}/`, `${cfg.name}/`);
  }
  const lines = next.split('\n');
  const index = lines.findIndex((line) =>
    line.includes('| 管理后台 | http://localhost:5173 |'),
  );
  if (index === -1) {
    throw new Error('同步失败：README 未找到管理后台账号说明行');
  }
  lines[index] =
    `| 管理后台 | http://localhost:5173 | \`${cfg.defaultAdminUsername}\` / \`${cfg.defaultAdminPassword}\`（上线前务必修改） |`;
  return lines.join('\n');
});

if (fs.existsSync(path.join(root, 'docs/observability.md'))) {
  transform('docs/observability.md', (content) => {
    if (!oldTitle || oldTitle === cfg.title) return content;
    return content.replaceAll(
      `${oldTitle} / HTTP Overview`,
      `${cfg.title} / HTTP Overview`,
    );
  });
}

// ───────────── 校验 / 写入 ─────────────

const mismatches = [];
const written = [];

for (const [relPath, expected] of targets) {
  const abs = path.join(root, relPath);
  const current = fs.existsSync(abs) ? fs.readFileSync(abs, 'utf8') : null;
  if (current === expected) continue;

  if (checkOnly) {
    mismatches.push(relPath);
  } else {
    fs.mkdirSync(path.dirname(abs), { recursive: true });
    fs.writeFileSync(abs, expected, 'utf8');
    written.push(relPath);
  }
}

if (checkOnly) {
  if (mismatches.length > 0) {
    console.error(
      `以下文件与 project.config.json 不同步，请执行 pnpm identity:sync：\n` +
        mismatches.map((file) => `  - ${file}`).join('\n'),
    );
    process.exit(1);
  }
  console.log('identity check passed');
} else {
  if (written.length === 0) {
    console.log('identity already in sync');
  } else {
    console.log(`identity synced (${written.length} files):`);
    for (const file of written) console.log(`  - ${file}`);
  }
}
