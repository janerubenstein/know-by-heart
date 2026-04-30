// Shared utility functions.

// Thread ID is always the two user IDs sorted and joined — identical from either side.
export function makeThreadId(a: string, b: string): string {
  return [a, b].sort().join("_");
}
