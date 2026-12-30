import {
  getDropdownTriggerClasses,
  DROPDOWN_OPTION_ACTIVE_CLASSES,
  DROPDOWN_LISTBOX_FOCUS_CLASSES,
  DROPDOWN_CHEVRON_CLASSES,
  DROPDOWN_CHECKMARK_CLASSES,
} from "@/components/utils/select/dropdown/dropdownTriggerStyles";
import { useBrowserLocale } from "@/hooks/useBrowserLocale";
import useIsMobileLayoutViewport from "@/hooks/useIsMobileLayoutViewport";
import "@/i18n/namespaces/collect";
import { t } from "@/i18n/messages";
import { useId } from "react";
import {
  Description,
  Field,
  Listbox,
  ListboxButton,
  ListboxOption,
  ListboxOptions,
} from "@headlessui/react";
import { CheckIcon, ChevronDownIcon } from "@heroicons/react/24/outline";
import type {
  OfferPriceMethod,
  OfferPricingControls,
} from "./collect-offer-plan.types";
import CollectOrderExpiryPicker from "./CollectOrderExpiryPicker";
import CollectGoalDefinitionMobilePicker from "./CollectGoalDefinitionMobilePicker";

export const OFFER_INPUT_CLASS =
  "tw-min-h-11 tw-min-w-0 tw-w-full tw-rounded-lg tw-border tw-border-solid tw-border-white/10 tw-bg-iron-950 tw-px-3 tw-py-2 tw-text-sm tw-text-iron-100 focus-visible:tw-outline focus-visible:tw-outline-2 focus-visible:tw-outline-primary-400 disabled:tw-opacity-50";

const OFFER_METHODS = {
  manual: "collect.offerPlan.method.manual",
  match_bid: "collect.offerPlan.method.matchBid",
  improve_bid: "collect.offerPlan.method.improveBid",
  discount_ask: "collect.offerPlan.method.discountAsk",
  goal: "collect.offerPlan.method.goal",
} as const;

