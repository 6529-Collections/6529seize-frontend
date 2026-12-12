//! SLH-DSA-SHAKE-128s (FIPS 205) signatures for 6529 encrypted chat device
//! approval, compiled to WebAssembly for the web app.
//!
//! The SLH-DSA code is the RustCrypto `slh-dsa` crate, version 0.2.0;
//! keccak256 and SHAKE256 come from `sha3`. This crate fixes the parameter
//! set, the seed layout and the input checks:
//!
//! - A seed is 48 bytes, `SK.seed || SK.prf || PK.seed` (16 bytes each), the
//!   three inputs of FIPS 205 `slh_keygen_internal` (Algorithm 18).
//! - A public key is 32 bytes, `PK.seed || PK.root`.
//! - [`sign`] is pure SLH-DSA.Sign (FIPS 205 Algorithm 22) with a context of
//!   0 to 255 bytes. A 16-byte `addrnd` selects the hedged variant
//!   (`opt_rand = addrnd`); an empty one selects the deterministic variant
//!   (`opt_rand = PK.seed`). A signature is 7856 bytes.
//! - [`verify`] is pure SLH-DSA.Verify (Algorithm 24). It returns `false` for
//!   inputs of the wrong length and never fails otherwise.
//!
//! `tests/acvp.rs` checks keygen, signing and verification against NIST ACVP
//! vectors for SLH-DSA-SHAKE-128s.

#![forbid(unsafe_code)]

mod wasm;

use core::fmt;

use sha3::digest::{ExtendableOutput, Update, XofReader};
use sha3::{Digest, Keccak256, Shake256};
use slh_dsa::{Shake128s, Signature, SigningKey, VerifyingKey};
use zeroize::Zeroizing;

/// Length of a seed: `SK.seed || SK.prf || PK.seed`.
pub const SEED_LEN: usize = 48;
/// Length of a public key: `PK.seed || PK.root`.
pub const PUBLIC_KEY_LEN: usize = 32;
/// Length of an SLH-DSA-SHAKE-128s signature.
pub const SIGNATURE_LEN: usize = 7856;
/// Length of the hedged signing randomness (`opt_rand`).
pub const ADDRND_LEN: usize = 16;
/// Length of a recovery secret.
pub const RECOVERY_SECRET_LEN: usize = 32;
/// Longest context string FIPS 205 accepts.
pub const MAX_CONTEXT_LEN: usize = 255;
/// Domain prefix of [`root_seed_from_recovery_secret`].
pub const ROOT_SEED_DOMAIN: &[u8] = b"6529 pq root v1";

/// N, the security parameter of SLH-DSA-SHAKE-128s, in bytes.
const N: usize = 16;

const MODULE_INFO: &str = r#"{"algorithm":"SLH-DSA-SHAKE-128s","crate":"slh-dsa 0.2.0"}"#;

/// Input rejected by [`root_seed_from_recovery_secret`], [`public_key_from_seed`]
/// or [`sign`]. Messages name lengths only, never input bytes.
#[derive(Clone, Copy, Debug, PartialEq, Eq)]
pub enum PqError {
    /// The recovery secret is not [`RECOVERY_SECRET_LEN`] bytes.
    RecoverySecretLength,
    /// The seed is not [`SEED_LEN`] bytes.
    SeedLength,
    /// The context is longer than [`MAX_CONTEXT_LEN`] bytes.
    ContextLength,
    /// `addrnd` is neither empty nor [`ADDRND_LEN`] bytes.
    AddrndLength,
}

impl fmt::Display for PqError {
    fn fmt(&self, f: &mut fmt::Formatter<'_>) -> fmt::Result {
        f.write_str(match self {
            Self::RecoverySecretLength => "recovery secret must be 32 bytes",
            Self::SeedLength => "seed must be 48 bytes",
            Self::ContextLength => "context must be at most 255 bytes",
            Self::AddrndLength => "addrnd must be 16 bytes or empty",
        })
    }
}

impl std::error::Error for PqError {}

/// keccak256 of `data`.
pub fn keccak256(data: &[u8]) -> [u8; 32] {
    Keccak256::digest(data).into()
}

/// The first 48 bytes of `SHAKE256("6529 pq root v1" || secret)`, a seed for
/// [`public_key_from_seed`] and [`sign`]. The secret must be 32 bytes.
pub fn root_seed_from_recovery_secret(secret: &[u8]) -> Result<Zeroizing<[u8; SEED_LEN]>, PqError> {
    if secret.len() != RECOVERY_SECRET_LEN {
        return Err(PqError::RecoverySecretLength);
    }
    let mut xof = Shake256::default();
    xof.update(ROOT_SEED_DOMAIN);
    xof.update(secret);
    let mut seed = Zeroizing::new([0u8; SEED_LEN]);
    xof.finalize_xof().read(seed.as_mut_slice());
    Ok(seed)
}

/// FIPS 205 `slh_keygen_internal(SK.seed, SK.prf, PK.seed)` from a 48-byte
/// seed. The returned key wipes SK.seed and SK.prf when it drops.
fn signing_key(seed: &[u8]) -> Result<SigningKey<Shake128s>, PqError> {
    if seed.len() != SEED_LEN {
        return Err(PqError::SeedLength);
    }
    Ok(SigningKey::slh_keygen_internal(
        &seed[..N],
        &seed[N..2 * N],
        &seed[2 * N..],
    ))
}

/// The public key `PK.seed || PK.root` of a 48-byte seed.
pub fn public_key_from_seed(seed: &[u8]) -> Result<[u8; PUBLIC_KEY_LEN], PqError> {
    let key = signing_key(seed)?;
    let verifying_key: &VerifyingKey<Shake128s> = key.as_ref();
    Ok(verifying_key.to_bytes().into())
}

/// Pure SLH-DSA.Sign of `message` under `context` with the key of a 48-byte
/// seed. A 16-byte `addrnd` gives a hedged signature, an empty one a
/// deterministic signature. Returns [`SIGNATURE_LEN`] bytes.
pub fn sign(
    seed: &[u8],
    message: &[u8],
    context: &[u8],
    addrnd: &[u8],
) -> Result<Vec<u8>, PqError> {
    if seed.len() != SEED_LEN {
        return Err(PqError::SeedLength);
    }
    if context.len() > MAX_CONTEXT_LEN {
        return Err(PqError::ContextLength);
    }
    let opt_rand = match addrnd.len() {
        0 => None,
        ADDRND_LEN => Some(addrnd),
        _ => return Err(PqError::AddrndLength),
    };
    let key = signing_key(seed)?;
    let signature = key
        .try_sign_with_context(message, context, opt_rand)
        .map_err(|_| PqError::ContextLength)?;
    Ok(signature.to_vec())
}

/// Pure SLH-DSA.Verify of `signature` on `message` under `context` and a
/// 32-byte public key. Inputs of the wrong length give `false`.
pub fn verify(public_key: &[u8], message: &[u8], context: &[u8], signature: &[u8]) -> bool {
    if context.len() > MAX_CONTEXT_LEN {
        return false;
    }
    let Ok(verifying_key) = VerifyingKey::<Shake128s>::try_from(public_key) else {
        return false;
    };
    let Ok(signature) = Signature::<Shake128s>::try_from(signature) else {
        return false;
    };
    verifying_key
        .try_verify_with_context(message, context, &signature)
        .is_ok()
}

/// Module facts as JSON: the algorithm and the crate that implements it.
pub fn module_info() -> String {
    MODULE_INFO.to_owned()
}
