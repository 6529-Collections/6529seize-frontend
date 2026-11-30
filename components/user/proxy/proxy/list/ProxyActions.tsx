import type { ApiIdentity } from "@/generated/models/ApiIdentity";
import type { ApiProfileProxy } from "@/generated/models/ApiProfileProxy";
import type { ApiProfileProxyAction } from "@/generated/models/ApiProfileProxyAction";
import ProxyActionRow from "./ProxyActionRow";

function getActionDisplayOrder(action: ApiProfileProxyAction): number {
  if (Boolean(action.revoked_at) || Boolean(action.rejected_at)) return 2;
  const isAccepted = Boolean(action.accepted_at);
  return isAccepted ? 1 : 0;
}

export default function ProxyActions({
  profileProxy,
  profile,
  isSelf,
}: {
  readonly profileProxy: ApiProfileProxy;
  readonly profile: ApiIdentity;
  readonly isSelf: boolean;
}) {
  const orderedActions = profileProxy.actions.toSorted(
    (a, b) => getActionDisplayOrder(a) - getActionDisplayOrder(b)
  );
  return (
    <div className="tw-flex tw-flex-col tw-gap-2">
      {orderedActions.map((action) => (
        <ProxyActionRow
          key={action.id}
          action={action}
          profileProxy={profileProxy}
          profile={profile}
          isSelf={isSelf}
        />
      ))}
    </div>
  );
}
