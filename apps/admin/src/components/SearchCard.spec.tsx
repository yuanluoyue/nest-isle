import { describe, it, expect } from 'vitest';
import { renderToStaticMarkup } from 'react-dom/server';
import { SearchCard } from './SearchCard';

describe('SearchCard', () => {
  it('渲染卡片容器与栅格行，并保留子内容', () => {
    const html = renderToStaticMarkup(
      <SearchCard>
        <input placeholder="关键字" />
      </SearchCard>,
    );

    expect(html).toContain('ant-card');
    expect(html).toContain('ant-row');
    expect(html).toContain('placeholder="关键字"');
    expect(html).toContain('margin-bottom:16px');
  });
});
