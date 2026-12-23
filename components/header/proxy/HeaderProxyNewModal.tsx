"use client";
import { t, tRich } from "@/i18n/messages";
import { useBrowserLocale } from "@/hooks/useBrowserLocale";
import "@/i18n/namespaces/profile-proxy";

import { DROPDOWN_CHECKMARK_CLASSES } from "@/components/utils/select/dropdown/dropdownTriggerStyles";
import type { ApiIdentity } from "@/generated/models/ApiIdentity";
import type { ApiProfileMin } from "@/generated/models/ApiProfileMin";
import { useRef, useState } from "react";
import { useClickAway, useKeyPressEvent } from "react-use";
import { getScaledImageUri, ImageScale } from "@/helpers/image.helpers";

export default function HeaderProxyNewModal({
  connectedProfile,
  proxyGrantor,
  onClose,
}: {
  readonly connectedProfile: ApiIdentity;
  readonly proxyGrantor: ApiProfileMin;
  readonly onClose: (setAsDontShowAgain: boolean) => void;
}) {
  const locale = useBrowserLocale();

  const [dontShowAgain, setDontShowAgain] = useState<boolean>(false);
  const modalRef = useRef<HTMLDivElement>(null);
  useClickAway(modalRef, () => onClose(dontShowAgain));
  useKeyPressEvent("Escape", () => onClose(dontShowAgain));

  return (
    <div className="tw-relative tw-z-10 tw-cursor-default">
      <div className="tw-fixed tw-inset-0 tw-bg-gray-600 tw-bg-opacity-50"></div>
      <div className="tw-fixed tw-inset-0 tw-z-10 tw-overflow-y-auto">
        <div className="tw-flex tw-min-h-full tw-items-end tw-justify-center tw-p-4 tw-text-center sm:tw-items-center sm:tw-p-0">
          <div
            ref={modalRef}
            className="tw-relative tw-w-full tw-transform tw-overflow-hidden tw-rounded-xl tw-bg-iron-950 tw-p-6 tw-text-left tw-shadow-xl tw-transition-all tw-duration-500 sm:tw-w-full sm:tw-max-w-xl"
          >
            <div className="tw-flex tw-justify-between">
              <div className="tw-max-w-xl sm:tw-flex sm:tw-space-x-4">
                <div>
                  <span className="tw-relative tw-inline-flex tw-h-12 tw-w-12 tw-items-center tw-justify-center tw-rounded-full tw-bg-green/20">
                    <svg
                      className="tw-h-6 tw-w-6 tw-flex-shrink-0 tw-text-green tw-transition tw-duration-300 tw-ease-out"
                      width="24"
                      height="24"
                      viewBox="0 0 24 24"
                      fill="none"
                      xmlns="http://www.w3.org/2000/svg"
                    >
                      <path
                        d="M7.5 12L10.5 15L16.5 9M22 12C22 17.5228 17.5228 22 12 22C6.47715 22 2 17.5228 2 12C2 6.47715 6.47715 2 12 2C17.5228 2 22 6.47715 22 12Z"
                        stroke="currentColor"
                        strokeWidth="2"
                        strokeLinecap="round"
                        strokeLinejoin="round"
                      />
                    </svg>
                    <div className="tw-absolute">
                      <svg
                        width="336"
                        height="336"
                        viewBox="0 0 336 336"
                        fill="none"
                        aria-hidden="true"
                        xmlns="http://www.w3.org/2000/svg"
                      >
                        <mask
                          id="mask0_8902_8329"
                          style={{ maskType: "alpha" }}
                          maskUnits="userSpaceOnUse"
                          x="0"
                          y="0"
                          width="336"
                          height="336"
                        >
                          <rect
                            width="336"
                            height="336"
                            fill="url(#paint0_radial_8902_8329)"
                          />
                        </mask>
                        <g mask="url(#mask0_8902_8329)">
                          <circle cx="168" cy="168" r="47.5" stroke="#1F242F" />
                          <circle cx="168" cy="168" r="47.5" stroke="#1F242F" />
                          <circle cx="168" cy="168" r="71.5" stroke="#1F242F" />
                          <circle cx="168" cy="168" r="95.5" stroke="#1F242F" />
                          <circle
                            cx="168"
                            cy="168"
                            r="119.5"
                            stroke="#1F242F"
                          />
                          <circle
                            cx="168"
                            cy="168"
                            r="143.5"
                            stroke="#1F242F"
                          />
                          <circle
                            cx="168"
                            cy="168"
                            r="167.5"
                            stroke="#1F242F"
                          />
                        </g>
                        <defs>
                          <radialGradient
                            id="paint0_radial_8902_8329"
                            cx="0"
                            cy="0"
                            r="1"
                            gradientUnits="userSpaceOnUse"
                            gradientTransform="translate(168 168) rotate(90) scale(168 168)"
                          >
                            <stop />
                            <stop offset="1" stopOpacity="0" />
                          </radialGradient>
                        </defs>
                      </svg>
                    </div>
                  </span>
                </div>
                <div className="tw-relative tw-mt-3 tw-flex tw-flex-col sm:tw-mt-0 sm:tw-max-w-sm">
                  <p className="tw-mb-0 tw-text-lg tw-font-medium tw-text-iron-50">
                    {t(locale, "profileProxy.congratulationsMessage")}
                  </p>
                  <p className="tw-mb-0 tw-mt-1 tw-text-base tw-text-iron-400">
                    {tRich(locale, "interface.proxySwitchHint", {
                      location: (
                        <span
                          key="location"
                          className="tw-font-medium tw-text-iron-50"
                        >
                          {t(locale, "profileProxy.profileNameMenuHint")}
                        </span>
                      ),
                    })}
                  </p>
                </div>
              </div>
              <div className="tw-absolute tw-right-4 tw-top-4 tw-flex tw-items-center tw-justify-between">
                <button
                  type="button"
                  aria-label={t(locale, "profileProxy.closeAction")}
                  title={t(locale, "profileProxy.closeAction")}
                  onClick={() => onClose(dontShowAgain)}
                  className="tw-flex tw-items-center tw-justify-center tw-rounded-lg tw-border-0 tw-bg-iron-950 tw-p-2.5 tw-text-iron-400 tw-transition tw-duration-300 tw-ease-out hover:tw-text-iron-50 focus:tw-outline-none focus-visible:tw-ring-2 focus-visible:tw-ring-primary-400"
                >
                  <svg
                    className="tw-h-6 tw-w-6"
                    aria-hidden="true"
                    fill="none"
                    viewBox="0 0 24 24"
                    strokeWidth="1.5"
                    stroke="currentColor"
                  >
                    <path
                      strokeLinecap="round"
                      strokeLinejoin="round"
                      d="M6 18L18 6M6 6l12 12"
                    />
                  </svg>
                </button>
              </div>
            </div>
            <div className="tw-relative tw-mt-6">
              <div className="tw-flex tw-justify-center tw-rounded-lg tw-bg-iron-700 tw-p-8">
                <div>
                  <div className="tw-relative tw-inline-flex tw-rounded-lg tw-shadow-sm">
                    <div className="tw-relative tw-inline-flex tw-h-11 tw-items-center tw-gap-x-3 tw-rounded-s-lg tw-border-0 tw-bg-iron-800 tw-px-3.5 tw-text-base tw-font-semibold tw-text-white tw-ring-1 tw-ring-white/10">
                      {connectedProfile.pfp ? (
                        <img
                          src={getScaledImageUri(
                            connectedProfile.pfp,
                            ImageScale.W_AUTO_H_50
                          )}
                          alt={t(locale, "profileProxy.profilePicture")}
                          className="tw-h-7 tw-w-7 tw-flex-none tw-flex-shrink-0 tw-rounded-lg tw-bg-iron-700"
                        />
                      ) : (
                        <div className="tw-h-7 tw-w-7 tw-flex-none tw-flex-shrink-0 tw-rounded-lg tw-bg-iron-700 tw-transition tw-duration-300 tw-ease-out group-hover:tw-bg-iron-600"></div>
                      )}
                      <div className="tw-flex tw-items-center tw-gap-x-2">
                        <span>{connectedProfile.handle}</span>
                      </div>
                    </div>
                    <div className="tw-relative tw-flex tw-h-11 tw-items-center tw-justify-center tw-rounded-lg tw-border-0 tw-bg-iron-800 tw-px-2.5 tw-text-iron-50 tw-shadow-sm tw-ring-2 tw-ring-primary-400 tw-ring-offset-4 tw-ring-offset-iron-700">
                      <svg
                        className="tw-h-5 tw-w-5 tw-flex-shrink-0"
                        width="24"
                        height="24"
                        viewBox="0 0 24 24"
                        fill="none"
                        xmlns="http://www.w3.org/2000/svg"
                      >
                        <path
                          d="M6 9L12 15L18 9"
                          stroke="currentColor"
                          strokeWidth="2"
                          strokeLinecap="round"
                          strokeLinejoin="round"
                        />
                      </svg>
                    </div>
                  </div>
                  <div className="tw-mt-1.5 tw-w-72 tw-rounded-lg tw-bg-iron-800 tw-shadow-xl tw-ring-1 tw-ring-black tw-ring-opacity-5">
                    <div className="tw-mt-1 tw-w-full tw-overflow-hidden tw-rounded-md tw-bg-iron-800 tw-shadow-2xl tw-ring-1 tw-ring-white/10">
                      <div className="tw-flow-root tw-overflow-y-auto tw-overflow-x-hidden tw-py-2">
                        <div
                          role="list"
                          className="tw-flex tw-flex-col tw-gap-y-2 tw-divide-x-0 tw-divide-y tw-divide-solid tw-divide-iron-700"
                        >
                          <div className="tw-mx-0 tw-flex tw-flex-col tw-gap-y-2 tw-px-2">
                            <div className="tw-h-full">
                              <div className="tw-group tw-relative tw-flex tw-h-full tw-w-full tw-items-center tw-gap-x-3 tw-rounded-lg tw-border-none tw-bg-iron-700 tw-px-3 tw-py-2.5 tw-text-left tw-text-white tw-transition tw-duration-300 tw-ease-out focus:tw-outline-none focus:tw-ring-1 focus:tw-ring-primary-400">
                                {connectedProfile?.pfp ? (
                                  <img
                                    src={getScaledImageUri(
                                      connectedProfile.pfp,
                                      ImageScale.W_AUTO_H_50
                                    )}
                                    alt={t(
                                      locale,
                                      "profileProxy.profilePicture"
                                    )}
                                    className="tw-h-6 tw-w-6 tw-flex-none tw-flex-shrink-0 tw-rounded-lg tw-bg-iron-800"
                                  />
                                ) : (
                                  <div className="tw-h-6 tw-w-6 tw-flex-none tw-flex-shrink-0 tw-rounded-lg tw-bg-iron-600 tw-transition tw-duration-300 tw-ease-out"></div>
                                )}
                                <div className="tw-flex tw-w-full tw-items-center tw-justify-between">
                                  <div className="tw-inline-flex tw-items-center tw-justify-between tw-truncate">
                                    <div className="tw-truncate tw-text-md tw-font-medium tw-text-white">
                                      {connectedProfile.handle}
                                    </div>
                                  </div>
                                  <div>
                                    <svg
                                      className={`tw-ml-2 tw-h-5 tw-w-5 tw-flex-shrink-0 ${DROPDOWN_CHECKMARK_CLASSES} tw-transition tw-duration-300 tw-ease-out`}
                                      viewBox="0 0 24 24"
                                      fill="none"
                                      aria-hidden="true"
                                      xmlns="http://www.w3.org/2000/svg"
                                    >
                                      <path
                                        d="M20 6L9 17L4 12"
                                        stroke="currentColor"
                                        strokeWidth="2"
                                        strokeLinecap="round"
                                        strokeLinejoin="round"
                                      />
                                    </svg>
                                  </div>
                                </div>
                              </div>
                            </div>
                            <div className="tw-h-full">
                              <div className="tw-group tw-relative tw-flex tw-h-full tw-w-full tw-items-center tw-gap-x-3 tw-rounded-lg tw-border-none tw-px-3 tw-py-2.5 tw-text-left tw-text-white tw-transition tw-duration-300 tw-ease-out focus:tw-outline-none focus:tw-ring-1 focus:tw-ring-primary-400">
                                {proxyGrantor.pfp ? (
                                  <img
                                    src={getScaledImageUri(
                                      proxyGrantor.pfp,
                                      ImageScale.W_AUTO_H_50
                                    )}
                                    alt={t(
                                      locale,
                                      "profileProxy.profilePicture"
                                    )}
                                    className="tw-h-6 tw-w-6 tw-flex-none tw-flex-shrink-0 tw-rounded-lg tw-bg-iron-800"
                                  />
                                ) : (
                                  <div className="tw-h-6 tw-w-6 tw-flex-none tw-flex-shrink-0 tw-rounded-lg tw-bg-iron-600 tw-transition tw-duration-300 tw-ease-out"></div>
                                )}
                                <div className="tw-flex tw-w-full tw-items-center tw-justify-between">
                                  <div className="tw-inline-flex tw-items-center tw-justify-between tw-truncate">
                                    <div className="tw-truncate tw-text-md tw-font-medium tw-text-white">
                                      {proxyGrantor.handle}
                                    </div>
                                    <span className="tw-pl-2 tw-pr-0.5 tw-text-sm tw-font-normal tw-italic tw-text-iron-400">
                                      {t(locale, "profileProxy.proxy")}
                                    </span>
                                  </div>
                                </div>
                              </div>
                            </div>
                          </div>
                          <div className="tw-h-full tw-px-2 tw-pt-2">
                            <div className="tw-relative tw-flex tw-h-full tw-w-full tw-items-center tw-gap-x-3 tw-rounded-lg tw-border-none tw-bg-transparent tw-px-3 tw-py-2.5 tw-text-left tw-text-md tw-font-medium tw-text-iron-300 focus:tw-outline-none">
                              <svg
                                className="tw-h-5 tw-w-5 tw-flex-shrink-0"
                                width="24"
                                height="24"
                                viewBox="0 0 24 24"
                                fill="none"
                                xmlns="http://www.w3.org/2000/svg"
                              >
                                <path
                                  d="M16 17L21 12M21 12L16 7M21 12H9M12 17C12 17.93 12 18.395 11.8978 18.7765C11.6204 19.8117 10.8117 20.6204 9.77646 20.8978C9.39496 21 8.92997 21 8 21H7.5C6.10218 21 5.40326 21 4.85195 20.7716C4.11687 20.4672 3.53284 19.8831 3.22836 19.1481C3 18.5967 3 17.8978 3 16.5V7.5C3 6.10217 3 5.40326 3.22836 4.85195C3.53284 4.11687 4.11687 3.53284 4.85195 3.22836C5.40326 3 6.10218 3 7.5 3H8C8.92997 3 9.39496 3 9.77646 3.10222C10.8117 3.37962 11.6204 4.18827 11.8978 5.22354C12 5.60504 12 6.07003 12 7"
                                  stroke="currentColor"
                                  strokeWidth="2"
                                  strokeLinecap="round"
                                  strokeLinejoin="round"
                                />
                              </svg>
                              <span>
                                {t(locale, "profileProxy.disconnect")}
                              </span>
                            </div>
                          </div>
                        </div>
                      </div>
                    </div>
                  </div>
                </div>
              </div>
            </div>
            <div className="tw-mt-6">
              <div className="tw-relative tw-flex tw-items-start">
                <div className="tw-flex tw-h-6 tw-items-center">
                  <input
                    type="checkbox"
                    id="dontShowAgain"
                    checked={dontShowAgain}
                    onChange={() => setDontShowAgain(!dontShowAgain)}
                    className="tw-form-checkbox tw-h-4 tw-w-4 tw-cursor-pointer tw-rounded tw-border-solid tw-border-gray-600 tw-bg-iron-800 tw-text-primary-500 focus:tw-ring-primary-500"
                  />
                </div>
                <div className="tw-ml-3 tw-text-sm tw-leading-6">
                  <label
                    htmlFor="dontShowAgain"
                    className="tw-cursor-pointer tw-font-medium tw-text-iron-300"
                  >
                    {t(locale, "profileProxy.dontShowAgain")}
                  </label>
                </div>
              </div>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
