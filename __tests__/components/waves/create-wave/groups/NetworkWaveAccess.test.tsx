import { render, screen } from "@testing-library/react";
import NetworkWaveAccess from "@/components/waves/create-wave/groups/NetworkWaveAccess";
import type { CreateWaveConfig } from "@/types/waves.types";

function notice(
  canView: string | null,
  canChat: string | null,
  subwave = false
) {
  const config = {
    groups: { canView, canChat },
    chat: { enabled: true },
  } as CreateWaveConfig;
  return (
    <NetworkWaveAccess config={config} subwave={subwave} selecting={false} />
  );
}

it("keeps read restrictions, chat restrictions and parent access distinct", () => {
  const { rerender } = render(notice(null, "club"));
  expect(screen.getByRole("status")).toHaveTextContent(
    "Anyone can read this wave. Only members of the chat group can start a post."
  );
  rerender(notice("club", "club"));
  expect(screen.getByRole("status")).toHaveTextContent(
    "Only members of the access group"
  );
  expect(screen.getByText(/Keep confidential information out/)).toBeVisible();
  expect(screen.getByRole("status")).not.toHaveTextContent(
    "Keep confidential information out"
  );
  rerender(notice(null, "writers", true));
  expect(screen.queryByText(/Anyone can read/)).toBeNull();
  expect(screen.getByText(/access to the parent/)).toBeVisible();
  expect(screen.queryByRole("status")).toBeNull();
  rerender(notice(null, null));
  expect(screen.queryByRole("status")).toBeNull();
});
