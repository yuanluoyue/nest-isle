import { describe, expect, it } from 'vitest';
import { buildListSearch, parseListQuery } from './useListQuery';

describe('parseListQuery', () => {
  it('没有参数时返回默认值', () => {
    expect(parseListQuery('', { page: 1, pageSize: 10 })).toEqual({ page: 1, pageSize: 10 });
  });

  it('page / pageSize 默认按数字解析', () => {
    expect(parseListQuery('?page=3&pageSize=20', { page: 1, pageSize: 10 })).toEqual({
      page: 3,
      pageSize: 20,
    });
  });

  it('按 options 解析数字与布尔字段', () => {
    const query = parseListQuery(
      '?status=0&enabled=true&includeChildDept=false',
      { page: 1, pageSize: 10 },
      { numbers: ['status'], booleans: ['enabled', 'includeChildDept'] },
    );
    expect(query).toEqual({
      page: 1,
      pageSize: 10,
      status: 0,
      enabled: true,
      includeChildDept: false,
    });
  });

  it('非法数字回退默认值，空值被忽略', () => {
    const query = parseListQuery('?page=abc&keyword=&name=alice', {
      page: 1,
      pageSize: 10,
    });
    expect(query).toEqual({ page: 1, pageSize: 10, name: 'alice' });
  });
});

describe('buildListSearch', () => {
  it('默认值不写入 URL', () => {
    const search = buildListSearch({ page: 1, pageSize: 10 }, { page: 1, pageSize: 10 });
    expect(search).toBe('');
  });

  it('写入非默认值与数字 0', () => {
    const search = buildListSearch(
      { page: 1, pageSize: 10 },
      { page: 2, pageSize: 20, status: 0, keyword: 'admin' },
    );
    expect(search).toBe('page=2&pageSize=20&status=0&keyword=admin');
  });

  it('清空的字段不写入 URL', () => {
    const search = buildListSearch(
      { page: 1, pageSize: 10 },
      { page: 1, pageSize: 10, keyword: undefined, status: undefined },
    );
    expect(search).toBe('');
  });
});
