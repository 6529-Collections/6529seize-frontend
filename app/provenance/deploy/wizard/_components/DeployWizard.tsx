"use client";

import "@/i18n/namespaces/provenance-wizard";
import { useBrowserLocale } from "@/hooks/useBrowserLocale";
import { t } from "@/i18n/messages";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { keccak256, type Address, type PublicClient } from "viem";
import { useAccount } from "wagmi";
import { useSeizeConnectContext } from "@/components/auth/SeizeConnectContext";
import type { Eip1193Provider } from "@/lib/provenance-core/governance";
import { makeClient } from "@/lib/provenance-governance/browserClient";
import { isUserRejection } from "@/lib/provenance-governance/wallet";
import {
  loadCreationCode,
  REGISTRY_RELEASE,
} from "@/lib/provenance-deploy/build";
import { formatInteger } from "@/i18n/format";
import type { SupportedLocale } from "@/i18n/locales";
import {
  checkNetwork,
  estimateDeployment,
  MAX_DEPLOY_GAS,
  inspectOwner,
  inspectTarget,
  type CostEstimate,
  type NetworkCheck,
  type OwnerCheck,
  type TargetState,
} from "@/lib/provenance-deploy/checks";
import { releaseRecordJson } from "@/lib/provenance-deploy/record";
import {
  switchWalletChain,
  walletChainId,
} from "@/lib/provenance-deploy/wallet";
import { presetFor } from "@/lib/provenance-site/networks";
import BuildStep, { type LoadedCode } from "./BuildStep";
import DeployStep, { type SendState } from "./DeployStep";
import {
  deployRegistry,
  derive,
  downloadText,
  gates,
  ownerInputError,
  readResult,
  settle,
  type Derived,
  type Gates,
} from "./flow";
import {
  DEFAULT_CHAIN_ID,
  resolveNetwork,
  stepState,
  type ChosenNetwork,
  type NetworkChoice,
} from "./model";
import NameStep from "./NameStep";
import NetworkStep from "./NetworkStep";
import OwnerStep from "./OwnerStep";
import { BUSY, errorText, IDLE, type Async } from "./parts";
import ResultStep, { NextSteps, type ResultValue } from "./ResultStep";
import WalletStep from "./WalletStep";

type Cost = CostEstimate & { readonly from: Address };

/** The tag's creation code, loaded once and hashed in the browser. */
function useCreationCode(readLocale: () => SupportedLocale): Async<LoadedCode> {
  const [code, setCode] = useState<Async<LoadedCode>>(BUSY);
  useEffect(() => {
    let live = true;
    const load = async () => {
      const next = await settle(
        async () => {
          const creation = await loadCreationCode();
          return { code: creation, hash: keccak256(creation) };
        },
        "provenance.wizard.build.loadError",
        readLocale
      );
      if (live) setCode(next);
    };
    void load();
    return () => {
      live = false;
    };
  }, [readLocale]);
  return code;
}

/**
 * The wallet's chain: read once the network passes, and followed through the wallet's
 * `chainChanged` event while the page is open.
 */
function useWalletChain(
  active: boolean,
  getProvider: () => Promise<Eip1193Provider>,
  networkName: string,
  readLocale: () => SupportedLocale
) {
  const [walletChain, setWalletChain] = useState<Async<number>>(IDLE);
  useEffect(() => {
    if (!active) return;
    let live = true;
    let provider: Eip1193Provider | undefined;
    const onChainChanged = (value: unknown) => {
      setWalletChain({ status: "done", value: Number(value) });
    };
    const watch = async () => {
      try {
        const current = await getProvider();
        const chainId = await walletChainId(current);
        if (!live) return;
        provider = current;
        setWalletChain({ status: "done", value: chainId });
        current.on?.("chainChanged", onChainChanged);
      } catch (error) {
        if (live)
          setWalletChain({
            status: "error",
            message: t(readLocale(), "provenance.wizard.wallet.switchError", {
              reason: errorText(error),
              network: networkName,
            }),
          });
      }
    };
    void watch();
    return () => {
      live = false;
      provider?.removeListener?.("chainChanged", onChainChanged);
    };
  }, [active, getProvider, networkName, readLocale]);
  return [walletChain, setWalletChain] as const;
}

