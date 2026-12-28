import { CREATE_WAVE_FORM_STYLES } from "./createWaveFormStyles";

export default function CreateWaveStepHeader({
  title,
  titleId,
  description,
}: {
  readonly title: string;
  readonly titleId?: string;
  readonly description?: string;
}) {
  return (
    <header className="tw-space-y-1">
      <h2 id={titleId} className={CREATE_WAVE_FORM_STYLES.stepTitle}>
        {title}
      </h2>
      {description ? (
        <p className={CREATE_WAVE_FORM_STYLES.stepDescription}>{description}</p>
      ) : null}
    </header>
  );
}
