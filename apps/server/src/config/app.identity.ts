/**
 * 项目身份配置。
 * 由 scripts/init-project.mjs 根据根目录 project.config.json 同步生成，请勿手改。
 * 换项目：修改 project.config.json 后执行 `pnpm identity:sync`。
 */
export const PROJECT_IDENTITY = {
  name: 'nest-isle',
  title: 'Nest Isle',
  dbName: 'nest_isle',
  storageBucket: 'nest-isle',
  defaultTenantCode: 'default',
  defaultTenantName: 'Nest Isle',
  defaultEmailFrom: 'no-reply@nest-isle.local',
  defaultAdminUsername: 'admin',
  defaultAdminPassword: 'Admin@2026',
} as const;
