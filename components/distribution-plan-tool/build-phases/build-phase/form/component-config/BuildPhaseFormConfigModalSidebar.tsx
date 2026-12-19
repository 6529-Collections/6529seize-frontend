export interface BuildPhaseFormConfigModalSidebarOption {
  readonly label: string;
  readonly value: string;
}
export default function BuildPhaseFormConfigModalSidebar({
  label,
  options,
  selectedOption,
  setSelectedOption,
}: {
  label: string;
  options: BuildPhaseFormConfigModalSidebarOption[];
  selectedOption: string | null;
  setSelectedOption: (option: string) => void;
}) {
  const selectionActiveClasses =
    "tw-bg-iron-700/60 tw-text-white tw-underline tw-underline-offset-4";
  const selectionInactiveClasses =
    "tw-bg-transparent tw-text-iron-300 hover:tw-text-iron-100";

  return (
    <div
      role="group"
      aria-label={label}
      className="tw-w-full tw-rounded-t-lg tw-bg-[#212121] tw-px-6 tw-py-4 sm:tw-w-48 sm:tw-shrink-0 sm:tw-rounded-l-lg sm:tw-rounded-tr-none sm:tw-py-6"
    >
      <div className="tw-text-sm tw-font-medium tw-leading-6 tw-text-iron-100">
        {label}
      </div>
      <ul
        role="list"
        className="tw-mx-0 tw-mb-0 tw-mt-2 tw-list-none tw-space-y-1 tw-p-0"
      >
        {options.map((option) => {
          const isSelected = selectedOption === option.value;
          return (
            <li key={option.value}>
              <button
                type="button"
                aria-pressed={isSelected}
                onClick={() => setSelectedOption(option.value)}
                className={`tw-w-full tw-rounded-md tw-border-0 tw-px-3 tw-py-2 tw-text-left tw-text-sm tw-font-medium tw-leading-6 tw-transition-colors tw-duration-150 focus-visible:tw-outline focus-visible:tw-outline-2 focus-visible:tw-outline-offset-2 focus-visible:tw-outline-primary-300 motion-reduce:tw-transition-none ${isSelected ? selectionActiveClasses : selectionInactiveClasses}`}
              >
                {option.label}
              </button>
            </li>
          );
        })}
      </ul>
    </div>
  );
}
