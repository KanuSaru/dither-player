// The script-tag build: registers <dither-player> and exposes the API as window.DitherPlayer.
import * as api from "./index.js";

api.defineDitherPlayer();
globalThis.DitherPlayer = api;
