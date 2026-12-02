import { BaseNode, type AnyBaseNode } from "./base-node";

export type RootNodeParams = {
	duration: number;
};

/** A transition across the cut between two clips, in timeline ticks. */
export type SceneTransition = {
	from: AnyBaseNode;
	to: AnyBaseNode;
	type: string;
	start: number;
	end: number;
};

export class RootNode extends BaseNode<RootNodeParams> {
	transitions: SceneTransition[] = [];

	get duration() {
		return this.params.duration ?? 0;
	}
}
