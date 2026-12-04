// The setup guide's pages under /validator/guide, in reading order. The
// first entry is the start page.

import type {
  ValidatorGuidePageText,
  ValidatorGuidePath,
} from "./guidePageTypes";
import { GUIDE_PAGES_PART_1 } from "./guidePagesPart1";
import { GUIDE_PAGES_PART_2 } from "./guidePagesPart2";
import { GUIDE_PAGES_PART_3 } from "./guidePagesPart3";
import { VALIDATOR_FEEDBACK_WAVE_HREF } from "./pageText";

export const VALIDATOR_GUIDE_PAGES: readonly ValidatorGuidePageText[] = [
  ...GUIDE_PAGES_PART_1,
  ...GUIDE_PAGES_PART_2,
  ...GUIDE_PAGES_PART_3,
].map(({ lines, ...page }) => ({
  ...page,
  markdown: lines
    .join("\n")
    .replaceAll("](WAVE)", `](${VALIDATOR_FEEDBACK_WAVE_HREF})`),
}));

export const VALIDATOR_GUIDE_PATHS: readonly ValidatorGuidePath[] = [
  {
    title: "A computer you already have",
    href: "/validator/guide/your-computer",
    summary: "Your PC or Mac, left on",
    facts: [
      { label: "To buy", value: "Nothing" },
      {
        label: "A month",
        value: "The power to leave it on, and about 190 GB of data",
      },
      {
        label: "Setup",
        value: "A few minutes, then your wallet signs",
      },
      { label: "You do", value: "Install an app" },
    ],
  },
  {
    title: "An always-on box at home",
    href: "/validator/guide/home-box",
    summary: "A mini PC, Mac mini or Raspberry Pi that runs only the validator",
    facts: [
      {
        label: "To buy",
        value: "A small computer, if you don't have a spare one",
      },
      {
        label: "A month",
        value: "About $1.10-3.30 of power (estimate), and about 190 GB of data",
      },
      { label: "Setup", value: "Path A's steps, after the box's own setup" },
      {
        label: "You do",
        value: "Install an app, or type commands on a Raspberry Pi",
      },
    ],
  },
  {
    title: "A cloud server",
    href: "/validator/guide/cloud",
    summary:
      "A server you rent at Amazon Web Services (AWS), if you can't run a validator at home",
    facts: [
      { label: "To buy", value: "Nothing: you rent the server" },
      {
        label: "A month",
        value: "About $31 at AWS (November 2026), and about 33 GB of data",
      },
      {
        label: "Setup",
        value:
          "17 steps, at AWS and in a terminal. The server installs the app in a minute",
      },
      { label: "You do", value: "Use AWS's website, then type commands" },
    ],
  },
];
