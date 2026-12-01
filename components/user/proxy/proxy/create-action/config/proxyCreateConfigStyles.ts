const PROXY_CREATE_CONFIG_DIVIDER =
  "tw-relative before:tw-pointer-events-none before:tw-absolute before:tw-inset-x-4 before:tw-top-0 before:tw-h-px before:tw-bg-white/[0.06] before:tw-content-['']";

export const PROXY_CREATE_CONFIG_ROW = `${PROXY_CREATE_CONFIG_DIVIDER} tw-flex tw-items-center tw-justify-between tw-gap-4 tw-px-4`;

export const PROXY_CREATE_CONFIG_BUTTONS =
  "tw-grid tw-grid-cols-2 tw-gap-3 tw-px-4 tw-pb-4 tw-pt-4 group-data-[sheet]/proxy-config:tw-pb-0 lg:tw-flex lg:tw-justify-end lg:tw-gap-2 lg:tw-pt-1";

export const PROXY_CREATE_CONFIG_BUTTONS_WITH_DIVIDER = `${PROXY_CREATE_CONFIG_DIVIDER} ${PROXY_CREATE_CONFIG_BUTTONS}`;

export const PROXY_CREATE_CONFIG_BUTTON = "max-lg:tw-h-11 lg:tw-w-auto";
