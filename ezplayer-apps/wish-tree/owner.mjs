// This code is copyrighted.  The copyright holder is determined as documented in the Github repository history.
// This code is licensed under the Affero General Public License, version 3.0 or later.  Other licenses may be available from the copyright holders.

/**
 * Whose wish it is, as the phones see it. A phone sends its client id with every event, so a client id that shows in
 * the status would let any phone act as another. The status shows this instead: two 32-bit FNV-1a hashes of the client
 * id (64 bits). Each phone works out its own from its own client id (the page includes this file), and nobody can go
 * from it back to a client id. (The same as Decorate the tree 3.0.)
 */
export function ownerOf(id) {
    const s = String(id ?? '');
    let a = 0x811c9dc5, b = 0x9e3779b9;
    for (let i = 0; i < s.length; i++) {
        const c = s.charCodeAt(i);
        a = Math.imul(a ^ c, 0x01000193);
        b = Math.imul(b ^ c, 0x01000193) ^ (b >>> 15);
    }
    return (a >>> 0).toString(36) + '.' + (b >>> 0).toString(36);
}
