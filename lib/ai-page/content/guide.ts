import { DEFAULT_LOCALE, type MessageLocale } from "@/i18n/locales";
import { t } from "@/i18n/messages";
import "@/i18n/namespaces/ai-download";
import type { AiRelease, AiSystem } from "../releaseFeed";

// The install guide, from 6529 AI's own guides (its docs/install/macos.md,
// windows.md, linux.md and getting-started.md), cut to what a person needs
// to install it and chat. The test releases run models on the person's
// own computer only and hide the network, so the guide leaves it out.
// Text may hold **bold** for what the screen shows and `code`.

export type AiGuideSystemKey = "mac" | "windows" | "linux";

export type AiCode = {
  /** Where it goes, or which computer it is for: "Terminal", "x86-64". */
  readonly label: string;
  readonly code: string;
};

export type AiGuideStep = {
  /** What to do. */
  readonly text: string;
  /** Commands for the step, each with a copy button. */
  readonly code?: readonly AiCode[] | undefined;
  /** What the person sees once it is done. */
  readonly result?: string | undefined;
  /** An example of what it prints, shown as code with no copy button. */
  readonly example?: string | undefined;
  /** A screenshot of what the person sees, by its slot name. */
  readonly screenshot?: "placement" | undefined;
};

export type AiGuideSystem = {
  readonly key: AiGuideSystemKey;
  readonly label: string;
  readonly needs: readonly string[];
  readonly steps: readonly AiGuideStep[];
  /** How to open the page again later. */
  readonly openAgain: AiGuideStep;
  /** Where its log is. */
  readonly log: AiCode;
  readonly uninstall: AiGuideStep;
  /** A closed section for what few people need. */
  readonly more?:
    | { readonly title: string; readonly step: AiGuideStep }
    | undefined;
};

/** A file's name in the release; null when the release doesn't list it. */
function listedFileName(
  release: AiRelease | undefined,
  system: AiSystem,
  ending: string
): string | null {
  return (
    release?.files.find(
      (file) => file.system === system && file.name.endsWith(ending)
    )?.name ?? null
  );
}

/** A file's name in the release, or the name it has in every release. */
function fileName(
  release: AiRelease | undefined,
  system: AiSystem,
  ending: string,
  fallback: string
): string {
  return listedFileName(release, system, ending) ?? fallback;
}

function windowsOpenStep(
  locale: MessageLocale,
  release: AiRelease | undefined,
  setup: string
): AiGuideStep {
  const signer = release?.files.find((file) => file.name === setup)?.signed;
  if (!release) {
    return {
      text: t(locale, "ai.guide.windowsOpenStep.text1", {
        file1: `\`${setup}\``,
      }),
    };
  }
  if (signer) {
    return {
      text: t(locale, "ai.guide.windowsOpenStep.text1", {
        file1: `\`${setup}\``,
      }),
      result: t(locale, "ai.guide.windowsOpenStep.result1", {
        publisher1: `**${signer}**`,
        screen2: "**Yes**",
      }),
    };
  }
  return {
    text: t(locale, "ai.guide.windowsOpenStep.text1", {
      file1: `\`${setup}\``,
    }),
    result: t(locale, "ai.guide.windowsOpenStep.result2", {
      screen1: "**More info**",
      screen2: "**Run anyway**",
    }),
  };
}

/** "amd64.deb", or "cuda_amd64.deb": what tells the .deb files apart. */
function debTail(name: string): string {
  const tail = name.slice(name.lastIndexOf("_") + 1);
  return name.includes("-cuda_") ? `cuda_${tail}` : tail;
}

/** "x86_64-cpu.tar.gz": what tells the archives apart. */
function tarballTail(name: string): string {
  return name.split("-").slice(-2).join("-");
}

type AiLinuxPackage = {
  readonly label: string;
  /** Null for a file the guide leaves out: the release doesn't list it. */
  readonly deb: string | null;
  readonly tarball: string | null;
};

