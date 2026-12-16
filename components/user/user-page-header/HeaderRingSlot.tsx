import type { ApiIdentity } from "@/generated/models/ApiIdentity";
import { IdentityHeaderRing } from "../identity-page/IdentityHeaderChain";

/**
 * The identity ring's place in the header: the right column, under the
 * actions, on wide screens; under the name on phones.
 */
export default function HeaderRingSlot({
  profile,
  name,
}: {
  readonly profile: ApiIdentity;
  readonly name: string;
}) {
  return (
    <div
      className="tw-mb-4 tw-min-w-0 lg:tw-col-start-2 lg:tw-row-span-3 lg:tw-row-start-2 lg:tw-mb-0 lg:tw-self-start lg:tw-justify-self-end lg:tw-pt-2"
      data-identity-header-ring=""
    >
      <IdentityHeaderRing profile={profile} name={name} />
    </div>
  );
}
