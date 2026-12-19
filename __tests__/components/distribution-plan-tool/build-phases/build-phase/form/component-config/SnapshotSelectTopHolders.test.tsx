import userEvent from '@testing-library/user-event';
import React from 'react';
import { render, screen, within } from '@testing-library/react';
import SnapshotSelectTopHolders from '@/components/distribution-plan-tool/build-phases/build-phase/form/component-config/SnapshotSelectTopHolders';
import { DistributionPlanToolContext } from '@/components/distribution-plan-tool/DistributionPlanToolContext';
import { AllowlistOperationCode, Pool } from '@/components/allowlist-tool/allowlist-tool.types';

const operations = [
  {
    id: '1',
    createdAt: 0,
    order: 0,
    allowlistId: 'a',
    hasRan: false,
    code: AllowlistOperationCode.CREATE_TOKEN_POOL,
    params: {
      id: 'tp1',
      contract: '0x33fd426905f149f8376e227d0c9d3340aad17af1',
      blockNo: 99
    }
  }
] as any;

const config = {
  snapshotId: 'tp1',
  snapshotType: Pool.TOKEN_POOL,
  snapshotSchema: 'erc1155',
  groupSnapshotId: null,
  excludeComponentWinners: [],
  excludeSnapshots: [],
  topHoldersFilter: null,
  tokenIds: null,
  uniqueWalletsCount: 10
} as any;

const Wrapper: React.FC<{children: React.ReactNode}> = ({ children }) => (
  <DistributionPlanToolContext.Provider value={{ operations } as any}>
    {children}
  </DistributionPlanToolContext.Provider>
);

describe('SnapshotSelectTopHolders', () => {
  it('shows tdh and unique token options when conditions met', async () => {
    render(
      <SnapshotSelectTopHolders
        onSelectTopHoldersSkip={jest.fn()}
        onSelectTopHoldersFilter={jest.fn()}
        config={config}
        title="title"
        onClose={jest.fn()}
      />,
      { wrapper: Wrapper }
    );
    const user = userEvent.setup();
    const group = screen.getByRole('group', { name: 'Ranked by' });
    const choices = within(group).getByRole('list');
    expect(within(choices).getAllByRole('listitem')).toHaveLength(3);
    const tdh = within(choices).getByRole('button', { name: 'TDH', pressed: false });
    expect(screen.getByRole('spinbutton', { name: 'From (included)' })).toBeEnabled();
    expect(screen.getByRole('spinbutton', { name: 'To (included)' })).toBeEnabled();
    const total = within(choices).getByRole('button', { name: 'Total tokens count', pressed: true });
    const unique = within(choices).getByRole('button', { name: 'Unique tokens count' });
    await user.tab();
    expect(total).toHaveFocus();
    await user.tab();
    expect(unique).toHaveFocus();
    await user.keyboard(' ');
    expect(unique).toHaveAttribute('aria-pressed', 'true');
    await user.tab();
    expect(tdh).toHaveFocus();
    await user.keyboard('{Enter}');
    expect(tdh).toHaveAttribute('aria-pressed', 'true');
    expect(total).toHaveAttribute('aria-pressed', 'false');
    expect(unique).toHaveAttribute('aria-pressed', 'false');
  });

  it('shows only total tokens option otherwise', () => {
    const simpleConfig = { ...config, snapshotId: null, snapshotSchema: null };
    render(
      <SnapshotSelectTopHolders
        onSelectTopHoldersSkip={jest.fn()}
        onSelectTopHoldersFilter={jest.fn()}
        config={simpleConfig as any}
        title="title"
        onClose={jest.fn()}
      />,
      { wrapper: ({ children }) => (
        <DistributionPlanToolContext.Provider value={{ operations: [] } as any}>
          {children}
        </DistributionPlanToolContext.Provider>
      ) }
    );
    expect(screen.queryByText('TDH')).toBeNull();
    expect(screen.queryByText('Unique tokens count')).toBeNull();
    expect(screen.getByText('Total tokens count')).toBeInTheDocument();
  });
});
