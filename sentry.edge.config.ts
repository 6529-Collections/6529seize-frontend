// This file configures the initialization of Sentry for edge features
// (middleware, edge routes, and so on).
// The config you add here will be used whenever one of the edge features is loaded.
// Note that this config is unrelated to the Vercel Edge Runtime and is also required when running locally.
// https://docs.sentry.io/platforms/javascript/guides/nextjs/

import { publicEnv } from "@/config/env";
import { internalSentryOptions } from "@/config/sentryIngest";
import {
  filterMalformedNextActionProbeErrors,
  filterServerActionProbeErrors,
  filterTunnelRouteErrors,
  filterWebStreamsProbeErrors,
  tagSecurityProbes,
} from "@/config/sentryProbes";
import {
  sanitizeSentryBreadcrumb,
  sanitizeSentryEvent,
} from "@/utils/sentry-sanitizer";
import * as Sentry from "@sentry/nextjs";

const dsn = publicEnv.SENTRY_DSN;

Sentry.init({
  ...(dsn && { dsn }),
  enabled: Boolean(dsn),
  ...internalSentryOptions(dsn, publicEnv.BASE_ENDPOINT),
  // The build no longer injects a release (next.config.ts); use VERSION.
  release: publicEnv.VERSION,

  // Error capture only; browser performance remains in client Sentry and RUM.
  enableLogs: false,

  // Default to NOT sending PII unless explicitly reviewed and required.
  // https://docs.sentry.io/platforms/javascript/guides/nextjs/configuration/options/#sendDefaultPii
  sendDefaultPii: false,

  beforeBreadcrumb(breadcrumb) {
    return sanitizeSentryBreadcrumb(breadcrumb);
  },

  // ------------------------------------------------------------
  // Handle obvious bot / exploit probes more gently (edge)
  // ------------------------------------------------------------
  beforeSend(event: Sentry.ErrorEvent, hint: Sentry.EventHint) {
    const tunnelFiltered = filterTunnelRouteErrors(event, hint);
    if (tunnelFiltered === null) {
      return null;
    }

    const tagged = tagSecurityProbes(tunnelFiltered);
    const actionFiltered = filterServerActionProbeErrors(tagged);
    if (actionFiltered === null) {
      return null;
    }

    const malformedNextActionFiltered =
      filterMalformedNextActionProbeErrors(actionFiltered);
    if (malformedNextActionFiltered === null) {
      return null;
    }

    const webStreamsFiltered = filterWebStreamsProbeErrors(
      malformedNextActionFiltered
    );
    if (webStreamsFiltered === null) {
      return null;
    }

    return sanitizeSentryEvent(webStreamsFiltered);
  },

  beforeSendTransaction(event) {
    return sanitizeSentryEvent(tagSecurityProbes(event as any) as any);
  },
});
