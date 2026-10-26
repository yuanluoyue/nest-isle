import * as dotenv from 'dotenv';
import * as path from 'path';

/**
 * 统一的 .env 加载入口。
 *
 * 生产环境的配置一律由编排层（compose / k8s / 云平台）注入，
 * 这里只在非生产环境读取本地文件，避免「镜像里躺着一份 .env」。
 */
export function loadEnv(): void {
  if (process.env.NODE_ENV === 'production') return;
  dotenv.config({
    path: ['.env.local', '.env'].map((file) =>
      path.resolve(process.cwd(), file),
    ),
    override: true,
    quiet: true,
  });
}
