import { DEFAULT_LOCALE, type MessageLocale } from "@/i18n/locales";
import { t } from "@/i18n/messages";
import "@/i18n/namespaces/ai-download";
import { command, h3, image, p, printed } from "./blocks";
import type { AiUseSection } from "./types";

// Sections 11 and 12: the API and the command line.

export function getAiUseApi(locale: MessageLocale): readonly AiUseSection[] {
  return [
    {
      id: "use-the-api",
      title: t(locale, "ai.use.useTheApi.title1"),
      blocks: [
        p(
          t(locale, "ai.use.useTheApi.paragraph1", {
            code1: "`http://127.0.0.1:<port>/v1`",
          })
        ),
        command("Terminal", "export OPENAI_API_KEY='6529ai_...'"),
        h3("use-the-api-with-curl", t(locale, "ai.use.useTheApi.heading1")),
        p(t(locale, "ai.use.useTheApi.paragraph2")),
        command(
          "Terminal",
          'curl -s http://127.0.0.1:43188/v1/models -H "Authorization: Bearer $OPENAI_API_KEY" | jq'
        ),
        printed(`{
  "data": [
    {
      "capabilities": [
        "vision"
      ],
      "created": 1794870225,
      "id": "gemma-4-26b-a4b",
      "modality": "chat",
      "object": "model",
      "owned_by": "local",
      "state": "ready"
    }
  ],
  "object": "list"
}`),
        p(t(locale, "ai.use.useTheApi.paragraph3")),
        command(
          "Terminal",
          String.raw`curl -s http://127.0.0.1:43188/v1/chat/completions \
  -H "Authorization: Bearer $OPENAI_API_KEY" -H "Content-Type: application/json" \
  -d '{"model": "gemma-4-26b-a4b", "messages": [{"role": "user", "content": "What is the capital of Portugal? One word."}]}' \
  | jq '{answer: .choices[0].message.content, usage}'`
        ),
        printed(`{
  "answer": "Lisbon",
  "usage": {
    "completion_tokens": 60,
    "prompt_tokens": 26,
    "total_tokens": 86,
    "prompt_tokens_details": {
      "cached_tokens": 7
    }
  }
}`),
        p(
          t(locale, "ai.use.useTheApi.paragraph4", {
            code1: "`reasoning_content`",
            code2: "`timings`",
          })
        ),
        command("Terminal", "curl -s http://127.0.0.1:43188/v1/models | jq"),
        printed(`{
  "error": {
    "message": "send Authorization: Bearer <key>, or sign in: run 6529-ai-cli open, or open the link in run/login-url in the service's data folder",
    "type": "invalid_request_error",
    "code": "invalid_api_key"
  }
}`),
        p(t(locale, "ai.use.useTheApi.paragraph5")),
        command(
          "Terminal",
          String.raw`curl -s http://127.0.0.1:43188/v1/audio/transcriptions -H "Authorization: Bearer $OPENAI_API_KEY" \
  -F model=whisper-large-v3-turbo -F file=@speech-sample.wav | jq`
        ),
        printed(`{
  "text": "And so, my fellow Americans, ask not what your country can do for you, ask what you can do for your country."
}`),
        p(t(locale, "ai.use.useTheApi.paragraph6")),
        command(
          "Terminal",
          String.raw`curl -s http://127.0.0.1:43188/v1/images/generations \
  -H "Authorization: Bearer $OPENAI_API_KEY" -H "Content-Type: application/json" \
  -d '{"model": "z-image-turbo", "prompt": "A paper boat on a pond, photograph", "size": "1024x1024", "response_format": "b64_json"}' \
  | jq -r '.data[0].b64_json' | base64 -d > boat.png
file boat.png`
        ),
        printed(
          "boat.png: PNG image data, 1024 x 1024, 8-bit/color RGB, non-interlaced"
        ),
        h3(
          "use-the-api-with-openai-s-python-library",
          t(locale, "ai.use.useTheApi.heading2")
        ),
        p(
          t(locale, "ai.use.useTheApi.paragraph7", {
            code1: "`OPENAI_API_KEY`",
          })
        ),
        command(
          "Terminal",
          "python3 -m venv ~/venv && ~/venv/bin/pip install -q openai"
        ),
        p("`hello.py`:"),
        command(
          "Python",
          `from openai import OpenAI

client = OpenAI(base_url="http://127.0.0.1:43188/v1")

reply = client.chat.completions.create(
    model="gemma-4-26b-a4b",
    messages=[{"role": "user", "content": "Suggest three names for a bakery that sells bread made with old grains. One line each."}],
)
print(reply.choices[0].message.content)`
        ),
        command("Terminal", "~/venv/bin/python hello.py"),
        printed(`Heirloom Hearth
Ancestral Grain Co.
The Old Seed Bakery`),
        p(t(locale, "ai.use.useTheApi.paragraph9", { code1: "`stream.py`" })),
        command(
          "Python",
          `from openai import OpenAI

client = OpenAI(base_url="http://127.0.0.1:43188/v1")

stream = client.chat.completions.create(
    model="gemma-4-26b-a4b",
    messages=[{"role": "user", "content": "Write a haiku about a GPU."}],
    stream=True,
)
for chunk in stream:
    if chunk.choices and chunk.choices[0].delta.content:
        print(chunk.choices[0].delta.content, end="", flush=True)
print()`
        ),
        printed(`Silicon and math,
Painting worlds with light and code,
Frames dance on the screen.`),
        p(t(locale, "ai.use.useTheApi.paragraph10", { code1: "`media.py`" })),
        command(
          "Python",
          `import base64

from openai import OpenAI

client = OpenAI(base_url="http://127.0.0.1:43188/v1")

with open("speech-sample.wav", "rb") as audio:
    text = client.audio.transcriptions.create(model="whisper-large-v3-turbo", file=audio)
print("Heard:", text.text)

image = client.images.generate(
    model="z-image-turbo",
    prompt="A bowl of ramen on a wooden table, photograph",
    size="1024x1024",
    response_format="b64_json",
)
with open("ramen.png", "wb") as f:
    f.write(base64.b64decode(image.data[0].b64_json))
print("Saved ramen.png")`
        ),
        printed(`Heard: And so, my fellow Americans, ask not what your country can do for you, ask what you can do for your country.
Saved ramen.png`),
        image(
          "93b-api-python-image-output",
          t(locale, "ai.use.useTheApi.alt1")
        ),
        h3(
          "use-the-api-with-a-coding-tool",
          t(locale, "ai.use.useTheApi.heading3")
        ),
        p(
          t(locale, "ai.use.useTheApi.paragraph11", {
            link1: "[aider](https://aider.chat)",
            code2: "`prices.py`",
          })
        ),
        command(
          "Terminal",
          String.raw`python3 -m venv ~/aider-venv && ~/aider-venv/bin/pip install -q aider-chat
~/aider-venv/bin/aider --model openai/gemma-4-26b-a4b --openai-api-base http://127.0.0.1:43188/v1 \
  --no-show-model-warnings --no-check-update --analytics-disable --yes-always \
  --message "Add a function average(prices) that returns the mean, or 0 for an empty list." prices.py`
        ),
        p(t(locale, "ai.use.useTheApi.paragraph12")),
        printed(`Aider v0.86.2
Model: openai/gemma-4-26b-a4b with whole edit format
Git repo: .git with 1 files
Repo-map: using 1024 tokens, auto refresh
Added prices.py to the chat.
...
► ANSWER
I will add the average(prices) function to prices.py. This function will check if the list is empty to return
0, otherwise it will return the sum of the prices divided by the count.
prices.py

@@ -1,2 +1,5 @@
 def total(prices):
     return sum(prices)
+
+def average(prices):
+    if not prices:
+        return 0
+    return sum(prices) / len(prices)

Tokens: 747 sent, 838 received.
Applied edit to prices.py
Commit b9eede3 feat: add average function`),
        command(
          "Terminal",
          `cat prices.py
git log --oneline`
        ),
        printed(`def total(prices):
    return sum(prices)

def average(prices):
    if not prices:
        return 0
    return sum(prices) / len(prices)
b9eede3 (HEAD -> master) feat: add average function
22968b8 start`),
      ],
    },
    {
      id: "the-command-line",
      title: t(locale, "ai.use.theCommandLine.title1"),
      blocks: [
        p(
          t(locale, "ai.use.theCommandLine.paragraph1", {
            code1: "`6529-ai-cli`",
          })
        ),
        command(
          "Terminal",
          "sudo -u ai6529 6529-ai-cli --data /var/lib/6529-ai status"
        ),
        printed(`6529-ai <version>, local mode, pid 11658, up 0 h 56 min

MODEL                   MODALITY        ENGINE                STATE  RESTARTS  DETAIL
whisper-large-v3-turbo  speech-to-text  whisper-cpp           ready  0         -
z-image-turbo           image           stable-diffusion-cpp  ready  0         -`),
        p(
          t(locale, "ai.use.theCommandLine.paragraph2", {
            code1: "`registry serve NAME`",
            code2: "`registry serve NAME --off`",
            code3: "`keys create`",
            code4: "`keys list`",
            code5: "`keys revoke`",
            code6: "`6529-ai-cli --help`",
            code7:
              "`/Applications/6529 AI.app/Contents/Resources/6529-ai/bin/6529-ai-cli`",
            code8: "`C:\\Program Files\\6529 AI\\bin\\6529-ai-cli.exe`",
          })
        ),
      ],
    },
  ];
}
export const AI_USE_API = getAiUseApi(DEFAULT_LOCALE);
