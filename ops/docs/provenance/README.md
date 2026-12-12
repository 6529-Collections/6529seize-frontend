# 6529 Provenance

## Overview

6529 Provenance keeps the record of a work of art on chain, beside the art. A museum, a
collection, an artist catalogue or an archive deploys a registry of its own, a `ProvenanceRegistry`
contract, and publishes records to it. Anyone can read a registry from the chain and check each
record's file against the hash it holds. The section under `/provenance` explains the protocol,
reads any registry, and deploys a new one from the visitor's wallet.

| Page | Address |
| --- | --- |
| Overview | `/provenance` |
| Registry explorer | `/provenance/explore` |
| Deploy guide | `/provenance/deploy` |
| Deploy wizard | `/provenance/deploy/wizard` |
| Owner Safe governance (noindex) | `/provenance/governance` |
| Profile terms | `/provenance/terms` |

The About menu lists the section under Data & Developer Tools, `/about/6529-apps` has a card for
it, and the Network Museum's About page and footer link to it.

The contract is release `v1.0.0`, the copied toolkit's pin. It has not been audited, and no audit
is planned. The Museum's registry runs on Ethereum mainnet,
`0x03412407fB9B9c38fFBA1046712a6d8cd9D52707`. 6529's test registries run on the Sepolia test
network. The newest of them, deployed from release `v1.0.0-beta.3`, runs the same code as
`v1.0.0`.

## Overview page

`/provenance` says who the protocol is for and how a record works: hashes on chain, files on IPFS,
versions, releases and museum standards. It names the two parts, the contract and the
`@6529-collections/provenance-core` toolkit, and the 6529 Network Museum as the first user, and
gives the status. It links to the contract repository, its specification, the toolkit repository
and the profile terms. Its "Read the Museum's registry" links open the explorer on the Museum's
mainnet registry.

## Registry explorer

`/provenance/explore` reads a registry in the browser, through the visitor's own requests to an RPC
endpoint. It takes a network and a registry address; the query string `?chain=&registry=&rpc=`
fills them in, and the deploy wizard links here that way. Without a query string it reads the
Museum's registry on Ethereum mainnet, `0x03412407fB9B9c38fFBA1046712a6d8cd9D52707`, the toolkit's
first pin. Its list of known registries starts with the same registry.

- Every read uses one block: the finalized block, or the latest one when the endpoint has no
  finalized tag, and the page says which.
- It shows the build (by runtime code hash), the owner and whether it answers as a Safe, freeze
  state and successor, releases, registrations, and records 25 at a time. Opening a record loads its
  whole version history.
- **Check** fetches a version's file from the copied toolkit's fixed IPFS gateways, at most 4 MiB,
  and checks it against the version's digest, canonical form and CID. A match shows that the bytes
  are the ones the registry's digest names, read through the endpoint shown.
- Known registries come from the copied toolkit's `registryPins` and `legacyRegistries`. The
  Museum's beta.1 registry is frozen and names the beta.3 registry as its successor.
- Errors name what failed. A wrong chain from the endpoint stops the read.

## Deploy guide

`/provenance/deploy` lists what a deployer needs: an owner, normally a Safe, a network, a wallet for
the fee, a publisher key if wanted, and IPFS pinning. The steps follow: deploy, register the
profile from the owner Safe, publish a first release with the toolkit, check it, and build a site
that reads the registry. The page gives the measured gas from the contract repository's `docs/gas.md` and the
second person's recompute commands from its `docs/deploying.md`.

## Deploy wizard

`/provenance/deploy/wizard` deploys release `v1.0.0` through the CREATE2 deployer at
`0x4e59b44847b379578588920cA78FbF26c0B4956C`. Each step opens when the one before it passes.

1. **Network.** A test network (Sepolia, Hoodi), a named network with real money (Arbitrum One,
   Base, Ethereum, OP Mainnet, Polygon, in alphabetical order), or any other chain by chain ID and
   https endpoint. The page checks the endpoint's chain ID and the deployer's code hash. On a
   network with real money the visitor confirms a practice run on a test network first.
2. **Wallet.** The connected wallet pays the fee and gets no power over the registry. The page asks
   the wallet to switch chains, and to add a named network it does not know.
3. **Owner.** The page reads the address on the chosen chain: a Safe (signers and threshold), a
   plain wallet, or another contract. A plain wallet is accepted only on a test network, as the
   contract's `script/Deploy.s.sol` accepts one only with `PROVENANCE_TEST_NETWORK`. Another
   contract needs the visitor's confirmation. A Safe with a threshold of 1 gets a caution.
4. **Name.** The salt is `keccak256` of `<name>.<network>.<tag>`, the form of the salt of the
   Museum's Sepolia test registry, `6529networkmuseum.sepolia.v1.0.0-beta.3`; an own 32-byte salt
   is allowed. The page shows the
   address and stops if a contract other than this release with this owner is there. If this
   release with this owner is there, nothing is sent and the last step checks it.
5. **Contract code.** The page carries the tag's creation code,
   `lib/provenance-deploy/ProvenanceRegistry.creation.json`, built with Foundry 1.7.1 from a clean
   clone of the tag. Tags `v1.0.0` and `v1.0.0-beta.3` give the same bytes. They deployed the
   Museum's registry on Ethereum mainnet: its record in the contract repository,
   `deployments/mainnet-v1.0.0.json`, gives the same creation code hash, and CREATE2 with its Safe
   and salt gives `0x03412407fB9B9c38fFBA1046712a6d8cd9D52707`. They also deployed the Museum's
   Sepolia test registry. The page hashes the code in the browser and compares the result with the
   copied toolkit's snapshot of the tag. On a network with real money the visitor confirms that a
   second person recomputed the init code hash and address with the commands shown.
6. **Deploy.** The page estimates gas, adds 10%, and checks the wallet's balance against the limit
   at the maximum fee. Before the wallet is asked, every check runs again on the newest block and
   the transaction data is rebuilt. The wallet signs; the page holds no key.
7. **Check.** At the block that included the transaction, the page reads the code hash, `owner()`,
   `pendingOwner()` and the ERC-165 answers, through the endpoint and again through the wallet. It
   then offers the release record as a JSON file in the format of the contract repository's
   `deployments/` records.

The next steps link to the explorer and to `/provenance/governance` for the new registry.

## Governance

`/provenance/governance` builds, checks, signs and proposes the owner Safe's governance
transactions. It lists the toolkit's pins: the Museum's registry on Ethereum mainnet, selected
when a link names none, and its two Sepolia test registries, each marked as a test registry. It
takes another registry from `?chain=&registry=&rpc=`. A pinned registry is read through the
toolkit's endpoint for its chain. For a linked registry it reads `owner()` and uses it as the Safe.
On a named network it reads through the page's own endpoint, whatever the link says. The checks
before signing still require a known build, the Safe as owner and the signer as one of the Safe's
owners. **Add the profile registrations** reads the canonicalizations, record types and schemas
the Museum's mainnet registry holds, through the toolkit's mainnet endpoint, and adds a call for
each one the registry lacks. A registration held with other values is left out and named.

## Limits

- Reads trust the RPC endpoint that answers them. The wizard reads through the endpoint and the
  wallet and shows both; the explorer names its endpoint.
- The wizard checks the contract code against the release pinned in this repository; a second
  person's recompute on another machine is the check against this repository itself.
- Publishing a release is not in the browser: the toolkit builds and sends it.
