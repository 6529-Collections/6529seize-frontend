//! wasm-bindgen surface used by `lib/e2ee/pq/wasm`. Each export forwards to
//! the crate root. Errors are `Error("E2EE_PQ:BAD_INPUT: <message>")`.
//!
//! wasm-bindgen copies every byte argument into wasm memory and frees the copy
//! after the call without clearing it. Seeds and recovery secrets therefore
//! arrive as owned `Vec<u8>` values that are wiped before they drop. The root
//! seed leaves as a `Uint8Array` the JavaScript side owns, so the wasm copy is
//! wiped too. Stack and heap left behind inside `slh-dsa` and `sha3` are not
//! cleared, apart from the key and hash states those crates wipe on drop.

use wasm_bindgen::prelude::*;
use zeroize::Zeroizing;

use crate::PqError;

#[wasm_bindgen]
extern "C" {
    /// The global `Uint8Array` class.
    #[wasm_bindgen(typescript_type = "Uint8Array")]
    pub type Uint8Array;

    /// `new Uint8Array(view)`: copies the bytes out of wasm memory.
    #[wasm_bindgen(constructor)]
    fn new(bytes: &[u8]) -> Uint8Array;
}

fn bad_input(error: PqError) -> JsError {
    JsError::new(&format!("E2EE_PQ:BAD_INPUT: {error}"))
}

/// keccak256 of `data` (32 bytes).
#[wasm_bindgen]
pub fn keccak256(data: &[u8]) -> Vec<u8> {
    crate::keccak256(data).to_vec()
}

/// The first 48 bytes of SHAKE256("6529 pq root v1" || secret) for a 32-byte
/// secret.
#[wasm_bindgen(js_name = rootSeedFromRecoverySecret)]
pub fn root_seed_from_recovery_secret(secret: Vec<u8>) -> Result<Uint8Array, JsError> {
    let secret = Zeroizing::new(secret);
    let seed = crate::root_seed_from_recovery_secret(&secret).map_err(bad_input)?;
    Ok(Uint8Array::new(seed.as_slice()))
}

/// The 32-byte public key `PK.seed || PK.root` of a 48-byte seed.
#[wasm_bindgen(js_name = publicKeyFromSeed)]
pub fn public_key_from_seed(seed: Vec<u8>) -> Result<Vec<u8>, JsError> {
    let seed = Zeroizing::new(seed);
    crate::public_key_from_seed(&seed)
        .map(|key| key.to_vec())
        .map_err(bad_input)
}

/// Pure SLH-DSA-SHAKE-128s signature (7856 bytes). `addrnd` is 16 bytes
/// (hedged) or empty (deterministic); `context` is at most 255 bytes.
#[wasm_bindgen]
pub fn sign(
    seed: Vec<u8>,
    message: &[u8],
    context: &[u8],
    addrnd: &[u8],
) -> Result<Vec<u8>, JsError> {
    let seed = Zeroizing::new(seed);
    crate::sign(&seed, message, context, addrnd).map_err(bad_input)
}

/// Whether `signature` is a valid pure SLH-DSA-SHAKE-128s signature. Inputs
/// of the wrong length give `false`.
#[wasm_bindgen]
pub fn verify(public_key: &[u8], message: &[u8], context: &[u8], signature: &[u8]) -> bool {
    crate::verify(public_key, message, context, signature)
}

/// `{"algorithm":"SLH-DSA-SHAKE-128s","crate":"slh-dsa 0.2.0"}`
#[wasm_bindgen(js_name = moduleInfo)]
pub fn module_info() -> String {
    crate::module_info()
}
