"use client";

import { createOpenAPIPage } from "fumadocs-openapi/ui";

// Read-only reference: the request playground would need a proxy server,
// which a static export does not have.
export const APIPage = createOpenAPIPage({ playground: { enabled: false } });
