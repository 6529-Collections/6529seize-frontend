import type { MessageLocale } from "@/i18n/locales";
import { t } from "@/i18n/messages";
import "@/i18n/namespaces/ai-download";
import { command, image, note, p, printed } from "./blocks";
import type { AiUseSection } from "./types";

// Sections 2 to 10: the page, from signing in to app keys.

export function getAiUsePage(locale: MessageLocale): readonly AiUseSection[] {
  return [
    ...setupSections(locale),
    ...chatAndMediaSections(locale),
    ...managementSections(locale),
  ];
}

function setupSections(locale: MessageLocale): readonly AiUseSection[] {
  return [
    {
      id: "sign-in-to-the-page",
      title: t(locale, "ai.use.signInToThePage.title1"),
      blocks: [
        p(
          t(locale, "ai.use.signInToThePage.paragraph1", {
            code1: "127.0.0.1",
            screen2: "**6529 AI**",
            screen3: "**6529 AI**",
          })
        ),
        command(
          "Terminal",
          "sudo -u ai6529 6529-ai-cli --data /var/lib/6529-ai open --print"
        ),
        printed(`http://127.0.0.1:43188/login?token=<hidden>
The page is at http://127.0.0.1:43188. This one-time link works once, within 24 hours.
Open it in the browser you use, on this computer.`),
        p(
          t(locale, "ai.use.signInToThePage.paragraph2", {
            screen1: "**Signed in**",
            screen2: "**No model to chat with yet.**",
            screen3: "**Get started**",
          })
        ),
        image("30-signed-in", t(locale, "ai.use.signInToThePage.alt1")),
        p(
          t(locale, "ai.use.signInToThePage.paragraph3", {
            screen1: "**Signed in**",
            screen2: "**Light**",
            screen3: "**Dark**",
            screen4: "**Same as this device**",
          })
        ),
        image("44-browser-and-theme", t(locale, "ai.use.signInToThePage.alt2")),
      ],
    },
    {
      id: "choose-a-model-on-start",
      title: t(locale, "ai.use.chooseAModelOnStart.title1"),
      blocks: [
        p(t(locale, "ai.use.chooseAModelOnStart.paragraph1")),
        note(t(locale, "ai.use.chooseAModelOnStart.note1")),
        image("31-start", t(locale, "ai.use.chooseAModelOnStart.alt1")),
        p(
          t(locale, "ai.use.chooseAModelOnStart.paragraph2", {
            code1: "`gemma-4-26b-a4b`",
          })
        ),
      ],
    },
    {
      id: "fetch-and-serve",
      title: t(locale, "ai.use.fetchAndServe.title1"),
      blocks: [
        p(
          t(locale, "ai.use.fetchAndServe.paragraph1", {
            screen1: "**Fetch and serve**",
          })
        ),
        image("32-fetching", t(locale, "ai.use.fetchAndServe.alt1")),
        p(
          t(locale, "ai.use.fetchAndServe.paragraph2", {
            screen1: "**is ready**",
            screen2: "**Open chat**",
          })
        ),
        image("34-ready", t(locale, "ai.use.fetchAndServe.alt2")),
        note(
          t(locale, "ai.use.fetchAndServe.note1", {
            link1:
              "[" +
              t(locale, "ai.use.fetchAndServe.note1Link1") +
              "](/ai/known-issues)",
          })
        ),
        p(
          t(locale, "ai.use.fetchAndServe.paragraph3", {
            screen1: "**Download failed**",
            screen2: "**Try again**",
            screen3: "**Stop serving**",
          })
        ),
      ],
    },
  ];
}

