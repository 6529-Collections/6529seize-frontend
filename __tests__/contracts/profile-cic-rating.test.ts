import { readFileSync } from "node:fs";
import { resolve } from "node:path";
import { parse } from "yaml";

it("requires only the amount in the legacy CIC rating request", () => {
  const contract: unknown = parse(
    readFileSync(resolve(__dirname, "../../openapi.yaml"), "utf8")
  );
  const schema = "components.schemas.ApiChangeProfileCicRating";
  expect(contract).toHaveProperty(`${schema}.required`, ["amount"]);
  expect(contract).toHaveProperty(`${schema}.properties.amount.type`, "number");
});
