import { BadRequestException } from '@nestjs/common';
import { assertSafeRemoteUrl } from './safe-url';

const open = { allowedHosts: [], allowPrivateNetwork: false };
const allowPrivate = { allowedHosts: [], allowPrivateNetwork: true };

describe('assertSafeRemoteUrl', () => {
  it('放行公网 https', () => {
    expect(
      assertSafeRemoteUrl('https://api.example.com/options', open).host,
    ).toBe('api.example.com');
  });

  it('拒绝非 http/https 协议', () => {
    expect(() => assertSafeRemoteUrl('file:///etc/passwd', open)).toThrow(
      BadRequestException,
    );
    expect(() => assertSafeRemoteUrl('gopher://x', open)).toThrow(
      BadRequestException,
    );
  });

  it('拒绝云厂商 metadata 地址', () => {
    expect(() =>
      assertSafeRemoteUrl('http://169.254.169.254/latest/meta-data/', open),
    ).toThrow(/内网/);
  });

  it.each([
    'http://localhost:9000/x',
    'http://127.0.0.1/x',
    'http://10.1.2.3/x',
    'http://192.168.1.1/x',
    'http://172.16.0.1/x',
    'http://[::1]/x',
  ])('拒绝内网地址 %s', (url) => {
    expect(() => assertSafeRemoteUrl(url, open)).toThrow(BadRequestException);
  });

  it('allowPrivateNetwork=true 时允许内网（本地联调用）', () => {
    expect(
      assertSafeRemoteUrl('http://127.0.0.1:3000/x', allowPrivate).port,
    ).toBe('3000');
  });

  it('白名单生效：只允许列出的域名及其子域', () => {
    const options = {
      allowedHosts: ['example.com'],
      allowPrivateNetwork: false,
    };
    expect(assertSafeRemoteUrl('https://example.com/a', options).host).toBe(
      'example.com',
    );
    expect(assertSafeRemoteUrl('https://api.example.com/a', options).host).toBe(
      'api.example.com',
    );
    expect(() => assertSafeRemoteUrl('https://evil.com/a', options)).toThrow(
      /白名单/,
    );
    // 后缀伪装
    expect(() =>
      assertSafeRemoteUrl('https://example.com.evil.io/a', options),
    ).toThrow(/白名单/);
  });

  it('非法 URL 抛错', () => {
    expect(() => assertSafeRemoteUrl('not a url', open)).toThrow(/非法/);
  });
});
