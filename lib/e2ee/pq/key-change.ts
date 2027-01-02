/**
 * A change of a person's post-quantum security key (D258(b), contract v1.1
 * section 9). The PQ engine module detects it per person and hands it to the
 * notices module, which writes one line into each active chat that has the
 * person as a member. Post-quantum keys live in the server's enrolment and
 * grant records, not in the MLS leaf, so each device writes the line when it
 * learns of the change.
 */
export interface PqKeyChange {
  /** The person whose key changed. */
  profileId: string;
  /**
   * `enrolled`: an enrolment first seen for a person this device already
   * chats with (or for the user's own profile, on a sibling device).
   * `replaced`: the server's enrolment differs from the pinned one.
   */
  kind: "enrolled" | "replaced";
  enrolmentId: string;
  rootKeyHash: string;
  /** The enrolment's `created_at` (ms). */
  at: number;
}
