import type { CSSProperties, ReactElement } from "react";
import type { PlayerOptions } from "./index.js";

export interface DitherPlayerProps extends PlayerOptions {
  className?: string;
  style?: CSSProperties;
}

export declare function DitherPlayer(props: DitherPlayerProps): ReactElement;
