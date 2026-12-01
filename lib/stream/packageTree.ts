import { concat, keccak256, type Hex } from "viem";

/**
 * A package of several works: the root every party signs and each item's
 * Merkle proof. OpenZeppelin's StandardMerkleTree layout, as StreamHashing
 * names it: leaves keccak256(itemHash) sorted ascending, each parent the
 * sorted-pair hash of its children. Same as the SDK's `packageTree`.
 */

/** `StreamHashing.leaf`: keccak256(itemHash). */
function itemLeaf(itemHash: Hex): Hex {
  return keccak256(itemHash);
}

function hashPair(a: Hex, b: Hex): Hex {
  return keccak256(a.toLowerCase() < b.toLowerCase() ? concat([a, b]) : concat([b, a]));
}

interface PackageTree {
  readonly root: Hex;
  proofOf(itemHash: Hex): Hex[];
}

export function packageTree(itemHashes: readonly Hex[]): PackageTree {
  if (itemHashes.length === 0) throw new Error("a package needs at least one item");
  const leaves = itemHashes.map((hash) => itemLeaf(hash).toLowerCase() as Hex);
  if (new Set(leaves).size !== leaves.length) throw new Error("a package cannot hold the same item twice");
  const sorted = [...leaves].sort((a, b) => (a < b ? -1 : 1));
  const count = sorted.length;
  const tree: Hex[] = new Array<Hex>(2 * count - 1);
  sorted.forEach((leaf, index) => {
    tree[tree.length - 1 - index] = leaf;
  });
  for (let index = tree.length - 1 - count; index >= 0; index--) {
    tree[index] = hashPair(tree[2 * index + 1]!, tree[2 * index + 2]!);
  }
  return {
    root: tree[0]!,
    proofOf(hash: Hex): Hex[] {
      let index = tree.indexOf(itemLeaf(hash).toLowerCase() as Hex, tree.length - count);
      if (index === -1) throw new Error("item not in this package");
      const proof: Hex[] = [];
      while (index > 0) {
        proof.push(tree[index % 2 === 0 ? index - 1 : index + 1]!);
        index = Math.floor((index - 1) / 2);
      }
      return proof;
    },
  };
}

/** `StreamHashing.isItem`: whether an item is in the package with this root. */
export function isPackageItem(proof: readonly Hex[], packageRoot: Hex, itemHash: Hex): boolean {
  let node = itemLeaf(itemHash);
  for (const sibling of proof) node = hashPair(node, sibling);
  return node.toLowerCase() === packageRoot.toLowerCase();
}
