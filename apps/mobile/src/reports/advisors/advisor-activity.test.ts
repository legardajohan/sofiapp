import { activityStacks } from './advisor-activity';

describe('activityStacks', () => {
  it('converts seconds to hours and drops empty segments', () => {
    const stacks = activityStacks(
      [
        { seconds: 7200, color: 'a' },
        { seconds: 0, color: 'b' },
      ],
      2,
    );
    expect(stacks).toEqual([{ value: 2, color: 'a', marginBottom: 2 }]);
  });

  it('keeps one zero-height stack for a period without activity, so the chart never gets an empty array', () => {
    const stacks = activityStacks(
      [
        { seconds: 0, color: 'a' },
        { seconds: 0, color: 'b' },
      ],
      2,
    );
    expect(stacks).toEqual([{ value: 0, color: 'a', marginBottom: 0 }]);
  });
});
