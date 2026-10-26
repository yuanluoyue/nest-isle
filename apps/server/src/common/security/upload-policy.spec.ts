import {
  assertUploadAllowed,
  UploadRejectedError,
  MAX_AVATAR_SIZE,
} from './upload-policy';

const base = { size: 1024 };

describe('assertUploadAllowed', () => {
  it('接受扩展名与 MIME 匹配的图片', () => {
    const result = assertUploadAllowed({
      ...base,
      originalname: 'a.PNG',
      mimetype: 'image/png',
    });
    expect(result.ext).toBe('.png');
  });

  it('接受常见文档', () => {
    expect(() =>
      assertUploadAllowed({
        ...base,
        originalname: '报表.xlsx',
        mimetype:
          'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
      }),
    ).not.toThrow();
  });

  it('拒绝 html / svg 等可执行内容', () => {
    for (const name of ['a.html', 'b.svg', 'c.js']) {
      expect(() =>
        assertUploadAllowed({
          ...base,
          originalname: name,
          mimetype: 'image/png',
        }),
      ).toThrow(UploadRejectedError);
    }
  });

  it('扩展名与 MIME 不一致时拒绝（伪造 Content-Type）', () => {
    expect(() =>
      assertUploadAllowed({
        ...base,
        originalname: 'fake.png',
        mimetype: 'text/html',
      }),
    ).toThrow(UploadRejectedError);
  });

  it('未知扩展名拒绝', () => {
    expect(() =>
      assertUploadAllowed({
        ...base,
        originalname: 'a.unknown',
        mimetype: 'application/octet-stream',
      }),
    ).toThrow(UploadRejectedError);
  });

  it('无扩展名拒绝', () => {
    expect(() =>
      assertUploadAllowed({
        ...base,
        originalname: 'noext',
        mimetype: 'image/png',
      }),
    ).toThrow(UploadRejectedError);
  });

  it('超限大小拒绝', () => {
    expect(() =>
      assertUploadAllowed(
        {
          originalname: 'a.png',
          mimetype: 'image/png',
          size: MAX_AVATAR_SIZE + 1,
        },
        { maxSize: MAX_AVATAR_SIZE },
      ),
    ).toThrow(UploadRejectedError);
  });

  it('图片模式下拒绝 pdf', () => {
    expect(() =>
      assertUploadAllowed(
        { ...base, originalname: 'a.pdf', mimetype: 'application/pdf' },
        { imagesOnly: true },
      ),
    ).toThrow(UploadRejectedError);
  });
});
