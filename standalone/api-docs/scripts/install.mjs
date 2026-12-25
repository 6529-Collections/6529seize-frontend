import { installDocsDependencies } from "./pnpm.mjs";

// `--update-lockfile` is for reviewed dependency changes in package.json.
// Without it the install is frozen, like `6529 ci`.
installDocsDependencies({
  frozen: !process.argv.includes("--update-lockfile"),
});
