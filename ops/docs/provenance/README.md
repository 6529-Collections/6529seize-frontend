# 6529 Provenance

6529 Provenance keeps the record of a work of art: a registry contract on chain stores its hashes, and its files live on IPFS while someone keeps a copy. A museum, a collection, an artist catalog or an archive deploys a registry of its own, a `ProvenanceRegistry` contract, and publishes records to it. Anyone can read a registry from the chain and check each record's file against the hash it holds. The section under `/provenance` explains the protocol, reads a registry given its network and address, deploys a new registry from the visitor's wallet, builds the owner Safe's governance transactions, and holds the profile terms.

| Page | Path |
| --- | --- |
| Overview | `/provenance` |
| Registry explorer | `/provenance/explore` |
| Registry directory (JSON) | `/provenance/registries.v1.json` |
| Deploy guide | `/provenance/deploy` |
| Deploy wizard | `/provenance/deploy/wizard` |
| Registry governance (noindex) | `/provenance/governance` |
| Profile terms | `/provenance/terms` |

The About menu lists the section under Data & Developer Tools, and `/about/6529-apps` has a card for it. The 6529 Network Museum's footer, which every Museum page shows, links to it once the Museum's catalog source has loaded.

The section uses release `v1.0.0` of the contract repository, `6529-Collections/6529-provenance`. `lib/provenance-core`, this repository's copy of the toolkit, pins that release. The contract has not been audited, and no audit is planned. The Museum's registry runs on Ethereum mainnet, `0x03412407fB9B9c38fFBA1046712a6d8cd9D52707`. 6529's test registries run on the Sepolia test network. The newest of them, the Museum's test registry deployed from release `v1.0.0-beta.3`, runs the same code as `v1.0.0`.

## Overview page

`/provenance` says that the protocol is for museums, collections, artist catalogs and archives. It explains how a record works: hashes on chain and files on IPFS, versions, releases, museum standards and how a reader checks each record. It names the protocol's two parts, the contract and the `@6529-collections/provenance-core` toolkit. A section on the 6529 Network Museum says that the Museum keeps its catalog in a registry on Ethereum mainnet. The status section says where the Museum's registry and 6529's test registries run, and that the contract has not been audited and no audit is planned. The page links to the contract repository, its specification, the toolkit repository and the profile terms. Its two "Read the Museum's registry" links open the explorer on the Museum's mainnet registry.

## Registry explorer

`/provenance/explore` reads a registry in the browser, through the visitor's own requests to an RPC endpoint. It takes a network and a registry address, and a link can fill them in with `?chain=&registry=`, as the deploy wizard's link does. The page reads through an `rpc` in the link only after the visitor presses a button. When the page has its own endpoint for the link's network, it reads through that endpoint and offers a button to read through the link's endpoint instead. Otherwise it fills in the endpoint field and waits for the visitor to press "Read the registry". When you use a custom endpoint, the summary shows **Custom registry** and the endpoint host. The endpoint supplies every value, including the hashes used for checks. Without a query string it reads the Museum's registry on Ethereum mainnet, `0x03412407fB9B9c38fFBA1046712a6d8cd9D52707`, the first registry the toolkit pins. Choose **Custom registry or RPC endpoint** to enter another address or change the endpoint.

- All reads use the same block: the finalized block or, when reading the finalized block fails, the newest block the endpoint knows. The page shows which one it used. In the second case it says that a reorganization can still change what the page shows.
- The registry name appears above its address, block and counts. **Copy address** copies the full address. **Registry details** shows the endpoint, contract and ownership details. Open **Releases and registrations** for the tables.
- The explorer shows:
  - the build, by its runtime code hash;
  - the owner, and whether the owner answers as a Safe;
  - whether the registry is frozen, and its successor;
  - up to the newest 200 releases, and up to the first 500 registrations of each kind;
  - the records, 25 at a time. Opening a record loads up to its newest 500 versions.
