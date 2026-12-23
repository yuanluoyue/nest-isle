/**
 * 品牌默认值。
 * 由 scripts/init-project.mjs 根据根目录 project.config.json 同步生成，请勿手改。
 * 运行时可用 VITE_APP_NAME / VITE_BRAND_* / VITE_APP_STORAGE_KEY 覆盖（见 lib/config.ts）。
 */
export const BRAND_IDENTITY = {
  name: 'Nest Isle',
  tagline: '把产品做出来，别再做脚手架',
  description: '账号体系、订阅计费、额度管理、可插拔可观测性 —— 该有的都有，不该有的都不在。',
  email: 'hello@nestisle.dev',
  github: 'https://github.com',
  storageKey: 'nest-isle-auth',
} as const;
