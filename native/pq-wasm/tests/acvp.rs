//! NIST ACVP vectors for SLH-DSA-SHAKE-128s (keyGen, pure external sigGen in
//! both variants, pure external sigVer). `tests/vectors/README.md` names the
//! source commit and the cases kept.

use pq_wasm::{public_key_from_seed, sign, verify, PUBLIC_KEY_LEN, SEED_LEN};
use serde_json::Value;

const KEYGEN: &str = include_str!("vectors/keygen.json");
const SIGGEN: &str = include_str!("vectors/siggen.json");
const SIGVER: &str = include_str!("vectors/sigver.json");

fn groups(json: &str) -> Vec<Value> {
    let root: Value = serde_json::from_str(json).expect("fixture is JSON");
    assert_eq!(root["parameterSet"], "SLH-DSA-SHAKE-128s");
    root["testGroups"]
        .as_array()
        .expect("testGroups is an array")
        .clone()
}

fn tests(group: &Value) -> &Vec<Value> {
    group["tests"].as_array().expect("tests is an array")
}

fn bytes(case: &Value, field: &str) -> Vec<u8> {
    let text = case[field]
        .as_str()
        .unwrap_or_else(|| panic!("tcId {} has no {field}", case["tcId"]));
    hex::decode(text).expect("hex field")
}

#[test]
fn keygen_vectors() {
    let mut checked = 0;
    for group in groups(KEYGEN) {
        for case in tests(&group) {
            let mut seed = bytes(case, "skSeed");
            seed.extend(bytes(case, "skPrf"));
            seed.extend(bytes(case, "pkSeed"));
            assert_eq!(seed.len(), SEED_LEN);
            let pk = public_key_from_seed(&seed).expect("48-byte seed");
            assert_eq!(pk.to_vec(), bytes(case, "pk"), "tcId {}", case["tcId"]);
            // sk = SK.seed || SK.prf || PK.seed || PK.root
            let sk = bytes(case, "sk");
            assert_eq!(sk[..SEED_LEN], seed[..], "tcId {}", case["tcId"]);
            assert_eq!(sk[SEED_LEN - 16..], pk[..], "tcId {}", case["tcId"]);
            checked += 1;
        }
    }
    assert_eq!(checked, 10);
}

#[test]
fn siggen_vectors() {
    let mut deterministic = 0;
    let mut hedged = 0;
    for group in groups(SIGGEN) {
        assert_eq!(group["signatureInterface"], "external");
        assert_eq!(group["preHash"], "pure");
        let is_deterministic = group["deterministic"].as_bool().expect("bool");
        for case in tests(&group) {
            let sk = bytes(case, "sk");
            let seed = &sk[..SEED_LEN];
            let pk = &sk[SEED_LEN - 16..];
            assert_eq!(pk.len(), PUBLIC_KEY_LEN);
            assert_eq!(public_key_from_seed(seed).expect("seed")[..], pk[..]);
            let message = bytes(case, "message");
            let context = bytes(case, "context");
            let addrnd = if is_deterministic {
                assert!(case.get("additionalRandomness").is_none());
                Vec::new()
            } else {
                bytes(case, "additionalRandomness")
            };
            let expected = bytes(case, "signature");
            let signature = sign(seed, &message, &context, &addrnd).expect("valid inputs");
            assert_eq!(signature, expected, "tcId {}", case["tcId"]);
            assert!(
                verify(pk, &message, &context, &signature),
                "tcId {}",
                case["tcId"]
            );
            if is_deterministic {
                deterministic += 1;
            } else {
                hedged += 1;
            }
        }
    }
    assert_eq!((deterministic, hedged), (4, 4));
}

#[test]
fn sigver_vectors() {
    let mut passed = 0;
    let mut failed = 0;
    for group in groups(SIGVER) {
        assert_eq!(group["signatureInterface"], "external");
        assert_eq!(group["preHash"], "pure");
        for case in tests(&group) {
            let expected = case["testPassed"].as_bool().expect("bool");
            let result = verify(
                &bytes(case, "pk"),
                &bytes(case, "message"),
                &bytes(case, "context"),
                &bytes(case, "signature"),
            );
            assert_eq!(
                result, expected,
                "tcId {} ({})",
                case["tcId"], case["reason"]
            );
            if expected {
                passed += 1;
            } else {
                failed += 1;
            }
        }
    }
    assert_eq!((passed, failed), (1, 7));
}