function macGuide(locale: MessageLocale, dmg: string): AiGuideSystem {
  return {
    key: "mac",
    label: "Mac",
    needs: [
      t(locale, "ai.guide.macGuide.needs1"),
      t(locale, "ai.guide.macGuide.needs2"),
      t(locale, "ai.guide.macGuide.needs3"),
    ],
    steps: [
      {
        text: t(locale, "ai.guide.windowsOpenStep.text1", {
          file1: `\`${dmg}\``,
        }),
        result: t(locale, "ai.guide.macGuide.result1", {
          screen1: "**6529 AI**",
          screen2: "**Applications**",
        }),
      },
      {
        text: t(locale, "ai.guide.macGuide.text2", {
          screen1: "**6529 AI**",
          screen2: "**Applications**",
        }),
      },
      {
        text: t(locale, "ai.guide.macGuide.text3", { screen1: "**6529 AI**" }),
        result: t(locale, "ai.guide.macGuide.result2", { screen1: "**Open**" }),
      },
      {
        text: t(locale, "ai.guide.macGuide.text4", {
          screen1: "**Alone**",
          screen2: "*Beside a validator*",
        }),
        screenshot: "placement",
        result: t(locale, "ai.guide.macGuide.result3"),
      },
    ],
    openAgain: {
      text: t(locale, "ai.guide.macGuide.text5", { screen1: "**6529 AI**" }),
    },
    log: {
      label: t(locale, "ai.guide.macGuide.label2"),
      code: "~/Library/Logs/6529-ai.log",
    },
    uninstall: {
      text: t(locale, "ai.guide.macGuide.text6", { code1: "`--data`" }),
      code: [
        {
          label: "Terminal",
          code: '"/Applications/6529 AI.app/Contents/Resources/uninstall.sh"',
        },
      ],
    },
  };
}

function windowsGuide(
  locale: MessageLocale,
  release: AiRelease | undefined,
  setup: string
): AiGuideSystem {
  return {
    key: "windows",
    label: "Windows",
    needs: [
      t(locale, "ai.guide.windowsGuide.needs1"),
      t(locale, "ai.guide.windowsGuide.needs2"),
      t(locale, "ai.guide.windowsGuide.needs3"),
      t(locale, "ai.guide.windowsGuide.needs4"),
    ],
    steps: [
      windowsOpenStep(locale, release, setup),
      {
        text: t(locale, "ai.guide.windowsGuide.text1"),
        result: "`" + String.raw`C:\Program Files\6529 AI` + "`",
      },
      {
        text: t(locale, "ai.guide.windowsGuide.text2", {
          screen1: "**No: 6529 AI alone on this computer**",
          screen2: "*Yes*",
        }),
      },
      {
        text: t(locale, "ai.guide.windowsGuide.text3"),
        result: t(locale, "ai.guide.windowsGuide.result2", {
          screen1: "**On the GPU, through Vulkan**",
          screen2: "**On the CPU only**",
        }),
      },
      {
        text: t(locale, "ai.guide.windowsGuide.text4", {
          screen1: "**Install**",
          screen2: "**Finish**",
          screen3: "**Open the 6529 AI page**",
        }),
        result: t(locale, "ai.guide.windowsGuide.result3"),
      },
    ],
    openAgain: {
      text: t(locale, "ai.guide.windowsGuide.text5", {
        screen1: "**6529 AI**",
      }),
    },
    log: {
      label: t(locale, "ai.guide.macGuide.label2"),
      code: String.raw`%LOCALAPPDATA%\6529-ai\logs\6529-ai.log`,
    },
    uninstall: {
      text: t(locale, "ai.guide.windowsGuide.text6", {
        screen1: "**Settings**",
        screen2: "**Apps**",
        screen3: "**6529 AI**",
        screen4: "**Uninstall**",
      }),
    },
  };
}

function linuxGuide(
  locale: MessageLocale,
  linux: readonly AiLinuxPackage[]
): AiGuideSystem {
  return {
    key: "linux",
    label: "Linux",
    needs: [
      t(locale, "ai.guide.linuxGuide.needs1"),
      t(locale, "ai.guide.linuxGuide.needs2"),
      t(locale, "ai.guide.linuxGuide.needs3"),
      t(locale, "ai.guide.linuxGuide.needs4"),
    ],
    steps: [
      {
        text: t(locale, "ai.guide.linuxGuide.text1", {
          code1: "`uname -m`",
          code2: "`x86_64`",
          code3: "`aarch64`",
        }),
        code: linux.flatMap(({ label, deb }) =>
          deb
            ? [
                {
                  label: `${label} · ${debTail(deb)}`,
                  code: `sudo apt install ./${deb}`,
                },
              ]
            : []
        ),
        result: t(locale, "ai.guide.linuxGuide.result1", {
          screen1: "**alone**",
          screen2: "*validator*",
        }),
      },
      {
        text: t(locale, "ai.guide.linuxGuide.text2"),
        result: t(locale, "ai.guide.linuxGuide.result2"),
        example: "http://127.0.0.1:<port>/login?token=…",
      },
      {
        text: t(locale, "ai.guide.linuxGuide.text3"),
        result: t(locale, "ai.guide.linuxGuide.result3"),
      },
    ],
    openAgain: {
      text: t(locale, "ai.guide.linuxGuide.text4"),
      code: [
        {
          label: "Terminal",
          code: "sudo -u ai6529 6529-ai-cli --data /var/lib/6529-ai open --print",
        },
      ],
    },
    log: { label: "Terminal", code: "journalctl -u 6529-ai" },
    uninstall: {
      text: t(locale, "ai.guide.linuxGuide.text5", { code1: "`6529-ai-cuda`" }),
      code: [
        {
          label: t(locale, "ai.guide.linuxGuide.label4"),
          code: "sudo apt remove 6529-ai",
        },
        {
          label: t(locale, "ai.guide.linuxGuide.label5"),
          code: "sudo apt purge 6529-ai",
        },
      ],
    },
    more: {
      title: t(locale, "ai.guide.linuxGuide.title1"),
      step: {
        text: t(locale, "ai.guide.linuxGuide.text6", {
          code1: "`.tar.gz`",
          screen2: "**Downloads**",
        }),
        code: linux.flatMap(({ label, tarball }) =>
          tarball
            ? [
                {
                  label: `${label} · ${tarballTail(tarball)}`,
                  code: `tar -xzf ${tarball}\nsudo ./${tarball.replace(/\.tar\.gz$/, "")}/install.sh`,
                },
              ]
            : []
        ),
        result: t(locale, "ai.guide.linuxGuide.result4", {
          code1: "`sudo /opt/6529-ai/share/uninstall.sh`",
          code2: "`--purge`",
        }),
      },
    },
  };
}

