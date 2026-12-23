/**
 * 应用常量（业务固定值）
 *
 * 项目标识（名称 / 标题 / 库名 / 桶名 / 初始账号密码）统一来自 app.identity.ts，
 * 再由根目录 project.config.json 通过 `pnpm identity:sync` 同步，换项目时只需改那一处。
 * 其余业务常量写死在这里，不要再用 env 派生。
 * 为什么不用 `APP_NAME` 派生出 DB_NAME / JWT_SECRET / BUCKET：
 *   1. 派生不会减少配置，只会把同一个事实变成 4 个来源，改名时无法判断谁跟着变；
 *   2. 静默默认值是模板里最危险的模式（JWT_SECRET 默认可推导 == 密钥公开）；
 *   3. 排障时要反推命名规则，比多写一行显式配置贵得多。
 */
import { PROJECT_IDENTITY } from './app.identity';

export const APP_NAME = PROJECT_IDENTITY.name;

/** 展示名（登录页 / Swagger 标题） */
export const APP_TITLE = PROJECT_IDENTITY.title;

/** 数据库名，与 docker/docker-compose.yml 的 POSTGRES_DB 保持一致 */
export const DB_NAME = PROJECT_IDENTITY.dbName;

/** 对象存储默认桶 */
export const STORAGE_BUCKET = PROJECT_IDENTITY.storageBucket;

/** 默认组织 code / 初始展示名（仅首次建库使用，之后以数据库为准） */
export const DEFAULT_TENANT_CODE = PROJECT_IDENTITY.defaultTenantCode;
export const DEFAULT_TENANT_NAME = PROJECT_IDENTITY.defaultTenantName;

/** 默认邮件发件人 */
export const DEFAULT_EMAIL_FROM = PROJECT_IDENTITY.defaultEmailFrom;

/** 种子数据里的管理员角色 code */
export const ADMIN_ROLE_CODE = 'admin';

/** 默认管理员账号（首次启动 seed 时创建） */
export const DEFAULT_ADMIN_USERNAME = PROJECT_IDENTITY.defaultAdminUsername;

/** 默认管理员初始密码（仅 seed 创建管理员时使用，不走环境变量） */
export const DEFAULT_ADMIN_PASSWORD = PROJECT_IDENTITY.defaultAdminPassword;

/** C 端注册用户的默认角色 code */
export const DEFAULT_MEMBER_ROLE_CODE = 'member';

/**
 * AI 计费：每 1000 token 扣多少额度。
 * 放在常量里而不是 env：这是产品定价，不是环境差异。
 */
export const CREDITS_PER_1K_TOKENS = 1;

/**
 * 把一次调用的 token 数换算成额度消耗。
 *
 * 向上取整 + 至少扣 1：否则短对话（<1000 token）全部免费，
 * 刷接口的成本会全部落在自己身上。所有调用 AI 的入口都必须走这里，
 * 免得哪天有人补一个新入口忘了扣费。
 */
export function creditsForTokens(totalTokens: number): number {
  const tokens = Number.isFinite(totalTokens) ? Math.max(0, totalTokens) : 0;
  return Math.max(1, Math.ceil(tokens / 1000) * CREDITS_PER_1K_TOKENS);
}

/**
 * 默认部门（根部门）的稳定标识。
 *
 * 为什么用 code 而不是名字：部门名是给用户看的，随时会被改（「总公司」→「总部」）；
 * 注册时要往默认部门挂人，如果按名字查，改一次名就再也挂不上了。
 * code 一经创建不再变，是唯一可靠的锚点。
 */
export const DEFAULT_DEPT_CODE = 'hq';

/** 默认部门的初始名称（仅种子创建时使用，之后改名字不影响挂载关系） */
export const DEFAULT_DEPT_NAME = '总公司';

/**
 * 登录失败锁定策略。
 *
 * 为什么是「账号维度 5 次 / 15 分钟」而不是「IP 维度」：
 * 撞库脚本换 IP 的成本远低于换账号，按 IP 拦基本拦不住；
 * 代价是知道用户名的人可以恶意把别人锁住 15 分钟——所以锁定时间要短，
 * 并且要留登录日志里的 IP 便于追溯。
 */
export const LOGIN_MAX_FAILURES = 5;

/** 失败计数窗口（秒）。窗口内没再失败就自动清零。 */
export const LOGIN_FAILURE_WINDOW_SECONDS = 15 * 60;

/** 达到阈值后锁定的时长（秒） */
export const LOGIN_LOCK_SECONDS = 15 * 60;
