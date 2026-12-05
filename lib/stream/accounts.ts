import type { Address, Hex } from "viem";

import { accountsAbi } from "./abis";
import { getStreamClient } from "./client";
import { profileDocHashOf, profileIdOf } from "./independent";
import { getStreamInstance } from "./instances";

/**
 * An account's artist ID in Accounts. A new account gets its address as a
 * number, but an account whose root was replaced keeps its old ID, so the ID
 * is read, never assumed.
 */
export async function artistIdFor(account: Address): Promise<bigint> {
  const stored = await getStreamClient().readContract({
    address: getStreamInstance().addresses.accounts,
    abi: accountsAbi,
    functionName: "artistIdOf",
    args: [account],
  });
  return stored === 0n ? BigInt(account) : stored;
}

/**
 * The profile fields an account repeats on every acceptance and listing: the
 * stored ones if it has an account, else the ones a new account registers
 * with. The contracts use them only to create a new account.
 */
export async function profileFieldsOf(account: Address): Promise<{ profileId: Hex; profileDocHash: Hex }> {
  const client = getStreamClient();
  const accounts = getStreamInstance().addresses.accounts;
  const artistId = await client.readContract({ address: accounts, abi: accountsAbi, functionName: "artistIdOf", args: [account] });
  if (artistId === 0n) return { profileId: profileIdOf(account), profileDocHash: profileDocHashOf(account) };
  const [identity] = await client.readContract({ address: accounts, abi: accountsAbi, functionName: "artist", args: [artistId] });
  return { profileId: identity.profileId, profileDocHash: identity.profileDocHash };
}
