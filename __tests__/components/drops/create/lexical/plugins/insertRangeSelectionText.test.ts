import { insertRangeSelectionText } from "@/components/drops/create/lexical/plugins/insertRangeSelectionText";

it.each<[string, (string | null)[]]>([
  ["", []],
  ["plain text", ["plain text"]],
  ["\n", [null]],
  ["before\r\nafter", ["before", null, "after"]],
  ["a\r\n\nb\n", ["a", null, null, "b", null]],
  ["\n\nlast", [null, null, "last"]],
  ["\t", ["\t"]],
  ["\t\t", ["\t", "\t"]],
  ["a\tb", ["a", "\t", "b"]],
  ["a\rb", ["a\rb"]],
  ["a\t\nb", ["a", "\t", null, "b"]],
  ["naïve\t你好\r\n🖼️", ["naïve", "\t", "你好", null, "🖼️"]],
])("preserves text and paragraph order for %j", (text, expected) => {
  const operations: (string | null)[] = [];
  insertRangeSelectionText(
    {
      insertParagraph: () => {
        operations.push(null);
        return null;
      },
      insertText: (part) => {
        operations.push(part);
      },
    },
    text
  );
  expect(operations).toEqual(expected);
});
