import type { ValidatorRelease } from "@/lib/validator-page/releaseFeed";
import {
  groupReleaseFiles,
  listReleaseFiles,
  shortCommit,
  type ValidatorInstallerKind,
} from "@/lib/validator-page/releaseFiles";
import ValidatorFilesView from "./ValidatorFilesView";

export default function ValidatorAllFiles({
  release,
}: {
  readonly release: ValidatorRelease;
}) {
  const { installers, checksums } = groupReleaseFiles(release);
  const fileFor = (kind: ValidatorInstallerKind): string =>
    installers.find((installer) => installer.kind === kind)?.file.name ??
    "<file>";

  return (
    <ValidatorFilesView
      version={release.version}
      date={release.publishedAt.slice(0, 10)}
      commit={shortCommit(release.commit)}
      files={listReleaseFiles(release)}
      checksums={checksums !== null}
      commands={{
        mac: fileFor("macos"),
        windows: fileFor("windows"),
        linux: fileFor("deb-x64"),
      }}
    />
  );
}
