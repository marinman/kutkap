import type { Transition } from "./catalog";

// GL Transition Specification v1: the shader implements `vec4 transition(vec2 uv)`
// and reads the two frames through getFromColor / getToColor.
const VERTEX_SHADER = `
attribute vec2 position;
varying vec2 _uv;
void main() {
	_uv = position * 0.5 + 0.5;
	gl_Position = vec4(position, 0.0, 1.0);
}`;

function fragmentShader(glsl: string): string {
	return `
precision highp float;
varying vec2 _uv;
uniform sampler2D from, to;
uniform float progress, ratio;
vec4 getFromColor(vec2 uv) { return texture2D(from, uv); }
vec4 getToColor(vec2 uv) { return texture2D(to, uv); }
${glsl}
void main() { gl_FragColor = transition(_uv); }`;
}

type Program = {
	program: WebGLProgram;
	uniforms: Map<string, WebGLUniformLocation | null>;
};

/**
 * Mixes two frames with a gl-transitions shader on its own WebGL2 canvas.
 * Shaders that fail to compile fall back to a plain crossfade.
 */
class TransitionMixer {
	private canvas: OffscreenCanvas | null = null;
	private gl: WebGL2RenderingContext | null = null;
	private textures: [WebGLTexture, WebGLTexture] | null = null;
	private programs = new Map<string, Program | null>();

	mix({
		transition,
		fallback,
		from,
		to,
		progress,
		width,
		height,
	}: {
		transition: Transition;
		fallback: Transition;
		from: TexImageSource;
		to: TexImageSource;
		progress: number;
		width: number;
		height: number;
	}): OffscreenCanvas | null {
		const gl = this.ensureContext({ width, height });
		if (!gl || !this.canvas || !this.textures) return null;

		const compiled =
			this.getProgram({ gl, transition }) ??
			this.getProgram({ gl, transition: fallback });
		if (!compiled) return null;
		const used = this.programs.get(transition.name) ? transition : fallback;

		gl.viewport(0, 0, width, height);
		gl.useProgram(compiled.program);
		this.upload({ gl, unit: 0, texture: this.textures[0], source: from });
		this.upload({ gl, unit: 1, texture: this.textures[1], source: to });
		gl.uniform1i(this.location(compiled, "from"), 0);
		gl.uniform1i(this.location(compiled, "to"), 1);
		gl.uniform1f(this.location(compiled, "progress"), progress);
		gl.uniform1f(this.location(compiled, "ratio"), width / height);
		for (const [name, param] of Object.entries(used.params)) {
			setUniform({
				gl,
				location: this.location(compiled, name),
				type: param.type,
				value: param.default,
			});
		}
		gl.drawArrays(gl.TRIANGLES, 0, 3);
		return this.canvas;
	}

	private ensureContext({ width, height }: { width: number; height: number }) {
		if (!this.canvas) {
			this.canvas = new OffscreenCanvas(width, height);
			this.gl = this.canvas.getContext("webgl2", { premultipliedAlpha: false });
			const gl = this.gl;
			if (!gl) return null;
			// One triangle that covers the whole viewport.
			const buffer = gl.createBuffer();
			gl.bindBuffer(gl.ARRAY_BUFFER, buffer);
			gl.bufferData(
				gl.ARRAY_BUFFER,
				new Float32Array([-1, -1, 3, -1, -1, 3]),
				gl.STATIC_DRAW,
			);
			gl.enableVertexAttribArray(0);
			gl.vertexAttribPointer(0, 2, gl.FLOAT, false, 0, 0);
			gl.pixelStorei(gl.UNPACK_FLIP_Y_WEBGL, true);
			this.textures = [createTexture(gl), createTexture(gl)];
		}
		if (this.canvas.width !== width || this.canvas.height !== height) {
			this.canvas.width = width;
			this.canvas.height = height;
		}
		return this.gl;
	}

	private getProgram({
		gl,
		transition,
	}: {
		gl: WebGL2RenderingContext;
		transition: Transition;
	}): Program | null {
		if (this.programs.has(transition.name)) {
			return this.programs.get(transition.name) ?? null;
		}
		const program = linkProgram({
			gl,
			fragment: fragmentShader(transition.glsl),
		});
		const compiled = program ? { program, uniforms: new Map() } : null;
		if (!compiled) {
			console.warn(`Transition "${transition.name}" didn't compile; using a crossfade.`);
		}
		this.programs.set(transition.name, compiled);
		return compiled;
	}

	private location(compiled: Program, name: string) {
		if (!compiled.uniforms.has(name)) {
			compiled.uniforms.set(
				name,
				this.gl?.getUniformLocation(compiled.program, name) ?? null,
			);
		}
		return compiled.uniforms.get(name) ?? null;
	}

	private upload({
		gl,
		unit,
		texture,
		source,
	}: {
		gl: WebGL2RenderingContext;
		unit: number;
		texture: WebGLTexture;
		source: TexImageSource;
	}) {
		gl.activeTexture(gl.TEXTURE0 + unit);
		gl.bindTexture(gl.TEXTURE_2D, texture);
		gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, source);
	}
}

function createTexture(gl: WebGL2RenderingContext): WebGLTexture {
	const texture = gl.createTexture();
	gl.bindTexture(gl.TEXTURE_2D, texture);
	gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR);
	gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.LINEAR);
	gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE);
	gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
	return texture;
}

function linkProgram({
	gl,
	fragment,
}: {
	gl: WebGL2RenderingContext;
	fragment: string;
}): WebGLProgram | null {
	const program = gl.createProgram();
	for (const [type, source] of [
		[gl.VERTEX_SHADER, VERTEX_SHADER],
		[gl.FRAGMENT_SHADER, fragment],
	] as const) {
		const shader = gl.createShader(type);
		if (!shader) return null;
		gl.shaderSource(shader, source);
		gl.compileShader(shader);
		if (!gl.getShaderParameter(shader, gl.COMPILE_STATUS)) return null;
		gl.attachShader(program, shader);
	}
	gl.bindAttribLocation(program, 0, "position");
	gl.linkProgram(program);
	return gl.getProgramParameter(program, gl.LINK_STATUS) ? program : null;
}

function setUniform({
	gl,
	location,
	type,
	value,
}: {
	gl: WebGL2RenderingContext;
	location: WebGLUniformLocation | null;
	type: string;
	value: number | boolean | number[] | undefined;
}) {
	if (!location || value === undefined) return;
	const values = (Array.isArray(value) ? value : [value]).map(Number);
	switch (type) {
		case "float":
			return gl.uniform1f(location, values[0]);
		case "vec2":
			return gl.uniform2fv(location, values);
		case "vec3":
			return gl.uniform3fv(location, values);
		case "vec4":
			return gl.uniform4fv(location, values);
		case "int":
		case "bool":
			return gl.uniform1i(location, values[0]);
		case "ivec2":
			return gl.uniform2iv(location, values);
		case "ivec3":
			return gl.uniform3iv(location, values);
		case "ivec4":
			return gl.uniform4iv(location, values);
	}
}

export const transitionMixer = new TransitionMixer();
