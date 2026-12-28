import { render, screen } from "@testing-library/react";

import { FocusSections } from "@/app/join/FocusSections";
import { AmbientArtifacts } from "@/app/join/JoinVisualArtifacts";

it("keeps the faded background illustration free of text and controls", () => {
  const { container } = render(<AmbientArtifacts />);

  expect(container.querySelector("svg")).toBeInTheDocument();
  expect(container.textContent).toBe("");
  expect(container.querySelector("a, button, [tabindex]")).toBeNull();
});

it("keeps the Waves explanation and link in the readable foreground", () => {
  render(
    <FocusSections
      links={{ profileHref: "/profile", subscriptionsHref: "/subscriptions" }}
      locale="en-US"
    />
  );

  expect(screen.getByText("Waves")).toBeVisible();
  expect(screen.getByText(/Waves are open spaces/)).toBeVisible();
  expect(screen.getByRole("link", { name: "Explore Waves" })).toHaveAttribute(
    "href",
    "/waves"
  );
});
