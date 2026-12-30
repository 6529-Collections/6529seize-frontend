import { render } from "@testing-library/react";
import { handleText } from "@/components/chain-identity/HandleGuidance";

it.each(["ar", "fa-IR", "he-IL", "ur-PK"])(
  "isolates the prefix and example without changing copied text in %s",
  (locale) => {
    for (const name of ["T-", "T-riverboat"]) {
      const line = `اسم ${name} جديد`;
      const { container } = render(<p>{handleText(locale, line)}</p>);
      expect(container.querySelector('bdi[dir="ltr"]')?.textContent).toBe(name);
      expect(container.textContent).toBe(line);
    }
  }
);