function stepStates(
  g: Gates,
  s: {
    readonly networkCheck: Async<NetworkCheck>;
    readonly walletChain: Async<number>;
    readonly ownerCheck: Async<OwnerCheck>;
    readonly target: Async<TargetState>;
    readonly code: Async<LoadedCode>;
    readonly codeMatches: boolean;
    readonly send: SendState;
    readonly result: Async<ResultValue>;
  }
) {
  const codeFailed =
    s.code.status === "error" || (s.code.status === "done" && !s.codeMatches);
  const sendFailed = s.send.phase === "failed" || s.send.phase === "reverted";
  return {
    network: stepState(true, g.networkOk, s.networkCheck.status === "error"),
    wallet: stepState(
      g.networkOk,
      g.walletOk,
      s.walletChain.status === "error"
    ),
    owner: stepState(
      g.walletOk,
      g.ownerOk,
      s.ownerCheck.status === "done" && !g.ownerOk
    ),
    name: stepState(
      g.ownerOk,
      g.addressOk,
      s.target.status === "done" && !g.addressOk
    ),
    build: stepState(g.addressOk, g.buildOk, codeFailed),
    deploy: stepState(g.buildOk, g.deployed, sendFailed),
    result: stepState(
      g.deployed,
      g.resultOk,
      s.result.status === "done" && !g.resultOk
    ),
  };
}

/** The release record file for a checked registry, or null until there is one. */
function recordFile(input: {
  readonly network: ChosenNetwork;
  readonly derived: Derived;
  readonly ownerCheck: OwnerCheck;
  readonly reading: ResultValue;
  readonly send: SendState;
  readonly cost: Async<Cost>;
  readonly secondCheck: string | null;
}): { readonly name: string; readonly json: string } | null {
  const { network, derived, reading } = input;
  if (
    derived.predicted === null ||
    derived.salt === null ||
    derived.initHash === null
  )
    return null;
  const mined = input.send.phase === "mined" ? input.send : null;
  const cost = input.cost.status === "done" ? input.cost.value : null;
  const sentBy = mined === null ? null : cost;
  const json = releaseRecordJson({
    chainId: network.chainId,
    chainName: network.name,
    registry: derived.predicted,
    owner: input.ownerCheck,
    salt: derived.salt,
    saltPhrase: derived.phrase,
    initCodeHash: derived.initHash,
    deployer: sentBy?.from ?? null,
    transaction: mined?.hash ?? null,
    block: mined?.block ?? null,
    gasUsed: mined?.gasUsed ?? null,
    gasLimit: sentBy?.gasLimit ?? null,
    check: reading.rpc,
    endpoints: [
      new URL(network.rpcUrl).host,
      ...(reading.wallet === null ? [] : ["the connected wallet's provider"]),
    ],
    secondCheck: input.secondCheck,
    writtenAt: new Date(),
  });
  const base = derived.slug === "" ? "registry" : derived.slug;
  return {
    name: `${base}.${network.slug}.${REGISTRY_RELEASE.tag}.json`,
    json,
  };
}

