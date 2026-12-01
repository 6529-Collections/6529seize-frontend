/**
 * True for a sentence about the 6529 Network, such as the API's 423 refusal
 * of a change that is made on the 6529 Network now. Such sentences are plain
 * words for the user, never a connection problem.
 */
export const mentions6529Network = (message: string): boolean =>
  message.toLowerCase().includes("6529 network");
