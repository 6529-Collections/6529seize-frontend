import type { ExtendedDrop } from "@/helpers/waves/drop.helpers";
import { singleWaveDropLoader } from "@/components/waves/drop/singleWaveDropLoader";

interface Props {
  readonly drop: ExtendedDrop;
  readonly onClose: () => void;
}

const SingleWaveDrop = singleWaveDropLoader.Loaded;

const BrainDesktopDrop: React.FC<Props> = ({ drop, onClose }) => {
  return (
    <div className="tailwind-scope tw-absolute tw-inset-0 tw-z-1000">
      <SingleWaveDrop drop={drop} onClose={onClose} />
    </div>
  );
};

export default BrainDesktopDrop;