export default function DeployWizard() {
  const locale = useBrowserLocale();
  // A language change should not restart wallet and network checks.
  const localeRef = useRef(locale);
  useEffect(() => {
    localeRef.current = locale;
  }, [locale]);
  const readLocale = useCallback(() => localeRef.current, []);
  const { address: connected, seizeConnect } = useSeizeConnectContext();
  const { connector } = useAccount();
  const wallet = connected === undefined ? undefined : (connected as Address);

  const [choice, setChoice] = useState<NetworkChoice>(DEFAULT_CHAIN_ID);
  const [rpcText, setRpcText] = useState(
    presetFor(DEFAULT_CHAIN_ID)?.rpcUrl ?? ""
  );
  const [chainText, setChainText] = useState("");
  const [coinText, setCoinText] = useState("ETH");
  const [networkCheck, setNetworkCheck] = useState<Async<NetworkCheck>>(IDLE);
  const [practiced, setPracticed] = useState(false);
  const [ownerText, setOwnerText] = useState("");
  const [ownerCheck, setOwnerCheck] = useState<Async<OwnerCheck>>(IDLE);
  const [contractAck, setContractAck] = useState(false);
  const [nameText, setNameText] = useState("");
  const [ownSalt, setOwnSalt] = useState<string | null>(null);
  const [target, setTarget] = useState<Async<TargetState>>(IDLE);
  // The second person's recompute confirms one owner, salt and network: the inputs it was ticked for.
  const [secondAckFor, setSecondAckFor] = useState<string | null>(null);
  const [secondWho, setSecondWho] = useState("");
  const [cost, setCost] = useState<Async<Cost>>(IDLE);
  const [send, setSend] = useState<SendState>({ phase: "idle" });
  const [result, setResult] = useState<Async<ResultValue>>(IDLE);
  const code = useCreationCode(readLocale);

  const resolved = useMemo(
    () => resolveNetwork(choice, rpcText, chainText, coinText),
    [choice, rpcText, chainText, coinText]
  );
  const network = resolved.ok ? resolved.network : null;
  const chainId = network?.chainId;
  const rpcUrl = network?.rpcUrl;
  const client: PublicClient | null = useMemo(
    () =>
      chainId === undefined || rpcUrl === undefined
        ? null
        : makeClient(chainId, rpcUrl, { blockTag: "latest" }),
    [chainId, rpcUrl]
  );

  const getProvider = useCallback(async (): Promise<Eip1193Provider> => {
    const provider = (await connector?.getProvider()) as
      | Eip1193Provider
      | undefined;
    if (provider === undefined)
      throw new Error(t(readLocale(), "provenance.wizard.wallet.unavailable"));
    return provider;
  }, [connector, readLocale]);

  const owner = ownerCheck.status === "done" ? ownerCheck.value.address : null;
  const derived = derive({ nameText, ownSalt, network, code, owner });
  const { salt, predicted, data } = derived;

  // A check's result applies only while the inputs it read are unchanged, so a check started
  // before the visitor changed the network, the owner or the name never fills in the new choice.
  const networkKey = `${chainId ?? ""}|${rpcUrl ?? ""}`;
  const ownerKeyFor = (text: string) =>
    `${networkKey}|${text.trim().toLowerCase()}`;
  const ownerKey = ownerKeyFor(ownerText);
  const targetKey = `${ownerKey}|${salt ?? ""}`;
  const estimateKey = `${targetKey}|${wallet ?? ""}`;
  const secondAck = secondAckFor !== null && secondAckFor === targetKey;
  const keys = useRef({ networkKey, ownerKey, targetKey, estimateKey });
  useEffect(() => {
    keys.current = { networkKey, ownerKey, targetKey, estimateKey };
  });

  const networkReady =
    networkCheck.status === "done" &&
    networkCheck.value.deployerReady &&
    (network?.testnet === true || practiced);
  const [walletChain, setWalletChain] = useWalletChain(
    networkReady && wallet !== undefined,
    getProvider,
    network?.name ?? "",
    readLocale
  );

  const g = gates({
    network,
    networkCheck,
    practiced,
    wallet,
    walletChain,
    ownerCheck,
    contractAck,
    target,
    codeMatches: derived.codeMatches,
    secondAck,
    send,
    result,
  });
  const states = stepStates(g, {
    networkCheck,
    walletChain,
    ownerCheck,
    target,
    code,
    codeMatches: derived.codeMatches,
    send,
    result,
  });

  const resetAfterName = () => {
    setCost(IDLE);
    setSend({ phase: "idle" });
    setResult(IDLE);
  };
  const resetAfterOwner = () => {
    setTarget(IDLE);
    setSecondAckFor(null);
    setSecondWho("");
    resetAfterName();
  };
  const resetAfterWallet = () => {
    setOwnerCheck(IDLE);
    setContractAck(false);
    resetAfterOwner();
  };
  const resetAfterNetwork = () => {
    setNetworkCheck(IDLE);
    setPracticed(false);
    setWalletChain(IDLE);
    resetAfterWallet();
  };

  const runNetworkCheck = async () => {
    if (client === null || network === null) return;
    const stamp = networkKey;
    setNetworkCheck(BUSY);
    const next = await settle(
      () => checkNetwork(client, network.chainId),
      "provenance.wizard.network.error",
      readLocale
    );
    if (stamp === keys.current.networkKey) setNetworkCheck(next);
  };

  const switchChain = async () => {
    if (network === null) return;
    setWalletChain(BUSY);
    try {
      const provider = await getProvider();
      await switchWalletChain(provider, network.chainId, network.preset);
      setWalletChain({ status: "done", value: await walletChainId(provider) });
    } catch (error) {
      const message = isUserRejection(error)
        ? t(locale, "provenance.wizard.wallet.rejected")
        : t(locale, "provenance.wizard.wallet.switchError", {
            reason: errorText(error),
            network: network.name,
          });
      setWalletChain({ status: "error", message });
    }
  };

  const readWalletChain = async () => {
    setWalletChain(BUSY);
    try {
      setWalletChain({
        status: "done",
        value: await walletChainId(await getProvider()),
      });
    } catch (error) {
      setWalletChain({
        status: "error",
        message: t(locale, "provenance.wizard.wallet.switchError", {
          reason: errorText(error),
          network: network?.name ?? "",
        }),
      });
    }
  };

  /** The wallet's provider, or null when the wallet does not give one. */
  const providerOrNull = async (): Promise<Eip1193Provider | null> => {
    try {
      return await getProvider();
    } catch {
      return null;
    }
  };

  const runOwnerCheck = async (text: string) => {
    const trimmed = text.trim();
    if (
      client === null ||
      trimmed === "" ||
      ownerInputError(trimmed, locale) !== null
    )
      return;
    const stamp = ownerKeyFor(trimmed);
    setOwnerCheck(BUSY);
    setContractAck(false);
    resetAfterOwner();
    const next = await settle(
      () => inspectOwner(client, trimmed as Address),
      "provenance.wizard.owner.error",
      readLocale
    );
    if (stamp === keys.current.ownerKey) setOwnerCheck(next);
  };

  const runTargetCheck = async () => {
    if (client === null || predicted === null || owner === null) return;
    const stamp = targetKey;
    setTarget(BUSY);
    resetAfterName();
    const next = await settle(
      () => inspectTarget(client, predicted, owner),
      "provenance.wizard.name.error",
      readLocale
    );
    if (stamp === keys.current.targetKey) setTarget(next);
  };

  const runEstimate = async () => {
    if (client === null || wallet === undefined || data === null) return;
    const stamp = estimateKey;
    setCost(BUSY);
    const next = await settle(
      async () => {
        const estimate = await estimateDeployment(client, wallet, data);
        if (estimate.gasLimit > MAX_DEPLOY_GAS)
          throw new Error(
            t(locale, "provenance.wizard.deploy.gasCeiling", {
              gas: formatInteger(locale, Number(estimate.gasLimit)),
              ceiling: formatInteger(locale, Number(MAX_DEPLOY_GAS)),
            })
          );
        return { ...estimate, from: wallet };
      },
      "provenance.wizard.deploy.estimateError",
      readLocale
    );
    if (stamp === keys.current.estimateKey) setCost(next);
  };

  const runResult = async (blockNumber?: bigint) => {
    if (client === null || network === null) return;
    if (predicted === null || owner === null) return;
    setResult(BUSY);
    const provider = await providerOrNull();
    const next = await settle(
      () =>
        readResult({
          client,
          provider,
          chainId: network.chainId,
          registry: predicted,
          owner,
          blockNumber,
        }),
      "provenance.wizard.result.error",
      readLocale
    );
    setResult(next);
  };

  const deploy = async () => {
    if (!g.buildOk || g.alreadyDeployed) return;
    if (client === null || network === null || wallet === undefined) return;
    if (owner === null || salt === null || predicted === null) return;
    if (code.status !== "done" || cost.status !== "done") return;
    const provider = await providerOrNull();
    if (provider === null) {
      setSend({
        phase: "failed",
        message: t(locale, "provenance.wizard.wallet.unavailable"),
      });
      return;
    }
    const final = await deployRegistry(
      {
        client,
        provider,
        network,
        wallet,
        owner,
        salt,
        predicted,
        code: code.value,
        cost: cost.value,
        contractAck,
        confirmed: practiced && secondAck,
      },
      setSend,
      locale
    );
    setSend(final);
    if (final.phase === "mined") await runResult(final.block);
  };

  const download = () => {
    if (network === null || ownerCheck.status !== "done") return;
    if (result.status !== "done") return;
    const file = recordFile({
      network,
      derived,
      ownerCheck: ownerCheck.value,
      reading: result.value,
      send,
      cost,
      secondCheck: secondAck
        ? secondWho.trim() || "Recomputed by a second person."
        : null,
    });
    if (file !== null) downloadText(file.name, file.json);
  };

  const nameError =
    ownSalt === null && nameText.trim() !== "" && derived.slug === ""
      ? t(locale, "provenance.wizard.name.empty")
      : null;
  const ownSaltError =
    ownSalt !== null && ownSalt.trim() !== "" && derived.salt === null
      ? t(locale, "provenance.wizard.name.ownSaltInvalid")
      : null;
  const minedBlock = send.phase === "mined" ? send.block : undefined;

  return (
    <>
      <ol
        className="tw-m-0 tw-flex tw-flex-col tw-gap-5 tw-p-0"
        aria-label={t(locale, "provenance.wizard.stepsLabel")}
      >
        <NetworkStep
          state={states.network}
          choice={choice}
          rpcText={rpcText}
          chainText={chainText}
          coinText={coinText}
          resolved={resolved}
          check={networkCheck}
          practiced={practiced}
          onChoice={(next) => {
            setChoice(next);
            setRpcText(next === "other" ? "" : (presetFor(next)?.rpcUrl ?? ""));
            resetAfterNetwork();
          }}
          onRpc={(text) => {
            setRpcText(text);
            resetAfterNetwork();
          }}
          onChain={(text) => {
            setChainText(text);
            resetAfterNetwork();
          }}
          onCoin={setCoinText}
          onCheck={() => void runNetworkCheck()}
          onPracticed={setPracticed}
        />
        <WalletStep
          state={states.wallet}
          network={network}
          address={wallet}
          walletChain={walletChain}
          onConnect={seizeConnect}
          onSwitch={() => void switchChain()}
          onCheck={() => void readWalletChain()}
        />
        <OwnerStep
          state={states.owner}
          network={network}
          wallet={wallet}
          ownerText={ownerText}
          inputError={ownerInputError(ownerText, locale)}
          check={ownerCheck}
          contractAck={contractAck}
          onOwner={(text) => {
            setOwnerText(text);
            resetAfterWallet();
          }}
          onUseWallet={() => {
            if (wallet === undefined) return;
            setOwnerText(wallet);
            void runOwnerCheck(wallet);
          }}
          onCheck={() => void runOwnerCheck(ownerText)}
          onContractAck={setContractAck}
        />
        <NameStep
          state={states.name}
          nameText={nameText}
          nameError={nameError}
          phrase={derived.phrase}
          salt={salt}
          predicted={predicted}
          ownSalt={ownSalt}
          ownSaltError={ownSaltError}
          check={target}
          onName={(text) => {
            setNameText(text);
            resetAfterOwner();
          }}
          onOwnSalt={(text) => {
            setOwnSalt(text);
            resetAfterOwner();
          }}
          onCheck={() => void runTargetCheck()}
        />
        <BuildStep
          state={states.build}
          testnet={network?.testnet ?? true}
          code={code}
          owner={owner}
          salt={salt}
          initHash={derived.initHash}
          predicted={predicted}
          secondAck={secondAck}
          secondWho={secondWho}
          onSecondAck={(value) => setSecondAckFor(value ? targetKey : null)}
          onSecondWho={setSecondWho}
        />
        <DeployStep
          state={states.deploy}
          network={network}
          owner={owner}
          predicted={predicted}
          alreadyDeployed={g.alreadyDeployed}
          cost={cost}
          send={send}
          onEstimate={() => void runEstimate()}
          onDeploy={() => void deploy()}
        />
        <ResultStep
          state={states.result}
          predicted={predicted}
          result={result}
          agree={g.agree}
          onCheck={() => void runResult(minedBlock)}
          onDownload={download}
        />
      </ol>
      {result.status === "done" &&
      result.value.rpc.ok &&
      network !== null &&
      predicted !== null ? (
        <NextSteps network={network} registry={predicted} />
      ) : null}
    </>
  );
}
