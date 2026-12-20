import type { BaseLayoutProps } from "fumadocs-ui/layouts/shared";
import { DocsLabel } from "@/components/docs-label";
import { withBasePath } from "@/lib/base-path";

export function baseOptions(): BaseLayoutProps {
  return {
    nav: {
      title: (
        <span className="flex items-center gap-2.5">
          {/* A plain image: next/image needs an optimizer a static export lacks. */}
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img
            src={withBasePath("/6529.svg")}
            alt="6529"
            width={28}
            height={28}
            className="size-7 shrink-0"
          />
          <span className="font-semibold tracking-tight [overflow-wrap:anywhere]">
            <DocsLabel name="apiDocs.title" />
          </span>
        </span>
      ),
      url: "/",
    },
    themeSwitch: { enabled: false },
    links: [
      {
        text: <DocsLabel name="apiDocs.reference" />,
        url: "https://api.6529.io/docs/",
        external: true,
      },
      {
        text: "openapi.yaml",
        url: "https://api.6529.io/openapi.yaml",
        external: true,
      },
      {
        text: "openapi.json",
        url: "https://api.6529.io/openapi.json",
        external: true,
      },
    ],
  };
}
