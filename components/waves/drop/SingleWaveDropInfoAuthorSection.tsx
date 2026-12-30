import React from "react";
import type { ExtendedDrop } from "@/helpers/waves/drop.helpers";
import { SingleWaveDropAuthor } from "./SingleWaveDropAuthor";

interface SingleWaveDropInfoAuthorSectionProps {
  readonly drop: ExtendedDrop | undefined;
  readonly pinAvatarLeft?: boolean;
}

export const SingleWaveDropInfoAuthorSection: React.FC<
  SingleWaveDropInfoAuthorSectionProps
> = ({ drop, pinAvatarLeft = false }) => {
  if (!drop) return null;

  return <SingleWaveDropAuthor drop={drop} pinAvatarLeft={pinAvatarLeft} />;
};
