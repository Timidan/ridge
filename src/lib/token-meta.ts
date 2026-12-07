/**
 * The name and URI stored on a Token-2022 mint by its metadata extension, or null if it has none. World's outcome
 * tokens are named "Team (Yes)"; Ridge's devnet test tokens copy that name and keep World's YES mint as their URI.
 */
export function tokenMeta(mint: Uint8Array): { name: string; uri: string } | null {
  const view = new DataView(mint.buffer, mint.byteOffset, mint.byteLength);
  // Extensions follow the 165-byte base and one account-type byte, each as: type u16, length u16, body.
  for (let at = 166; at + 4 <= mint.length; ) {
    const type = view.getUint16(at, true);
    const length = view.getUint16(at + 2, true);
    if (type === 0) break;
    if (type === 19) {
      // TokenMetadata: update authority (32), mint (32), then name, symbol and uri as length-prefixed strings.
      const strings: string[] = [];
      for (let start = at + 4 + 64; strings.length < 3; ) {
        if (start + 4 > mint.length) return null;
        const size = view.getUint32(start, true);
        strings.push(new TextDecoder().decode(mint.subarray(start + 4, start + 4 + size)));
        start += 4 + size;
      }
      return { name: strings[0], uri: strings[2] };
    }
    at += 4 + length;
  }
  return null;
}

export const tokenName = (mint: Uint8Array) => tokenMeta(mint)?.name ?? null;
