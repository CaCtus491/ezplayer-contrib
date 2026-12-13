// Settings no longer on the settings page (they only narrowed what visitors already choose on the phone, or are the
// app's own, like the frames per second): a value saved before is ignored and the app's own default is used.
export const RETIRED = ["fps", "levels", "cpu", "friend"];
export function retire(s) {
    if (!s || typeof s !== 'object' || Array.isArray(s)) return s;
    const o = { ...s };
    for (const k of RETIRED) delete o[k];
    return o;
}