- Enter part of a label or select a record type to filter the current page. **Next page** and **Previous page** look through up to eight pages at a time and stop at the first page with matches. Check the page number and continue for more results. **Clear** removes both filters. Labels come from the latest version on chain. Local IDs inside individual files are outside this search.
- To share a record, enter its subject ID and choose **Find**, or choose **Show the versions** on a record. Copy the address from your browser. The link carries the record ID (`0x` and 64 hexadecimal digits) in the `subject` parameter. It opens the record and its versions in the same registry. **Back to all records** clears the lookup. Switching registries clears the selection.
- The "Check the content" button fetches a version's file, at most 4 MiB, through the gateways fixed in the toolkit copy's `lib/provenance-core/fetchContent.ts`. It tries the IPFS gateways `https://media.6529.io`, `https://ipfs.6529.io`, `https://ipfs.io` and `https://dweb.link` for the version's CID first, then `https://arweave.net` for its Arweave ID. A version with no CID but an Arweave ID comes from Arweave alone. The page checks the bytes against the version's digest and canonical form, and against its CID when it has one. A match shows that the fetched bytes hash to the digest the registry holds for that version, as read through the endpoint the page shows. It does not show that what the record says is true. A second button, "Check every record on this page", checks the newest version of each record listed. It counts the versions that match, the versions that do not match, and those whose fetch failed or that the page cannot check.
- **Sepolia test registries** lists the five earlier deployments. The Museum's Sepolia test registry deployed from `v1.0.0-beta.1` is frozen and names the one deployed from `v1.0.0-beta.3` as its successor.
- Choose **AB5D** for the first 500 Art Blocks projects or **BD5D** for the BrainDrops archive on Ethereum. The link under each archive opens its operator's site. Each operator maintains its own records. A listing does not imply endorsement by the 6529 Network Museum.
- When a read fails, the page says what failed. It names a missing contract, a contract that is not a registry it can read, or a failed read of the registry, its records or a record's versions. When the endpoint serves a chain other than the chosen network, the page stops the read and asks for an endpoint for that network.

## Registry directory for independent explorers

