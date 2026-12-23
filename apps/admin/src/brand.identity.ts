/**
 * 后台品牌默认值。
 * 由 scripts/init-project.mjs 根据根目录 project.config.json 同步生成，请勿手改。
 * 运行时优先取后端返回的组织名称，这里只作为接口不可用时的兜底。
 */
export const ADMIN_BRAND_IDENTITY = {
  name: 'Nest Isle',
} as const;
