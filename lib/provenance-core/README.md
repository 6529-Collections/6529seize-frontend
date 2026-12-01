# provenance-core (copied)

A copy of `@6529-collections/provenance-core` from
[6529-Collections/6529-provenance-app](https://github.com/6529-Collections/6529-provenance-app), at
the commit in `SOURCE.json`. It reads `ProvenanceRegistry` contracts, checks content against their
hashes, and builds the owner Safe's governance SafeTxs.

**Do not edit these files.** Change the package in its own repository, then copy it again:

```bash
node ops/scripts/sync-provenance-core.mjs --repo ../6529-provenance-app --commit <sha>   --exports iiif,lido,linked-art,premis
```

One local change waits for the package: `client.ts` passes `ccipRead: false` to
`createPublicClient`, because the governance console runs it in the browser, outside the guarded
server factory (`lib/ethereum/serverPublicClient.ts`). `__tests__/lib/ethereum/serverPublicClient.test.ts`
fails if a copy drops it, so make the same change in the package before the next copy.

The copy is temporary. This repository's package policy refuses `link:` and `file:` dependencies,
and the package is not on npm yet. Once it is published, delete this directory, depend on
`@6529-collections/provenance-core`, and point the imports at the package. The on-chain Museum
preview's `lib/museum/onchain/` switches to the same package at the same time.

Copying changes two things: relative imports lose their `.js` suffix, and each TypeScript file gets
a header naming the source commit. The main entry point is always copied. Files that only the
package's optional entry points use are left out unless `--exports` names those entry points; this
copy includes all four (IIIF, LIDO, Linked Art and PREMIS), which the Museum's "In museum
standards" section uses (`components/museum/catalogue/standards/`). `SOURCE.json` lists the
optional entry points copied and any files left out. Import an optional entry point by its file,
such as `@/lib/provenance-core/linkedArt`, and only with a dynamic `import()` in the browser, so
pages do not carry it. `__tests__/lib/provenance-core/vectors.test.ts` runs the package's shared
vectors against this copy.