Fetch [the v1 directory](https://6529.io/provenance/registries.v1.json) with a plain GET. A browser can read it across origins without credentials. The explorer also advertises it as an alternate link of type `application/json`. The list can change without a new schema version. Revalidate a cached copy before using it. Explorer links always point to `6529.io`, even when you read the directory from a staging build.

- Check `schemaVersion` before reading the file. Version 1 uses the number `1`. Ignore unfamiliar fields. A breaking change gets a new versioned URL.
- Read `registries` for the 6529 Network Museum, AB5D and BD5D on Ethereum. Keep the historical Sepolia deployments in `testnets` out of production results.
- Identify each contract by the pair `chainId` and `registry`. The first is a decimal number and the second is a checksummed address. The labels `name` and `network` can change. Each entry also includes `testnet`, `explorerUrl` and `blockExplorerUrl`.
- Display `operator.name` with `operator.url` and preserve `operator.kind` (`6529` or `independent`). Each independent operator maintains its own records. A listing does not imply endorsement by the Museum.

Use the directory for discovery. Follow `verification.steps` with an RPC endpoint you trust. Compare the chain ID, registry address, contract code and owner independently. Read the record and its registrations at the same finalized block before checking its file. A match means the file hashes to the digest your endpoint returned for that version. It cannot tell you whether the claims in the file are true. You can read the directory without a wallet or signature.

## Deploy guide

`/provenance/deploy` lists what a deployer needs: an owner, a network, a wallet to pay the fee, a publisher key if they want one, and IPFS pinning. For the owner it says to use a Safe, and that the wizard accepts a plain wallet only on a test network. Its steps, in order, tell the deployer to:

1. deploy the registry;
2. register the profile's canonicalizations, record types and schemas from the owner Safe;
3. publish a first release with the toolkit;
4. check the release;
5. build a site that reads the registry.

The page gives the measured gas from the contract repository's `docs/gas.md`. It also gives the commands from that repository's `docs/deploying.md` that a second person runs to recompute the init code hash and address.

## Deploy wizard

`/provenance/deploy/wizard` deploys contract release `v1.0.0` through the CREATE2 deployer at `0x4e59b44847b379578588920cA78FbF26c0B4956C`. It has seven steps, each under its own heading on the page, and each step opens when the one before it passes.

1. "Choose a network": the visitor picks a test network, Sepolia or Hoodi, or a named network with real money: Arbitrum One, Base, Ethereum, OP Mainnet or Polygon, listed in alphabetical order. The visitor can also give any other chain by its chain ID and an endpoint. The endpoint must be an `https` URL without credentials, or a local node at `http://127.0.0.1` or `http://localhost`. The page checks the endpoint's chain ID, and checks by its code hash that the CREATE2 deployer is in place. The wizard counts Sepolia, Hoodi and a local Anvil node, chain 31337, as test networks. On any other network the visitor first confirms that they ran the wizard on a test network.
2. "Connect the wallet that pays": the connected wallet pays the fee and gets no control over the registry. The page asks the wallet to switch chains, and to add a named network it does not know.
3. "Choose the owner": the page reads whether the owner address on the chosen chain is a Safe (its signers and threshold), a plain wallet, or another contract. A plain wallet is accepted only on a test network, as the contract's `script/Deploy.s.sol` accepts one only with `PROVENANCE_TEST_NETWORK`. Another contract needs the visitor's confirmation. A Safe with a threshold of 1 gets a caution.
4. "Name the registry": the salt is the `keccak256` hash of `<name>.<network>.<tag>`. `<name>` is the registry name in lower case, with accents removed and each run of characters other than `a-z` and `0-9` turned into one hyphen. It is cut to 64 characters, with no hyphen at either end. `<network>` is the network's slug, such as `sepolia`, `arbitrum`, `optimism` or `chain-<id>`, and `<tag>` is the release tag. The Museum's Sepolia test registry deployed from `v1.0.0-beta.3` used this form: `6529networkmuseum.sepolia.v1.0.0-beta.3`. The visitor can give a 32-byte salt of their own instead. The page shows the resulting address. If any other contract is at that address, including a registry of this release with another owner, the page stops. If a registry of this release with this owner is there, the page sends nothing and the last step checks it.
5. "Check the contract code": the page carries the tag's creation code in `lib/provenance-deploy/ProvenanceRegistry.creation.json`, built with Foundry 1.7.1 from a clean clone of the tag. It hashes that code in the browser and compares the hash with the creation code hash that the toolkit copy keeps for the tag, in `lib/provenance-core/abi/ProvenanceRegistry.code.json`. On any network other than a test network, the visitor also confirms that a second person recomputed the init code hash and address with the commands shown.
6. "Deploy": the page estimates gas, adds 10%, and checks that the wallet's balance covers the resulting gas limit at the maximum fee. A gas limit above 60,000,000 stops the step. Before it asks the wallet to sign, the page checks the network, the deployer, the code, the owner, the address, the wallet's account and the visitor's confirmations again on the newest block. It compares the stored gas limit with the 60,000,000 ceiling again, and does not estimate gas or read the balance again. It then rebuilds the transaction data from the checked values. The wallet signs; the page holds no key.
7. "Check the registry": the page reads the code hash, `owner()`, `pendingOwner()` and the ERC-165 answers through the endpoint and again through the wallet, at one block, and both readings must agree. When the page saw the deployment included, that block is the one that created the registry; otherwise it is the newest block. When the wallet cannot read the registry at that block, the page shows only the endpoint's reading, with a caution, and the step does not pass. Once the endpoint's reading passes, the page offers the release record, a JSON file in the format of the contract repository's `deployments/` records.

The wizard's next steps link to the explorer and to the guide's step for publishing a first release. The next step for registering the profile links to `/provenance/governance` for the new registry on a network the wizard names. On any other chain it links to the guide's register step, and the wizard says to build the owner Safe's transactions in Safe{Wallet}'s Transaction Builder.

The creation code that step 5 checks, the bytes in `ProvenanceRegistry.creation.json`, is the one tags `v1.0.0` and `v1.0.0-beta.3` both give. The Museum's registry on Ethereum mainnet and its Sepolia test registry from `v1.0.0-beta.3` were both deployed from it. The contract repository's record of the mainnet registry, `deployments/mainnet-v1.0.0.json`, gives the same creation code hash, and CREATE2 with that registry's Safe and salt gives `0x03412407fB9B9c38fFBA1046712a6d8cd9D52707`.

## Governance

`/provenance/governance` builds and checks the owner Safe's governance transactions. It asks the connected wallet, which must be one of the Safe's signers, to sign each one. When the visitor confirms posting a signed transaction and presses "Propose", the page proposes it to a Safe Transaction Service. The page fills in the service's URL on Sepolia, Arbitrum One, Base, Ethereum, OP Mainnet and Polygon, and the visitor can change it. It lists the registries the toolkit pins: the Museum's registry on Ethereum mainnet, which the page selects when a link names none, and the Museum's two Sepolia test registries, each marked as a test registry. A pinned registry is read through the toolkit's endpoint for its chain.

A link can name another registry with `?chain=&registry=`. The page ignores an `rpc` in the link. On the networks the deploy wizard names, it reads such a registry through its own endpoint and treats the address that the registry's `owner()` returns as the Safe. When that address cannot be read as a Safe, the page reports a failed read of the chain, and signing stays blocked until the reads succeed. For any other chain the page reads nothing and says to build the owner Safe's transactions in Safe{Wallet}'s Transaction Builder.

Before signing, the page requires that:

- the registry's code is a known build;
- the Safe is the registry's owner, or its pending owner for an `acceptOwnership` call;
- the connected wallet is one of the Safe's signers;
- the Safe is version 1.3.0 or later;
- the nonce is unused;
- the calls, their impact and the Safe transaction hash match the calldata.

"Add the profile registrations" reads the canonicalizations, record types and schemas the Museum's mainnet registry holds, through the toolkit's mainnet endpoint. It adds a call for each one the selected registry lacks. When the selected registry already holds a registration with values that differ from the Museum's registry, the page leaves that call out and names the registration.

## Limits

- Reads trust the RPC endpoint that answers them. The explorer names its endpoint. The wizard's last step lists the endpoint's values for the new registry, and a message says whether the wallet agreed, disagreed or did not read the registry.
- The wizard checks the contract code against the release pinned in this repository. To check this repository's copy, a second person builds the release from its source on a computer of their own and recomputes the init code hash and address. A wrong value from one computer is then caught on the other. The wizard has only the visitor's confirmation that this check was done, and on a test network it does not require that confirmation.
- None of the section's pages publishes a release: the toolkit builds and sends it.

## Tests

The Jest tests of the explorer, the deploy wizard and the governance page mock the endpoints and the wallet. The governance page's tests sign and propose Safe transactions with that mocked wallet and a stubbed Safe Transaction Service. One more Jest file, `__tests__/lib/provenance-governance/fork.test.ts`, is skipped unless `PROVENANCE_FORK_RPC` is set. When it runs, it reads a local Anvil fork of Sepolia, signs with a key made for the test, and posts to a mock service.

The one browser test, `tests/provenance/governance-readonly.spec.ts`, reads the Museum's mainnet registry and its Safe without a wallet and builds two Safe transactions, a `registerRecordType` call and a high-impact `freeze`. Pull request CI does not run it. The package script `test:e2e:provenance-governance` runs that one test in the `web-desktop-chromium` and `web-mobile-chromium` Playwright projects. `playwright.config.ts` decides whether Playwright first starts the local dev server or uses one that already answers. The page reads the registry and its Safe through the toolkit's mainnet endpoint, so the run needs internet access. Run it by hand with this command:

```sh
6529 run test:e2e:provenance-governance
```

To run the test against the deployed site without starting a dev server, set `PLAYWRIGHT_BASE_URL=https://6529.io` and `PLAYWRIGHT_SKIP_WEB_SERVER=1`.

A passing run prints `Running 2 tests using 1 worker`, a line for each project, and then `2 passed` with the time it took. The test waits up to 60 seconds for the page to show "Matches the pinned Safe".