function chatAndMediaSections(locale: MessageLocale): readonly AiUseSection[] {
  return [
    {
      id: "chat",
      title: t(locale, "ai.use.chat.title1"),
      blocks: [
        p(
          t(locale, "ai.use.chat.paragraph1", {
            screen1: "**Send**",
            screen2: "**Thinking**",
            screen3: "**Copy**",
          })
        ),
        image(
          "40-chat",
          t(locale, "ai.use.chat.alt1"),
          t(locale, "ai.use.chat.phoneAlt1")
        ),
        p(t(locale, "ai.use.chat.paragraph2")),
        image("41-chat-follow-up", t(locale, "ai.use.chat.alt2")),
        p(
          t(locale, "ai.use.chat.paragraph3", {
            screen1: "**New chat**",
            screen2: "**System prompt**",
          })
        ),
        note(t(locale, "ai.use.chat.note1")),
      ],
    },
    {
      id: "ask-about-a-picture",
      title: t(locale, "ai.use.askAboutAPicture.title1"),
      blocks: [
        p(
          t(locale, "ai.use.askAboutAPicture.paragraph1", {
            screen1: "**reads images**",
          })
        ),
        image("43-vision-answer", t(locale, "ai.use.askAboutAPicture.alt1")),
        p(t(locale, "ai.use.askAboutAPicture.paragraph2")),
      ],
    },
    {
      id: "make-an-image",
      title: t(locale, "ai.use.makeAnImage.title1"),
      blocks: [
        p(
          t(locale, "ai.use.makeAnImage.paragraph1", {
            code1: "`z-image-turbo`",
            screen2: "**Models**",
            link3:
              "[" +
              t(locale, "ai.use.makeAnImage.paragraph1Link3") +
              "](#see-what-runs-the-provider-screen)",
          })
        ),
        p(
          t(locale, "ai.use.makeAnImage.paragraph2", {
            screen1: "**Make the image**",
          })
        ),
        image("50-image-empty", t(locale, "ai.use.makeAnImage.alt1")),
        image("52-image-result", t(locale, "ai.use.makeAnImage.alt2")),
        p(
          t(locale, "ai.use.makeAnImage.paragraph3", {
            screen1: "**Download**",
            screen2: "**Send to chat**",
          })
        ),
        note(t(locale, "ai.use.makeAnImage.note1")),
      ],
    },
    {
      id: "turn-speech-into-text",
      title: t(locale, "ai.use.turnSpeechIntoText.title1"),
      blocks: [
        p(
          t(locale, "ai.use.turnSpeechIntoText.paragraph1", {
            code1: "`whisper-large-v3-turbo`",
            screen2: "**Record**",
            screen3: "**Choose a file**",
            screen4: "**Transcribe**",
          })
        ),
        image("56-speech-text", t(locale, "ai.use.turnSpeechIntoText.alt1")),
        p(
          t(locale, "ai.use.turnSpeechIntoText.paragraph2", {
            screen1: "**Copy the text**",
            screen2: "**Send to chat**",
            code3: "`.deb`",
          })
        ),
      ],
    },
  ];
}

function managementSections(locale: MessageLocale): readonly AiUseSection[] {
  return [
    {
      id: "see-what-runs-the-provider-screen",
      title: t(locale, "ai.use.seeWhatRunsTheProviderScreen.title1"),
      blocks: [
        p(
          t(locale, "ai.use.seeWhatRunsTheProviderScreen.paragraph1", {
            screen1: "**Provider**",
            screen2: "**Engines**",
            screen3: "**This computer**",
          })
        ),
        image(
          "62-provider-engines",
          t(locale, "ai.use.seeWhatRunsTheProviderScreen.alt1")
        ),
        image(
          "63-provider-this-computer",
          t(locale, "ai.use.seeWhatRunsTheProviderScreen.alt2")
        ),
        p(
          t(locale, "ai.use.seeWhatRunsTheProviderScreen.paragraph2", {
            screen1: "**Models**",
            screen2: "**Fetch**",
            screen3: "**Serve here**",
          })
        ),
        image(
          "64-models",
          t(locale, "ai.use.seeWhatRunsTheProviderScreen.alt3")
        ),
        image(
          "66-models-serve-here",
          t(locale, "ai.use.seeWhatRunsTheProviderScreen.alt4")
        ),
      ],
    },
    {
      id: "make-an-app-key",
      title: t(locale, "ai.use.makeAnAppKey.title1"),
      blocks: [
        p(
          t(locale, "ai.use.makeAnAppKey.paragraph1", {
            screen1: "**Keys**",
            screen2: "**Make the key**",
          })
        ),
        image("71-key-form", t(locale, "ai.use.makeAnAppKey.alt1")),
        p(t(locale, "ai.use.makeAnAppKey.paragraph2")),
        image("72-key-made", t(locale, "ai.use.makeAnAppKey.alt2")),
        p(
          t(locale, "ai.use.makeAnAppKey.paragraph3", { screen1: "**Revoke**" })
        ),
        image("73-key-revoked", t(locale, "ai.use.makeAnAppKey.alt3")),
      ],
    },
  ];
}