/**
 * The CUDA packages for 64-bit ARM, such as NVIDIA's DGX Spark, which
 * releases carry from 0.1.0-rc.4 on: each listed only when the release
 * has it.
 */
function armCudaPackages(release: AiRelease | undefined): AiLinuxPackage[] {
  const deb = listedFileName(release, "linux-arm64-cuda", "_arm64.deb");
  const tarball = listedFileName(release, "linux-arm64-cuda", ".tar.gz");
  return deb || tarball ? [{ label: "ARM64, NVIDIA GPU", deb, tarball }] : [];
}

/**
 * The guide for each system, with the newest release's file names, or
 * `<version>` in them while there is none.
 */
export function getAiGuideSystems(
  release: AiRelease | undefined,
  locale: MessageLocale = DEFAULT_LOCALE
): readonly AiGuideSystem[] {
  const version = release?.version ?? "<version>";
  const dmg = fileName(
    release,
    "macos-arm64",
    ".dmg",
    `6529-ai-${version}-macos-arm64.dmg`
  );
  const setup = fileName(
    release,
    "windows-x64",
    "-setup.exe",
    `6529-ai-${version}-windows-x64-setup.exe`
  );
  const linux: readonly AiLinuxPackage[] = [
    {
      label: "x86-64",
      deb: fileName(
        release,
        "linux-x86_64-cpu",
        "_amd64.deb",
        `6529-ai_${version}_amd64.deb`
      ),
      tarball: fileName(
        release,
        "linux-x86_64-cpu",
        ".tar.gz",
        `6529-ai-${version}-linux-x86_64-cpu.tar.gz`
      ),
    },
    {
      label: "x86-64, NVIDIA GPU",
      deb: fileName(
        release,
        "linux-x86_64-cuda",
        "_amd64.deb",
        `6529-ai-cuda_${version}_amd64.deb`
      ),
      tarball: fileName(
        release,
        "linux-x86_64-cuda",
        ".tar.gz",
        `6529-ai-${version}-linux-x86_64-cuda.tar.gz`
      ),
    },
    {
      label: "ARM64",
      deb: fileName(
        release,
        "linux-arm64-cpu",
        "_arm64.deb",
        `6529-ai_${version}_arm64.deb`
      ),
      tarball: fileName(
        release,
        "linux-arm64-cpu",
        ".tar.gz",
        `6529-ai-${version}-linux-arm64-cpu.tar.gz`
      ),
    },
    ...armCudaPackages(release),
  ];

  return [
    macGuide(locale, dmg),
    windowsGuide(locale, release, setup),
    linuxGuide(locale, linux),
  ];
}

/** The first chat, the same on every system. */
export function getAiFirstChat(locale: MessageLocale): readonly AiGuideStep[] {
  return [
    {
      text: t(locale, "ai.guide.firstChat.text1", {
        screen1: "**Get started**",
      }),
      result: t(locale, "ai.guide.firstChat.result1", { screen1: "**Start**" }),
    },
    {
      text: t(locale, "ai.guide.firstChat.text2", {
        screen1: "**Fetch and serve**",
      }),
      result: t(locale, "ai.guide.firstChat.result2", {
        screen1: "**Fetching**",
        screen2: "**Serving**",
      }),
    },
    {
      text: t(locale, "ai.guide.firstChat.text3", { screen1: "**Open chat**" }),
      result: t(locale, "ai.guide.firstChat.result3"),
    },
  ];
}
export const AI_FIRST_CHAT = getAiFirstChat(DEFAULT_LOCALE);
