"use client";

import "@/i18n/namespaces/profile-display";
import { useBrowserLocale } from "@/hooks/useBrowserLocale";
import { t } from "@/i18n/messages";
import type { ApiMemesLite } from "@/generated/models/ApiMemesLite";
import { AnimatePresence, LazyMotion, domAnimation, m } from "framer-motion";
import Image from "next/image";
import { useMemo, useRef, useState, type KeyboardEvent } from "react";
import { useClickAway } from "react-use";

export default function UserSettingsImgSelectMeme({
  memes,
  onMeme,
  compact = false,
}: {
  readonly memes: ApiMemesLite[];
  readonly onMeme: (meme: ApiMemesLite) => void;
  readonly compact?: boolean;
}) {
  const locale = useBrowserLocale();
  const [input, setInput] = useState<string>("");

  const filteredMemes = useMemo(() => {
    if (!input) {
      return memes;
    }
    return memes.filter((meme) =>
      `#${meme.id} ${meme.name ?? ""}`
        .toLowerCase()
        .includes(input.toLowerCase())
    );
  }, [input, memes]);

  const [isOpen, setIsOpen] = useState(false);
  const inputRef = useRef<HTMLInputElement>(null);
  const listRef = useRef<HTMLDivElement>(null);
  useClickAway(listRef, () => setIsOpen(false));

  const dismissResults = (event: KeyboardEvent<HTMLElement>) => {
    if (!isOpen || event.key !== "Escape" || event.nativeEvent.isComposing)
      return;
    event.preventDefault();
    event.stopPropagation();
    inputRef.current?.focus({ preventScroll: true });
    setIsOpen(false);
  };

  const setMemeAndCloseDropdown = (meme: ApiMemesLite) => {
    onMeme(meme);
    setIsOpen(false);
  };
  return (
    <div ref={listRef} className="tw-relative tw-max-w-full">
      <label
        htmlFor="search-meme"
        className={`tw-block tw-font-medium tw-leading-5 ${compact ? "tw-text-xs tw-text-iron-400" : "tw-text-sm tw-text-iron-200"}`}
      >
        {t(locale, "profileDisplay.controls.selectMeme")}
      </label>
      <div className="tw-group tw-relative tw-mt-2">
        <input
          id="search-meme"
          type="text"
          name="search-meme"
          value={input}
          ref={inputRef}
          onKeyDown={dismissResults}
          onClick={() => setIsOpen(true)}
          onChange={(e) => {
            setInput(e.target.value);
            setIsOpen(true);
          }}
          onFocus={() => setIsOpen(true)}
          aria-controls={isOpen ? "meme-search-results" : undefined}
          autoComplete="off"
          placeholder={t(locale, "common.search")}
          className={`tw-block tw-min-h-11 tw-w-full tw-appearance-none tw-rounded-lg tw-border-0 tw-py-3 tw-pe-4 tw-ps-11 tw-text-start tw-text-base tw-font-normal tw-text-iron-50 tw-caret-primary-400 tw-ring-1 tw-ring-inset tw-transition-colors tw-duration-150 tw-ease-out placeholder:tw-text-iron-500 hover:tw-ring-white/15 focus:tw-outline-none focus:tw-ring-2 focus:tw-ring-inset focus:tw-ring-primary-400 motion-reduce:tw-transition-none sm:tw-leading-6 ${compact ? "tw-bg-white/[0.025] tw-ring-white/[0.08]" : "tw-bg-iron-900 tw-shadow-inner tw-ring-white/10"}`}
        />
        <div className="tw-pointer-events-none tw-absolute tw-inset-y-0 tw-start-3.5 tw-flex tw-items-center">
          <svg
            className="tw-h-5 tw-w-5 tw-text-iron-400 tw-transition-colors tw-duration-200 group-focus-within:tw-text-primary-300"
            viewBox="0 0 24 24"
            aria-hidden="true"
            fill="none"
            xmlns="http://www.w3.org/2000/svg"
          >
            <path
              d="M21 21L16.65 16.65M19 11C19 15.4183 15.4183 19 11 19C6.58172 19 3 15.4183 3 11C3 6.58172 6.58172 3 11 3C15.4183 3 19 6.58172 19 11Z"
              stroke="currentColor"
              strokeWidth="2"
              strokeLinecap="round"
              strokeLinejoin="round"
            />
          </svg>
        </div>
      </div>
      <LazyMotion features={domAnimation}>
        <div className="tw-contents" inert={!isOpen}>
          <AnimatePresence mode="wait" initial={false}>
            {isOpen && (
              <m.div
                className="tw-absolute tw-end-0 tw-z-30 tw-mt-2 tw-w-full tw-overflow-hidden tw-rounded-lg tw-border tw-border-solid tw-border-white/10 tw-bg-iron-950 tw-shadow-2xl tw-shadow-black/50"
                initial={{ opacity: 0, y: -8 }}
                animate={{ opacity: 1, y: 0 }}
                exit={{ opacity: 0, y: -8 }}
                transition={{ duration: 0.2 }}
              >
                <div className="tw-max-h-[calc(20rem_-_5vh)] tw-overflow-y-auto tw-overflow-x-hidden tw-p-1.5">
                  <output className="tw-block tw-p-2 tw-text-sm tw-text-iron-300 empty:tw-sr-only">
                    {memes.length > 0 && filteredMemes.length === 0
                      ? t(locale, "common.noResults")
                      : null}
                  </output>
                  <ul
                    id="meme-search-results"
                    aria-label={t(locale, "profileDisplay.controls.selectMeme")}
                    className="tw-m-0 tw-flex tw-list-none tw-flex-col tw-p-0"
                  >
                    {filteredMemes.map((meme) => {
                      const imageUrl =
                        meme.thumbnail ?? meme.image ?? meme.scaled;

                      return (
                        <li key={meme.id}>
                          <button
                            type="button"
                            onKeyDown={dismissResults}
                            onClick={(event) => {
                              if (event.detail === 0)
                                inputRef.current?.focus({
                                  preventScroll: true,
                                });
                              setMemeAndCloseDropdown(meme);
                            }}
                            className="tw-flex tw-w-full tw-cursor-pointer tw-select-none tw-items-center tw-rounded-lg tw-border-0 tw-bg-transparent tw-p-2 tw-text-start tw-transition-colors tw-duration-150 focus:tw-outline-none focus-visible:tw-bg-iron-800 focus-visible:tw-ring-2 focus-visible:tw-ring-inset focus-visible:tw-ring-primary-400 desktop-hover:hover:tw-bg-iron-800"
                          >
                            <span className="tw-relative tw-size-7 tw-flex-shrink-0 tw-overflow-hidden tw-rounded-full tw-bg-iron-800">
                              {imageUrl && (
                                <Image
                                  src={imageUrl}
                                  alt=""
                                  fill
                                  sizes="28px"
                                  unoptimized
                                  className="tw-object-cover"
                                />
                              )}
                            </span>
                            <span className="tw-ms-2.5 tw-min-w-0 tw-text-sm tw-font-medium tw-text-iron-100 [overflow-wrap:anywhere]">
                              {`#${meme.id} ${meme.name ?? ""}`}
                            </span>
                          </button>
                        </li>
                      );
                    })}
                  </ul>
                </div>
              </m.div>
            )}
          </AnimatePresence>
        </div>
      </LazyMotion>
    </div>
  );
}
