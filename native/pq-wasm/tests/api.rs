//! Round trips, input checks, context separation and the root-seed
//! regression vector.

use pq_wasm::{
    keccak256, module_info, public_key_from_seed, root_seed_from_recovery_secret, sign, verify,
    PqError, ADDRND_LEN, MAX_CONTEXT_LEN, PUBLIC_KEY_LEN, SEED_LEN, SIGNATURE_LEN,
};

/// `SHAKE256("6529 pq root v1" || 0x01 * 32)`, first 48 bytes. Python's
/// `hashlib.shake_256` gives the same value.
const ROOT_SEED_0X01: &str = "59a6791cfc298841e619eecd70389a7db358455dcf36fb28b54384b9bdb3f2c79228c809ea372b09dccca8557ad068c0";

/// Public key of [`ROOT_SEED_0X01`], recorded from this crate.
const PUBLIC_KEY_0X01: &str = "9228c809ea372b09dccca8557ad068c001d360b398f565c36507b0276f5e6c5f";

fn seed_0x01() -> [u8; SEED_LEN] {
    *root_seed_from_recovery_secret(&[0x01; 32]).expect("32-byte secret")
}

fn seed_0x02() -> [u8; SEED_LEN] {
    *root_seed_from_recovery_secret(&[0x02; 32]).expect("32-byte secret")
}

#[test]
fn root_seed_regression_vector() {
    assert_eq!(hex::encode(seed_0x01()), ROOT_SEED_0X01);
    let pk = public_key_from_seed(&seed_0x01()).expect("seed");
    assert_eq!(hex::encode(pk), PUBLIC_KEY_0X01);
    // PK.seed is the last third of the seed.
    assert_eq!(pk[..16], seed_0x01()[32..]);
}

#[test]
fn root_seed_rejects_other_lengths() {
    for len in [0, 31, 33, 48, 64] {
        assert_eq!(
            root_seed_from_recovery_secret(&vec![0x01; len]).map(|_| ()),
            Err(PqError::RecoverySecretLength),
            "length {len}"
        );
    }
    assert_ne!(seed_0x01(), seed_0x02());
}

#[test]
fn keccak256_known_answers() {
    assert_eq!(
        hex::encode(keccak256(b"")),
        "c5d2460186f7233c927e7db2dcc703c0e500b653ca82273b7bfad8045d85a470"
    );
    assert_eq!(
        hex::encode(keccak256(b"abc")),
        "4e03657aea45a94fc7d47ba826c8d667c0d1e6e33a64a036ec44f58fa12d6c45"
    );
}

#[test]
fn module_info_names_the_algorithm() {
    assert_eq!(
        module_info(),
        r#"{"algorithm":"SLH-DSA-SHAKE-128s","crate":"slh-dsa 0.2.0"}"#
    );
}

#[test]
fn deterministic_round_trip() {
    let seed = seed_0x01();
    let pk = public_key_from_seed(&seed).expect("seed");
    assert_eq!(pk.len(), PUBLIC_KEY_LEN);
    let message = b"approve device";
    let context = b"6529 device approval";
    let first = sign(&seed, message, context, &[]).expect("sign");
    let second = sign(&seed, message, context, &[]).expect("sign");
    assert_eq!(first.len(), SIGNATURE_LEN);
    assert_eq!(first, second);
    assert!(verify(&pk, message, context, &first));
}

#[test]
fn hedged_round_trip() {
    let seed = seed_0x01();
    let pk = public_key_from_seed(&seed).expect("seed");
    let message = b"approve device";
    let a = sign(&seed, message, b"", &[0xA5; ADDRND_LEN]).expect("sign");
    let b = sign(&seed, message, b"", &[0x5A; ADDRND_LEN]).expect("sign");
    let deterministic = sign(&seed, message, b"", &[]).expect("sign");
    assert_ne!(a, b);
    assert_ne!(a, deterministic);
    // The deterministic variant is the hedged one with opt_rand = PK.seed.
    assert_eq!(
        sign(&seed, message, b"", &pk[..16]).expect("sign"),
        deterministic
    );
    for signature in [&a, &b, &deterministic] {
        assert!(verify(&pk, message, b"", signature));
    }
}

#[test]
fn context_and_message_separation() {
    let seed = seed_0x01();
    let pk = public_key_from_seed(&seed).expect("seed");
    let other_pk = public_key_from_seed(&seed_0x02()).expect("seed");
    let message = b"approve device";
    let signature = sign(&seed, message, b"a", &[]).expect("sign");
    assert!(verify(&pk, message, b"a", &signature));
    assert!(!verify(&pk, message, b"b", &signature));
    assert!(!verify(&pk, message, b"", &signature));
    assert!(!verify(&pk, message, b"a\0", &signature));
    assert!(!verify(&pk, b"approve devicE", b"a", &signature));
    assert!(!verify(&other_pk, message, b"a", &signature));

    let empty = sign(&seed, message, b"", &[]).expect("sign");
    assert!(verify(&pk, message, b"", &empty));
    assert!(!verify(&pk, message, b"a", &empty));

    let mut tampered = signature.clone();
    tampered[SIGNATURE_LEN - 1] ^= 1;
    assert!(!verify(&pk, message, b"a", &tampered));
}

#[test]
fn longest_context_is_accepted() {
    let seed = seed_0x01();
    let pk = public_key_from_seed(&seed).expect("seed");
    let context = [0x7F; MAX_CONTEXT_LEN];
    let signature = sign(&seed, b"m", &context, &[]).expect("255-byte context");
    assert!(verify(&pk, b"m", &context, &signature));
}

#[test]
fn wrong_lengths_are_rejected() {
    let seed = seed_0x01();
    let pk = public_key_from_seed(&seed).expect("seed");
    for len in [0, 16, 32, 47, 49, 64] {
        let bad_seed = vec![0x01; len];
        assert_eq!(public_key_from_seed(&bad_seed), Err(PqError::SeedLength));
        assert_eq!(sign(&bad_seed, b"m", b"", &[]), Err(PqError::SeedLength));
    }
    let long_context = [0u8; MAX_CONTEXT_LEN + 1];
    assert_eq!(
        sign(&seed, b"m", &long_context, &[]),
        Err(PqError::ContextLength)
    );
    for len in [1, 15, 17, 32] {
        assert_eq!(
            sign(&seed, b"m", b"", &vec![0; len]),
            Err(PqError::AddrndLength),
            "addrnd length {len}"
        );
    }

    let signature = sign(&seed, b"m", b"", &[]).expect("sign");
    assert!(verify(&pk, b"m", b"", &signature));
    assert!(!verify(&pk, b"m", &long_context, &signature));
    for len in [0, 31, 33, 64] {
        assert!(
            !verify(&vec![0; len], b"m", b"", &signature),
            "pk length {len}"
        );
    }
    let mut long = signature.clone();
    long.push(0);
    for bad in [&signature[..0], &signature[..SIGNATURE_LEN - 1], &long[..]] {
        assert!(
            !verify(&pk, b"m", b"", bad),
            "signature length {}",
            bad.len()
        );
    }
}

#[test]
fn errors_name_lengths_only() {
    let messages = [
        PqError::RecoverySecretLength,
        PqError::SeedLength,
        PqError::ContextLength,
        PqError::AddrndLength,
    ]
    .map(|e| e.to_string());
    assert_eq!(
        messages,
        [
            "recovery secret must be 32 bytes",
            "seed must be 48 bytes",
            "context must be at most 255 bytes",
            "addrnd must be 16 bytes or empty",
        ]
    );
}
