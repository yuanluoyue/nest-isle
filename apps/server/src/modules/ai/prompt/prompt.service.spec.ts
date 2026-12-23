import { PromptService } from './prompt.service';

function createService() {
  const db = {
    query: {
      sysAiPrompt: { findMany: jest.fn() },
    },
    delete: jest
      .fn()
      .mockReturnValue({ where: jest.fn().mockResolvedValue(undefined) }),
  };
  const service = new PromptService({ db } as any);
  return { service, db };
}

describe('PromptService.clearSeedData', () => {
  it('没有演示 Prompt 时不执行删除', async () => {
    const { service, db } = createService();
    db.query.sysAiPrompt.findMany.mockResolvedValue([]);

    await expect(service.clearSeedData()).resolves.toEqual({ deleted: 0 });
    expect(db.delete).not.toHaveBeenCalled();
  });

  it('按 seedKey 清理演示 Prompt 并返回删除数量', async () => {
    const { service, db } = createService();
    db.query.sysAiPrompt.findMany.mockResolvedValue([
      { id: 'p1' },
      { id: 'p2' },
    ]);

    await expect(service.clearSeedData()).resolves.toEqual({ deleted: 2 });
    expect(db.delete).toHaveBeenCalled();
  });
});
