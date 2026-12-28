// Only explicit route languages are known during server rendering.
// The browser chooses a saved or negotiated preference after hydration.
// Keep this module free of catalog imports. Even a lazy require() retains
// the dictionary factory in the server bundle.
export const preferenceDictionaries = {};
