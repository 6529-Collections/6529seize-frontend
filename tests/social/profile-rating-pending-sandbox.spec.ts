import { test, expect } from "@playwright/test";
import { build } from "esbuild";

// Exercise actual rating writes, nonce turns, browser storage and background
// following. Only the gateway, signing and host page dependencies are fixtures.
const entry = `
import React from "react";
import { createRoot } from "react-dom/client";
import { useRatingSave } from "./components/user/rep/modify-rep/useRatingSave";
import { chainGateway } from "./lib/chain-identity/gateway";
import { echoDraft } from "./__tests__/lib/chain-identity/echoDraftFixture";
import { resumeInBlock, subscribeInBlock } from "./lib/chain-waves/inBlockWatch";

const identity = (byte) => ({ principalId: "0x"+byte.repeat(32), level:{tdh:"1000"} });
const status = () => localStorage.landed ? {status:"final",height:123070} : {status:"pending"};
Object.assign(chainGateway,{
  getIdentityByWallet:async()=>identity("ab"),
  getIdentityByHandle:async()=>({...identity("cd"),handle:"recipient"}),
  getState:async()=>({}),
  draft:async ask=>echoDraft(ask,"RatingSet",0n,{expiresAt:Date.now()+3600000}),
  submit:async()=>{},
  getTx:async()=>status(),
  readTx:async()=>({tx:status(), heights:{headHeight:123071,finalizedHeight:123070,finalizedTime:Date.now()}}),
});
function Rating({matter,category}) {
  const {save,isSaving,error}=useRatingSave(matter);
  return <button disabled={isSaving} onClick={()=>save([{profile:{handle:"recipient"},amount:10,category}])}>{error || category || matter}</button>;
}
subscribeInBlock(record=>document.querySelector("output").textContent=record.phase);
resumeInBlock();
createRoot(document.querySelector("main")).render(<><Rating matter="REP" category="Art"/><Rating matter="NIC"/><Rating matter="REP" category="Code"/></>);
`;

const fixtures: Record<string, string> = {
  "i18n/messages": "export const t=(_locale,key)=>key",
  "i18n/namespaces/chain-identity": "export {};",
  "i18n/format":
    "export const formatDecimalString=value=>value,formatInteger=(_,value)=>String(value)",
  "config/env": "export const publicEnv={}",
  "chain-identity/session": "export const usableSessionKey=async()=>null",
  "chain-identity/signers": `
    export const walletSigner=()=>({keyType:1,sign:async draft=>{
      const {nonceLane,nonce}=draft.typedData.message.header;
      localStorage.signed=(localStorage.signed||"")+nonceLane+":"+nonce+",";
      return "0x00";
    }});
    export const sessionSigner=()=>{throw Error("Unexpected session")};`,
  "chain-identity/useChainRatingWriter": `
    import {writeChainRating} from "./lib/chain-identity/ratingWriter";
    export const useChainRatingWriter=()=>({matter,category,profile,amount})=>writeChainRating({}, "0x"+"ab".repeat(20),{matter,category,target:profile,value:BigInt(amount),ruleVersion:7});
    export const ratingSavedToast=()=>({type:"success"});
    export const refreshRatings=async()=>{};`,
  "auth/Auth": `import React from "react"; export const AuthContext=React.createContext({setToast:toast=>document.querySelector("output").textContent=toast.type+":"+toast.description});`,
  "react-query-wrapper/ReactQueryWrapper": `import React from "react"; export const ReactQueryWrapperContext=React.createContext({});`,
  "hooks/useBrowserLocale": "export const useBrowserLocale=()=> 'en-US'",
  "helpers/toast.helpers": "export const getToastErrorDetails=()=>null",
  "services/api/common-api":
    "export const commonApiPost=()=>{throw Error('Unexpected REST')}",
  "chain-identity/relay": "export class ChainRelayError extends Error {}",
  "providers/walletChunkRecovery": "export const isChunkLoadError=()=>false",
};

test("pending profile ratings survive reload and keep NIC independent of REP", async ({
  page,
}) => {
  const bundle = await build({
    stdin: { contents: entry, resolveDir: process.cwd(), loader: "jsx" },
    bundle: true,
    write: false,
    platform: "browser",
    format: "iife",
    define: { "process.env.NODE_ENV": '"production"' },
    banner: { js: "var process={env:{}};" },
    plugins: [
      {
        name: "mock-rating-host",
        setup(builder) {
          builder.onLoad({ filter: /\.[jt]sx?$/ }, ({ path }) => {
            const name = path.replaceAll("\\", "/").replace(/\.[jt]sx?$/, "");
            const fixture = Object.entries(fixtures).find(([key]) =>
              name.endsWith("/" + key)
            );
            return fixture
              ? { contents: fixture[1], resolveDir: process.cwd() }
              : undefined;
          });
        },
      },
    ],
  });
  await page.route("**/*", (route) =>
    route.request().isNavigationRequest()
      ? route.fulfill({
          contentType: "text/html",
          body: "<main></main><output></output>",
        })
      : route.abort()
  );
  await page.clock.install();
  const load = async () => {
    await page.addScriptTag({ content: bundle.outputFiles[0]!.text });
    await expect(page.getByRole("button", { name: "Art" })).toBeEnabled();
  };
  const sign = async (label: string) =>
    page.getByRole("button", { name: label }).click();
  const signed = async () =>
    page.evaluate(() => localStorage.getItem("signed"));
  await page.goto("https://fixture.invalid/");
  await load();
  await sign("Art");
  await expect.poll(signed).toBe("0:0,");
  await sign("NIC");
  await expect.poll(signed).toBe("0:0,7:0,");
  await sign("Code");
  await expect.poll(signed).toBe("0:0,7:0,0:1,");
  await page.clock.runFor(185000);
  await expect(page.getByRole("status")).toContainText("info:");
  await page.reload();
  await load();
  await sign("NIC");
  await expect(page.getByRole("status")).toContainText("info:");
  expect(await signed()).toBe("0:0,7:0,0:1,");
  await page.evaluate(() => localStorage.setItem("landed", "yes"));
  await page.clock.runFor(30000);
  await expect(page.getByRole("status")).toHaveText("final");
  expect(await signed()).toBe("0:0,7:0,0:1,");
});
