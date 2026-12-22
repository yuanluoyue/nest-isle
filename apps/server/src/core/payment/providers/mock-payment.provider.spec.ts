import { BadRequestException } from '@nestjs/common';
import { MockPaymentProvider } from './mock-payment.provider';

describe('MockPaymentProvider', () => {
  const secret = 'mock-secret';
  const provider = new MockPaymentProvider(secret);

  it('createPayment 生成 mock 支付单号与收银台地址', async () => {
    const result = await provider.createPayment({
      orderNo: 'NI20260101000000ABCD',
      amount: 9900,
      currency: 'CNY',
      subject: '专业版 · 月付',
    });

    expect(result.providerOrderId).toMatch(/^mock_[0-9a-f]{32}$/);
    expect(result.payUrl).toBe('/mock-pay?orderNo=NI20260101000000ABCD');
    expect(result.payload).toEqual({
      providerOrderId: result.providerOrderId,
      amount: 9900,
      currency: 'CNY',
    });
  });

  it('签名对相同入参稳定，入参变化后不同', () => {
    const a = provider.sign('N1', 'paid', 'mock_1');
    const b = provider.sign('N1', 'paid', 'mock_1');
    const c = provider.sign('N1', 'failed', 'mock_1');

    expect(a).toBe(b);
    expect(a).not.toBe(c);
    expect(a).toMatch(/^[0-9a-f]{64}$/);
  });

  it('parseWebhook 校验签名并返回解析结果', async () => {
    const signature = provider.signCallback('N1', 'paid', 'mock_1');

    const parsed = await provider.parseWebhook(
      { 'x-mock-signature': signature },
      { orderNo: 'N1', status: 'paid', providerOrderId: 'mock_1' },
    );

    expect(parsed).toEqual({
      orderNo: 'N1',
      providerOrderId: 'mock_1',
      status: 'paid',
      raw: { orderNo: 'N1', status: 'paid', providerOrderId: 'mock_1' },
    });
  });

  it('支持数组形式的签名头', async () => {
    const signature = provider.signCallback('N1', 'paid', 'mock_1');

    await expect(
      provider.parseWebhook(
        { 'x-mock-signature': [signature] },
        { orderNo: 'N1', status: 'paid', providerOrderId: 'mock_1' },
      ),
    ).resolves.toMatchObject({ status: 'paid' });
  });

  it('缺少签名时拒绝', async () => {
    await expect(
      provider.parseWebhook(
        {},
        { orderNo: 'N1', status: 'paid', providerOrderId: 'mock_1' },
      ),
    ).rejects.toThrow(BadRequestException);
  });

  it('缺少必要字段时拒绝', async () => {
    const signature = provider.sign('N1', 'paid', 'mock_1');

    await expect(
      provider.parseWebhook(
        { 'x-mock-signature': signature },
        { orderNo: '', status: 'paid', providerOrderId: 'mock_1' },
      ),
    ).rejects.toThrow('回调缺少必要字段');
  });

  it('签名错误时拒绝（含长度不同的签名）', async () => {
    await expect(
      provider.parseWebhook(
        { 'x-mock-signature': 'short' },
        { orderNo: 'N1', status: 'paid', providerOrderId: 'mock_1' },
      ),
    ).rejects.toThrow('回调签名校验失败');
  });

  it('未知支付状态时拒绝', async () => {
    const signature = provider.sign('N1', 'unknown', 'mock_1');

    await expect(
      provider.parseWebhook(
        { 'x-mock-signature': signature },
        { orderNo: 'N1', status: 'unknown', providerOrderId: 'mock_1' },
      ),
    ).rejects.toThrow(/未知的支付状态/);
  });
});
