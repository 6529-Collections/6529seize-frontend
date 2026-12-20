import { DEFAULT_LOCALE, type MessageLocale } from "@/i18n/locales";
import { t } from "@/i18n/messages";
import "@/i18n/namespaces/ai-download";
import { command, h3, image, p, printed } from "./blocks";
import type { AiUseSection } from "./types";

// Sections 13 to 17: stopping a model, the phone width, uninstalling, the known problems and what nobody has tested.

export function getAiUseEnd(locale: MessageLocale): readonly AiUseSection[] {
  return [
    {
      id: "stop-a-model",
      title: t(locale, "ai.use.stopAModel.title1"),
      blocks: [
        p(
          t(locale, "ai.use.stopAModel.paragraph1", {
            screen1: "**Models**",
            screen2: "**Stop serving**",
            screen3: "**Serve here**",
          })
        ),
        image("80-stop-ask", t(locale, "ai.use.stopAModel.alt1")),
        p(t(locale, "ai.use.stopAModel.paragraph2")),
        command(
          "Terminal",
          "sudo -u ai6529 6529-ai-cli --data /var/lib/6529-ai registry serve z-image-turbo --off"
        ),
        printed("z-image-turbo is no longer served here"),
      ],
    },
    {
      id: "on-a-phone-sized-screen",
      title: t(locale, "ai.use.onAPhoneSizedScreen.title1"),
      blocks: [
        p(t(locale, "ai.use.onAPhoneSizedScreen.paragraph1")),
        image("98-phone-chat", t(locale, "ai.use.onAPhoneSizedScreen.alt1")),
        image(
          "98b-phone-chat-list",
          t(locale, "ai.use.onAPhoneSizedScreen.alt2")
        ),
        image("98c-phone-start", t(locale, "ai.use.onAPhoneSizedScreen.alt3")),
        image("98d-phone-image", t(locale, "ai.use.onAPhoneSizedScreen.alt4")),
        image("98e-phone-speech", t(locale, "ai.use.onAPhoneSizedScreen.alt5")),
        image("98f-phone-keys", t(locale, "ai.use.onAPhoneSizedScreen.alt6")),
        p(
          t(locale, "ai.use.onAPhoneSizedScreen.paragraph2", {
            code1: "127.0.0.1",
          })
        ),
      ],
    },
    {
      id: "uninstall",
      title: t(locale, "ai.use.uninstall.title1"),
      blocks: [
        h3("uninstall-mac", "Mac"),
        command(
          "Terminal",
          '"/Applications/6529 AI.app/Contents/Resources/uninstall.sh"'
        ),
        printed(`6529 AI: stopped the service and removed /Users/ec2-user/Library/LaunchAgents/io.6529.ai.plist
6529 AI: kept the data folder /Users/ec2-user/Library/Application Support/6529-ai
6529 AI: now drag 6529 AI from Applications to the Trash`),
        p(t(locale, "ai.use.uninstall.paragraph1", { code1: "`--data`" })),
        h3("uninstall-windows", "Windows"),
        p(
          t(locale, "ai.use.uninstall.paragraph2", {
            screen1: "**6529 AI**",
            screen2: "**Uninstall**",
            screen3: "**No**",
          })
        ),
        image("28-win-uninstall-ask", t(locale, "ai.use.uninstall.alt1")),
        image("29-win-uninstall-data", t(locale, "ai.use.uninstall.alt2")),
        image("29b-win-uninstall-done", t(locale, "ai.use.uninstall.alt3")),
        h3("uninstall-linux", "Linux"),
        p(t(locale, "ai.use.uninstall.paragraph3", { code1: "`apt remove`" })),
        command("Terminal", "sudo apt remove 6529-ai-cuda"),
        printed(`The following packages will be REMOVED:
  6529-ai-cuda
0 upgraded, 0 newly installed, 1 to remove and 6 not upgraded.
After this operation, 1719 MB disk space will be freed.
Do you want to continue? [Y/n] Y
(Reading database ... 165219 files and directories currently installed.)
Removing 6529-ai-cuda (<deb-version>) ...`),
        p(t(locale, "ai.use.uninstall.paragraph4", { code1: "`apt purge`" })),
        command("Terminal", "sudo apt purge 6529-ai-cuda"),
        printed(`The following packages will be REMOVED:
  6529-ai-cuda*
0 upgraded, 0 newly installed, 1 to remove and 6 not upgraded.
After this operation, 0 B of additional disk space will be used.
Do you want to continue? [Y/n] Y
(Reading database ... 165176 files and directories currently installed.)
Purging configuration files for 6529-ai-cuda (<deb-version>) ...`),
        p(
          t(locale, "ai.use.uninstall.paragraph5", {
            code1: "`6529-ai`",
            code2: "`.deb`",
            code3: "`sudo apt autoremove`",
          })
        ),
      ],
    },
  ];
}
export const AI_USE_END = getAiUseEnd(DEFAULT_LOCALE);
