export const toShortGrantId = (grantId: string): string => {
  const normalizedGrantId = grantId.trim();
  if (normalizedGrantId.length <= 16) {
    return normalizedGrantId;
  }
  return `${normalizedGrantId.slice(0, 8)}...${normalizedGrantId.slice(-4)}`;
};
