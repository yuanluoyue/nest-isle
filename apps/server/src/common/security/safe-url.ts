import { BadRequestException } from '@nestjs/common';
import { isIP } from 'net';

export interface SafeUrlOptions {
  /** 允许访问的域名白名单；为空表示除了内网之外都允许 */
  allowedHosts: string[];
  /** 是否允许访问内网地址（本地开发连自己家的 mock 服务时才打开） */
  allowPrivateNetwork: boolean;
}

const BLOCKED_HOSTNAMES = new Set([
  'localhost',
  'localhost.localdomain',
  'metadata',
  'metadata.google.internal',
]);

/** 私有 / 环回 / 链路本地 / 保留地址 */
function isPrivateAddress(ip: string): boolean {
  const version = isIP(ip);
  if (version === 4) {
    const [a, b] = ip.split('.').map(Number);
    if (a === 10) return true;
    if (a === 127) return true;
    if (a === 0) return true;
    if (a === 169 && b === 254) return true; // 云厂商 metadata
    if (a === 172 && b >= 16 && b <= 31) return true;
    if (a === 192 && b === 168) return true;
    if (a === 100 && b >= 64 && b <= 127) return true; // CGNAT
    return false;
  }
  if (version === 6) {
    const normalized = ip.toLowerCase();
    if (normalized === '::1' || normalized === '::') return true;
    if (normalized.startsWith('fc') || normalized.startsWith('fd')) return true; // ULA
    if (normalized.startsWith('fe80')) return true; // link-local
    // IPv4-mapped
    const mapped = normalized.match(/^::ffff:(\d+\.\d+\.\d+\.\d+)$/);
    if (mapped) return isPrivateAddress(mapped[1]);
    return false;
  }
  return false;
}

/**
 * 表单「API 数据源」是用户可填任意 URL 的服务端请求，
 * 不校验就是教科书级 SSRF：`http://169.254.169.254/latest/meta-data/`
 * 能直接把云主机凭证打出去。
 *
 * 说明：这里做的是字面量校验，不防 DNS rebinding（域名解析后才指向内网）。
 * 需要更强防护时，接一层固定出口代理或 egress 策略。
 */
export function assertSafeRemoteUrl(raw: string, options: SafeUrlOptions): URL {
  let url: URL;
  try {
    url = new URL(raw);
  } catch {
    throw new BadRequestException(`数据源 URL 非法: ${raw}`);
  }

  if (url.protocol !== 'http:' && url.protocol !== 'https:') {
    throw new BadRequestException(
      `数据源仅支持 http/https，收到 ${url.protocol}`,
    );
  }

  // IPv6 在 URL 里是带方括号的（[::1]），isIP 认不出来，先剥掉
  const hostname = url.hostname.toLowerCase().replace(/^\[(.*)\]$/, '$1');

  if (options.allowedHosts.length > 0) {
    const allowed = options.allowedHosts.some(
      (host) =>
        hostname === host.toLowerCase() ||
        hostname.endsWith(`.${host.toLowerCase()}`),
    );
    if (!allowed) {
      throw new BadRequestException(`数据源域名不在白名单内: ${hostname}`);
    }
  }

  if (options.allowPrivateNetwork) return url;

  if (BLOCKED_HOSTNAMES.has(hostname)) {
    throw new BadRequestException(`数据源不允许访问内网地址: ${hostname}`);
  }

  // 域名解析出来是公网还是内网，这里拿不到；只拦截字面量 IP
  if (isIP(hostname) && isPrivateAddress(hostname)) {
    throw new BadRequestException(`数据源不允许访问内网地址: ${hostname}`);
  }

  return url;
}
