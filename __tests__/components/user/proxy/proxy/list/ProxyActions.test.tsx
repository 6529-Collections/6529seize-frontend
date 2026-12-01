import { render, screen } from '@testing-library/react';
import ProxyActions from '@/components/user/proxy/proxy/list/ProxyActions';

jest.mock('@/components/user/proxy/proxy/list/ProxyActionRow', () => (props: any) => (
  <div data-testid="row">{props.action.id}</div>
));

const baseProfile = { id: 'p1' } as any;

function buildAction(id: string, start: number, end: number | null) {
  return {
    id,
    start_time: start,
    end_time: end,
  } as any;
}

describe('ProxyActions', () => {
  it('preserves input order among pending actions with different dates', () => {
    const actions = [
      buildAction('a1', 100, null),
      buildAction('a2', 200, null),
      buildAction('a3', 300, 800),
      buildAction('a4', 400, 700),
    ];
    render(
      <ProxyActions profileProxy={{ actions } as any} profile={baseProfile} isSelf={false} />
    );
    const ids = screen.getAllByTestId('row').map((e) => e.textContent);
    expect(ids).toEqual(['a1', 'a2', 'a3', 'a4']);
  });

  it('preserves input order among accepted actions with different end times', () => {
    const actions = [
      { ...buildAction('a1', 100, 500), accepted_at: 200 },
      { ...buildAction('a2', 200, 800), accepted_at: 300 },
      { ...buildAction('a3', 300, 700), accepted_at: 400 },
    ];
    render(
      <ProxyActions profileProxy={{ actions } as any} profile={baseProfile} isSelf={true} />
    );
    const ids = screen.getAllByTestId('row').map((e) => e.textContent);
    expect(ids).toEqual(['a1', 'a2', 'a3']);
  });

  it('groups by display status without changing the original actions', () => {
    const actions = [
      { ...buildAction('accepted-expired', 500, 900), accepted_at: 550 },
      buildAction('pending-older', 100, null),
      { ...buildAction('revoked', 700, null), accepted_at: 750, revoked_at: 800 },
      buildAction('pending-newer', 300, null),
      { ...buildAction('rejected', 800, null), rejected_at: 850 },
      { ...buildAction('accepted-current', 200, null), accepted_at: 250 },
      buildAction('pending-tied', 300, null),
    ];
    const originalIds = actions.map((action) => action.id);
    render(
      <ProxyActions profileProxy={{ actions } as any} profile={baseProfile} isSelf={true} />
    );

    expect(screen.getAllByTestId('row').map((row) => row.textContent)).toEqual([
      'pending-older',
      'pending-newer',
      'pending-tied',
      'accepted-expired',
      'accepted-current',
      'revoked',
      'rejected',
    ]);
    expect(actions.map((action) => action.id)).toEqual(originalIds);
  });
});
