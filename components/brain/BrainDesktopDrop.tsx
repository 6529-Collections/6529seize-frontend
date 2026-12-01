import type { ExtendedDrop } from "@/helpers/waves/drop.helpers";
import LazySingleWaveDrop from "@/components/waves/drop/LazySingleWaveDrop";

interface Props {
  readonly drop: ExtendedDrop;
  readonly onClose: () => void;
}

const BrainDesktopDrop: React.FC<Props> = ({ drop, onClose }) => {
  return (
    <div className="tailwind-scope tw-absolute tw-inset-0 tw-z-1000">
      <LazySingleWaveDrop drop={drop} onClose={onClose} />
    </div>
  );
};

export default BrainDesktopDrop;