export default function OfferPlanPricing({
  value,
  disabled,
  error,
  onChange,
  blended = false,
}: {
  readonly value: OfferPricingControls;
  readonly disabled: boolean;
  readonly error?: string | undefined;
  readonly onChange: (value: OfferPricingControls) => void;
  readonly blended?: boolean;
}) {
  const locale = useBrowserLocale();
  const mobile = useIsMobileLayoutViewport();
  const id = useId();
  const pricingLabel = t(locale, "collect.offerPlan.pricing");
  const changeMethod = (method: OfferPriceMethod) =>
    onChange({ ...value, method });
  const pricingOptions = (Object.keys(OFFER_METHODS) as OfferPriceMethod[]).map(
    (method) => ({ id: method, label: t(locale, OFFER_METHODS[method]) })
  );
  const percentage =
    !blended &&
    (value.method === "improve_bid" || value.method === "discount_ask");
  return (
    <fieldset
      disabled={disabled}
      className="tw-m-0 tw-min-w-0 tw-space-y-3 tw-border-0 tw-p-0"
    >
      <legend className="tw-sr-only">{pricingLabel}</legend>
      <div className="tw-grid tw-grid-cols-1 tw-gap-4 sm:tw-grid-cols-2 lg:tw-grid-cols-3">
        {blended && (
          <fieldset className="tw-m-0 tw-min-w-0 tw-space-y-2 tw-border-0 tw-p-0">
            <legend className="tw-mb-2 tw-text-xs tw-text-iron-300">
              {t(locale, "collect.blend.approach")}
            </legend>
            <div className="tw-grid tw-grid-cols-3 tw-gap-1">
              {(["conservative", "base", "aggressive"] as const).map((tier) => (
                <label
                  key={tier}
                  className={`tw-relative tw-flex tw-min-h-11 tw-cursor-pointer tw-items-center tw-justify-center tw-rounded-md tw-border tw-border-solid tw-px-2 tw-py-2 tw-text-center tw-text-xs ${tier === (value.blendTier ?? "base") ? "tw-border-iron-500 tw-bg-iron-800 tw-text-white" : "tw-border-iron-700 tw-bg-iron-950 tw-text-iron-300"}`}
                >
                  <input
                    type="radio"
                    name={`${id}-tier`}
                    value={tier}
                    checked={tier === (value.blendTier ?? "base")}
                    disabled={disabled}
                    onChange={() => onChange({ ...value, blendTier: tier })}
                    className="tw-peer tw-sr-only"
                  />
                  <span
                    aria-hidden="true"
                    className="tw-pointer-events-none tw-absolute tw-inset-0 tw-rounded-md peer-focus-visible:tw-outline peer-focus-visible:tw-outline-2 peer-focus-visible:tw-outline-primary-400"
                  />
                  <span
                    aria-hidden="true"
                    className="tw-pointer-events-none tw-absolute tw-right-0.5 tw-top-0 tw-size-3"
                  >
                    {tier === (value.blendTier ?? "base") && (
                      <CheckIcon className="tw-size-3" />
                    )}
                  </span>
                  {t(locale, `collect.blend.tier.${tier}`)}
                </label>
              ))}
            </div>
          </fieldset>
        )}
        {!blended && mobile && (
          <CollectGoalDefinitionMobilePicker
            label={pricingLabel}
            placeholder={pricingLabel}
            locale={locale}
            value={value.method}
            definitions={pricingOptions}
            disabled={disabled}
            invalid={false}
            onChange={changeMethod}
          />
        )}
        {!blended && !mobile && (
          <Field className="tw-min-w-0 tw-space-y-2">
            <Listbox
              value={value.method}
              onChange={changeMethod}
              disabled={disabled}
            >
              <label
                htmlFor={`${id}-method`}
                className="tw-block tw-text-xs tw-text-iron-300"
              >
                {pricingLabel}
              </label>
              <ListboxButton
                id={`${id}-method`}
                aria-label={pricingLabel}
                onKeyDown={(event) => {
                  if (event.key === "Enter") {
                    event.preventDefault();
                    event.currentTarget.click();
                  }
                }}
                className={`${getDropdownTriggerClasses({ variant: "form", metrics: { minHeight: 44, x: 12, y: 8, text: "sm" } })} tw-flex tw-w-full tw-items-center tw-justify-between tw-gap-3 tw-text-left`}
              >
                <Description as="span" className="tw-min-w-0">
                  {t(locale, OFFER_METHODS[value.method])}
                </Description>
                <ChevronDownIcon
                  aria-hidden="true"
                  className={DROPDOWN_CHEVRON_CLASSES}
                />
              </ListboxButton>
              <ListboxOptions
                aria-label={pricingLabel}
                anchor="bottom start"
                className={`${DROPDOWN_LISTBOX_FOCUS_CLASSES} tailwind-scope tw-z-50 tw-w-[var(--button-width)] tw-overflow-auto tw-rounded-lg tw-bg-iron-900 tw-p-1 tw-text-sm tw-text-iron-100 tw-shadow-lg tw-ring-1 tw-ring-white/10 [--anchor-gap:0.5rem] focus:tw-outline-none`}
              >
                {pricingOptions.map(({ id: method, label }) => (
                  <ListboxOption
                    key={method}
                    value={method}
                    className={`tw-flex tw-min-h-11 tw-cursor-pointer tw-items-center tw-justify-between tw-gap-3 tw-rounded-md tw-px-3 tw-py-2 ${DROPDOWN_OPTION_ACTIVE_CLASSES}`}
                  >
                    {({ selected }) => (
                      <>
                        <span className="tw-min-w-0 tw-whitespace-normal">
                          {label}
                        </span>
                        {selected && (
                          <CheckIcon
                            aria-hidden="true"
                            className={`tw-size-4 tw-shrink-0 ${DROPDOWN_CHECKMARK_CLASSES}`}
                          />
                        )}
                      </>
                    )}
                  </ListboxOption>
                ))}
              </ListboxOptions>
            </Listbox>
          </Field>
        )}
        {percentage && (
          <label className="tw-space-y-2 tw-text-xs tw-text-iron-300">
            <span>
              {t(
                locale,
                value.method === "improve_bid"
                  ? "collect.offerPlan.improvement"
                  : "collect.offerPlan.discount"
              )}
            </span>
            <input
              value={value.percent}
              inputMode="decimal"
              autoComplete="off"
              maxLength={7}
              aria-invalid={Boolean(error)}
              aria-describedby={error ? `${id}-error` : undefined}
              className={OFFER_INPUT_CLASS}
              onChange={(event) =>
                onChange({ ...value, percent: event.target.value })
              }
            />
          </label>
        )}
        {(value.method === "goal" || blended) && (
          <label className="tw-space-y-2 tw-text-xs tw-text-iron-300">
            <span>
              {t(
                locale,
                blended
                  ? "collect.blend.offerBudget"
                  : "collect.offerPlan.budget"
              )}
            </span>
            <input
              value={value.budgetEth}
              inputMode="decimal"
              autoComplete="off"
              maxLength={41}
              aria-invalid={Boolean(error)}
              aria-describedby={error ? `${id}-error` : undefined}
              className={OFFER_INPUT_CLASS}
              onChange={(event) =>
                onChange({ ...value, budgetEth: event.target.value })
              }
            />
          </label>
        )}
        <CollectOrderExpiryPicker
          action="offer"
          value={value}
          disabled={disabled}
          label={t(locale, "collect.offerPlan.defaultExpiry")}
          onChange={(next) => onChange({ ...value, ...next })}
        />
      </div>
      <p className="tw-m-0 tw-text-xs tw-leading-relaxed tw-text-iron-400">
        {t(
          locale,
          blended
            ? `collect.blend.help.${value.blendTier ?? "base"}`
            : `collect.offerPlan.help.${value.method}`
        )}
      </p>
      {error && (
        <p
          id={`${id}-error`}
          role="alert"
          className="tw-m-0 tw-text-sm tw-text-error"
        >
          {error}
        </p>
      )}
    </fieldset>
  );
}
