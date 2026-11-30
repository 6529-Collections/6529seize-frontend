import { recoverMessageAddress } from "viem";

/**
 * The browser's check of a signed statement: recover the address that made
 * the signature over the exact text (EIP-191 personal_sign) and compare it
 * with the signer the record names. Pure computation; no network request.
 */

export type SignatureCheck =
  | { readonly kind: "match"; readonly recovered: `0x${string}` }
  | { readonly kind: "mismatch"; readonly recovered: `0x${string}` }
  | { readonly kind: "error" };

export interface SignedText {
  readonly message: string;
  readonly signature: `0x${string}`;
  readonly signer: `0x${string}`;
}

export async function checkSignedStatement({
  message,
  signature,
  signer,
}: SignedText): Promise<SignatureCheck> {
  try {
    const recovered = await recoverMessageAddress({ message, signature });
    return recovered.toLowerCase() === signer.toLowerCase()
      ? { kind: "match", recovered }
      : { kind: "mismatch", recovered };
  } catch {
    return { kind: "error" };
  }
}
