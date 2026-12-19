interface CommonSwitchProps {
  readonly label: string;
  readonly isOn: boolean;
  readonly setIsOn: (isOn: boolean) => void;
}

export default function CommonSwitch({
  label,
  isOn,
  setIsOn,
}: CommonSwitchProps): React.JSX.Element {
  const onBackground = "tw-bg-primary-500";
  const offBackground = "tw-bg-iron-700";
  const toggleOnPosition = "tw-translate-x-5";
  const toggleOffPosition = "tw-translate-x-0";

  const backGroundColor = isOn ? onBackground : offBackground;
  const togglePosition = isOn ? toggleOnPosition : toggleOffPosition;

  return (
    <label className="tw-flex tw-cursor-pointer tw-items-center">
      <button
        onClick={() => setIsOn(!isOn)}
        type="button"
        className={`${backGroundColor} tw-relative tw-flex tw-h-6 tw-w-11 tw-flex-shrink-0 tw-cursor-pointer tw-items-center tw-rounded-full tw-border-2 tw-border-transparent tw-p-0 tw-transition-colors tw-duration-200 tw-ease-in-out focus-visible:tw-outline focus-visible:tw-outline-2 focus-visible:tw-outline-offset-2 focus-visible:tw-outline-primary-300 motion-reduce:tw-transition-none`}
        role="switch"
        aria-checked={isOn}
      >
        <span
          aria-hidden="true"
          className={`${togglePosition} tw-pointer-events-none tw-inline-block tw-h-5 tw-w-5 tw-rounded-full tw-bg-iron-50 tw-shadow tw-ring-0 tw-transition tw-duration-200 tw-ease-in-out motion-reduce:tw-transition-none`}
        ></span>
      </button>
      <span className="tw-ml-3 tw-text-sm tw-font-medium tw-text-iron-300">
        {label}
      </span>
    </label>
  );
}
