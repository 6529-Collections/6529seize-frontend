const { inventory } =
  require("../../scripts/translations/inventory-ui-copy.cjs") as {
    inventory: (
      files: ReadonlySet<string>,
      read: (file: string) => string,
      dictionary: Readonly<Record<string, string>>
    ) => {
      readonly moduleCount: number;
      readonly pages: readonly {
        readonly page: string;
        readonly moduleCount: number;
        readonly candidateFiles: readonly string[];
      }[];
      readonly findings: readonly { readonly text: string }[];
    };
  };

it("lists route candidates once through layouts, aliases, re-exports, dynamic imports and cycles", () => {
  const modules = new Map([
    ["app/layout.tsx", 'import "@/components/Header";'],
    ["app/page.tsx", 'import type { Label } from "@/components/Detached";'],
    ["app/(feed)/[id]/page.tsx", 'const load = () => import("./Chat");'],
    [
      "app/(feed)/[id]/Chat.tsx",
      'export { Submit } from "@/components/controls";',
    ],
    ["components/controls/index.ts", 'export { Submit } from "./Submit";'],
    [
      "components/controls/Submit.tsx",
      'import "./index"; const Submit = <button>Vote</button>;',
    ],
    ["components/Header.tsx", "const link = <a>Sign in</a>;"],
    ["components/Detached.tsx", "const label = <span>Old control</span>;"],
  ]);
  const result = inventory(
    new Set(modules.keys()),
    (file) => modules.get(file) ?? "",
    {}
  );
  expect(result.moduleCount).toBe(8);
  expect(result.pages).toEqual([
    {
      page: "app/page.tsx",
      moduleCount: 3,
      candidateFiles: ["components/Header.tsx"],
    },
    {
      page: "app/(feed)/[id]/page.tsx",
      moduleCount: 6,
      candidateFiles: [
        "components/Header.tsx",
        "components/controls/Submit.tsx",
      ],
    },
  ]);
  expect(result.findings.map(({ text }) => text)).toEqual([
    "Vote",
    "Sign in",
    "Old control",
  ]);
});
