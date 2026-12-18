import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import type { ApiDrop } from "@/generated/models/ApiDrop";
import MemeDropTraits from "@/components/memes/drops/MemeDropTraits";

jest.mock("@/components/memes/drops/MemeDropTrait", () => (props: any) => (
  <div
    data-testid="trait"
    data-label={props.label}
    data-value={props.value}
  ></div>
));

describe("MemeDropTraits", () => {
  const drop = {
    metadata: [
      { data_key: "artist", data_value: "bob" },
      { data_key: "memeName", data_value: "cool" },
      { data_key: "other", data_value: "val" },
    ],
  } as any;

  it("keeps the proposal frame out of the preview and expanded traits", async () => {
    const user = userEvent.setup();
    const frame = {
      data_key: "proposal_frame",
      data_value: JSON.stringify({
        version: 1,
        layout: "portrait",
        media_url: "https://example.invalid/art.png",
        mime_type: "image/png",
        preview_image: "",
      }),
    };
    const metadata = [
      { data_key: "title", data_value: "Title" },
      frame,
      { data_key: "memeName", data_value: "Name" },
      { data_key: "artist", data_value: "Artist" },
    ];
    render(<MemeDropTraits drop={{ metadata } as ApiDrop} />);
    const values = () =>
      screen.getAllByTestId("trait").map((trait) => trait.dataset["value"]);
    expect(values()).toEqual(["Artist", "Name"]);
    await user.click(screen.getByRole("button", { name: "Show all" }));
    expect(values()).toEqual(["Artist", "Name", "Title"]);
    expect(metadata[1]).toBe(frame);
  });

  it("does not count even a malformed frame toward Show all", () => {
    const metadata = [
      { data_key: "proposal_frame", data_value: "broken" },
      { data_key: "artist", data_value: "Artist" },
      { data_key: "memeName", data_value: "Name" },
    ];
    render(<MemeDropTraits drop={{ metadata } as ApiDrop} />);
    expect(screen.getAllByTestId("trait")).toHaveLength(2);
    expect(screen.queryByText("Show all")).not.toBeInTheDocument();
  });

  it("toggles showing all traits", async () => {
    const user = userEvent.setup();
    render(<MemeDropTraits drop={drop} />);
    expect(screen.getAllByTestId("trait")).toHaveLength(2);
    const btn = screen.getByRole("button");
    await user.click(btn);
    expect(screen.getAllByTestId("trait")).toHaveLength(3);
    expect(screen.getByText("Show less")).toBeInTheDocument();
    await user.click(screen.getByText("Show less"));
    expect(screen.getAllByTestId("trait")).toHaveLength(2);
  });

  it("does not render the show all control when there are no traits", () => {
    const { container } = render(
      <MemeDropTraits drop={{ metadata: [] } as any} />
    );

    expect(container).toBeEmptyDOMElement();
    expect(screen.queryByText("Show all")).not.toBeInTheDocument();
  });

  it("does not render the show all control when all traits are visible", () => {
    render(
      <MemeDropTraits
        drop={
          {
            metadata: [
              { data_key: "artist", data_value: "bob" },
              { data_key: "memeName", data_value: "cool" },
            ],
          } as any
        }
      />
    );

    expect(screen.getAllByTestId("trait")).toHaveLength(2);
    expect(screen.queryByText("Show all")).not.toBeInTheDocument();
  });
});
