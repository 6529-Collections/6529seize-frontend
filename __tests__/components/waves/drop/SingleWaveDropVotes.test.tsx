import React from 'react';
import { act, render, screen } from '@testing-library/react';
import { setHeadInBlock } from "@/lib/chain-waves/headMarks";
import { SingleWaveDropVotes } from '@/components/waves/drop/SingleWaveDropVotes';

jest.mock('next/link', () => ({ __esModule: true, default: ({ href, children }: any) => <a href={href}>{children}</a> }));
jest.mock('@/components/drops/view/utils/DropVoteProgressing', () => ({ __esModule: true, default: (props: any) => <div data-testid='progress' data-current={props.current} data-projected={props.projected}/>}));

const useDropInteractionRules = jest.fn();
jest.mock('@/hooks/drops/useDropInteractionRules', () => ({ useDropInteractionRules: (...a: any[]) => useDropInteractionRules(...a) }));

const dropBase: any = {
  rating: -5,
  rating_prediction: -5,
  raters_count: 2,
  top_raters: [ { profile: { handle:'bob', pfp:null }, rating: 3 } ],
  wave: { voting_credit_type: 'CIC' },
  context_profile_context: { rating: -2 }
};

it('shows user vote when voting ended', () => {
  useDropInteractionRules.mockReturnValue({ isVotingEnded: true, isWinner: false });
  const { container } = render(<SingleWaveDropVotes drop={dropBase} />);
  expect(container.textContent).toContain('Your votes:');
  expect(container.textContent).toContain('-2');
});

it('hides user vote when voting ongoing', () => {
  useDropInteractionRules.mockReturnValue({ isVotingEnded: false, isWinner: false });
  render(<SingleWaveDropVotes drop={dropBase} />);
  expect(screen.queryByText(/Your votes/)).toBeNull();
});

it("says the total's last rise is in a block, not final yet", () => {
  useDropInteractionRules.mockReturnValue({
    isVotingEnded: false,
    isWinner: false,
  });
  act(() => setHeadInBlock(new Set(["drop-1"])));
  render(
    <SingleWaveDropVotes drop={{ ...dropBase, id: "drop-1", rating: 4321 }} />
  );
  expect(screen.getByText("4,321")).toHaveAttribute("tabindex", "0");
  act(() => setHeadInBlock(new Set()));
});
