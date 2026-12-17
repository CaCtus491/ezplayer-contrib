// Settings no longer on the settings page (they only narrowed what visitors already choose on the phone, or are the
// player's now, like the frames per second, the brightness and where visitors can use the app): a value saved before
// is ignored and the app's own default is used. The machines (bubbles, fog, snow…) moved to the Show effects app, and
// the Raspberry Pi speaker gave way to EZPlayer's audio buses (another computer can play a bus as a listener).
export const RETIRED = ["fps", "brightness", "access", "photoFrames", "animals", "endPi", "endPiKey", "endMachine", "endHow", "endOnUrl", "endOffUrl", "endLoseUrl", "endHost", "endUniverse", "endModel", "endWinCh", "endWinSecs", "endLoseCh", "endLoseSecs", "endGap", "piHost", "piKey", "snowHow", "snowOn", "snowOff", "snowChannels", "snowHost", "snowUniverse", "snowModel", "snowMulti", "snowModes", "snowFixed", "snowLights", "snowChDim", "snowChR", "snowChG", "snowChB", "snowChA", "snowChW", "snowChMacro", "snowMacroVal", "snowChSpeed", "snowSpeedVal", "snowStrobeOk", "snowChStrobe", "snowStrobeVal", "snowStrobeMax", "snowLightRun", "snowRunColour", "snowIdle", "snowIdleColour", "snowRun", "snowGap", "snowNight", "snowFrom", "snowTo"];
export function retire(s) {
    if (!s || typeof s !== 'object' || Array.isArray(s)) return s;
    const o = { ...s };
    for (const k of RETIRED) delete o[k];
    return o;
}
