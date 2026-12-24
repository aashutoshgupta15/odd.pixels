"use client";

// Copy bloom from Oddpixels
// Copyright (c) 2026 Aashutosh Gupta. MIT License: https://opensource.org/license/mit

import { type CSSProperties, useEffect, useRef } from "react";

interface CopyBloomOptions {
  /** What lands on the clipboard. Without it, that's the text on the button. */
  text?: string;
  /** What the button says next to the tick. */
  doneLabel?: string;
  /** What the button says when copying didn't work. */
  failLabel?: string;
  /** Runs after each copy. */
  onCopied?: (text: string) => void;
  /** Does the copying instead of the clipboard. Return false if it didn't work. */
  copy?: (text: string) => unknown;
  /** How long the tick stays, in milliseconds. */
  resetAfter?: number;
  /** Colour of the button. */
  color?: string;
  /** Colour of the words. */
  ink?: string;
  /** Holds everything still. */
  paused?: boolean;
}

/** The button: its height, and the space left of the words, before the icon and after it. */
const [HIGH, LEFT, GAP, RIGHT] = [64, 28, 40, 34];
/** The room around it for the flower. */
const [SIDE, ABOVE] = [110, 150];
const BLUE = "#2F6BFF";
const COLOR = "#27272A";
const INK = "#FAFAFA";
const clamp = (n: number, low = 0, high = 1) => Math.min(Math.max(n, low), high);
const ease = (n: number) => {
  const t = clamp(n);
  return t * t * (3 - 2 * t);
};

const toClipboard = async (text: string) => {
  try {
    await navigator.clipboard.writeText(text);
    return true;
  } catch {
    // Older browsers, and pages without clipboard permission.
    const area = document.createElement("textarea");
    area.value = text;
    area.style.cssText = "position:fixed;top:0;opacity:0";
    const before = document.activeElement as HTMLElement | null;
    document.body.append(area);
    area.select();
    const done = document.execCommand("copy");
    area.remove();
    before?.focus({ preventScroll: true });
    return done;
  }
};

const VERTEX = `#version 300 es
in vec2 at;void main(){gl_Position=vec4(at,0.,1.);}`;
const FRAGMENT = `#version 300 es
precision highp float;
uniform sampler2D words;
uniform vec2 size,body;
uniform vec4 cell[16],more[16];
uniform vec3 paper,ink,blue;
uniform float dpr,share,squash,ripple,power,label,rise,mark,markAt,said,saidAt,gone;
out vec4 color;
float pill(vec2 p,vec2 h){float x=max(h.x-h.y,0.);return length(vec2(max(abs(p.x)-x,0.),p.y))-h.y;}
float written(vec2 q,float row){
  vec2 uv=q/body+.5;
  float within=step(0.,uv.x)*step(uv.x,1.)*step(0.,uv.y)*step(uv.y,1.);
  return texture(words,vec2(clamp(uv.x,0.,1.),(clamp(uv.y,.02,.98)+row)/3.)).a*within;}
void main(){
  vec2 p=vec2(gl_FragCoord.x,size.y*dpr-gl_FragCoord.y)/dpr-size*.5;
  vec2 bend=vec2(1.+squash,1.-squash);
  float sum=0.,best=1e9,all=0.,white=0.,k=1.,text=0.;
  vec3 skin=vec3(0.);
  // all of them are one liquid: close ones pull a neck between them
  for(int i=0;i<16;i++){
    vec4 c=cell[i],m=more[i];
    float a=cos(m.x),b=sin(m.x);
    vec2 q=mat2(a,-b,b,a)*(p-c.xy)/bend;
    vec2 h=vec2(max(body.x*.5*m.z,body.y*.5),body.y*.5)*c.z;
    float d=pill(q,h);
    float soft=mix(3.2,11.,c.z);
    sum+=share*exp(-d/soft);
    if(d<best){best=d;k=soft;}
    float w=exp(-clamp(d,-12.,60.)/3.);
    vec3 tone=mix(blue,m.w>0.?vec3(.49,.33,1.):vec3(.10,.68,1.),abs(m.w));
    skin+=mix(paper,tone,c.w)*w;white+=c.w*w;all+=w;
    text=max(text,written(q/c.z-vec2(0.,rise),0.)*m.y*label);
  }
  float d=-k*log(max(sum,1e-30));
  float line=1.-smoothstep(-.6,.6,d);
  vec4 c=vec4(skin/all,1.)*line;
  vec2 q=(p-cell[0].xy)/bend/cell[0].z;
  // the tick is drawn first, then the word comes out from behind it
  vec2 at=q-vec2(markAt,-gone*10.);
  float tick=written(at,2.)*(1.-smoothstep(mark-3.,mark,at.x+at.y*.12+12.));
  float word=written(q-vec2(saidAt,-gone*10.),1.)*said*smoothstep(markAt+8.,markAt+18.,q.x);
  text=max(text,max(tick,word)*(1.-gone));
  c.rgb=mix(c.rgb,mix(ink,vec3(1.),smoothstep(.35,.65,white/all))*line,text);
  // the slam runs outwards in the shape of the button
  float far=pill(p,body*.5);
  vec2 rest=1.-smoothstep(size*.5-40.,size*.5-2.,abs(p));
  for(int i=0;i<3;i++){
    float ring=ripple*(1.-float(i)*.3);
    c+=vec4(blue,1.)*(1.-smoothstep(.4,1.8,abs(far-ring)))*step(1.,ring)*power*(1.-float(i)*.28)*rest.x*rest.y*(1.-c.a);
  }
  color=c;
}`;

/** Where number `i` lives after so many divisions. From the third one on they stand in a ring, like petals. */
const home = (i: number, times: number, wide: number, fit: number) => {
  const side = (n: number) => ((i >> n) & 1 ? 1 : -1);
  if (!times) return { x: 0, y: 0, size: 1, angle: 0 };
  if (times === 1) return { x: 0, y: side(0) * 35, size: 0.86, angle: 0 };
  if (times === 2) {
    return { x: side(1) * (wide * 0.29 + 7) * fit, y: side(0) * 25, size: 0.58 * fit, angle: 0 };
  }
  const last = times === 4;
  const middle = Math.atan2(side(0), side(1));
  const turn = middle + side(2) * (Math.PI / 8) + (last ? side(3) * (Math.PI / 16) : 0);
  const size = Math.min((last ? 92 : 126) / wide, last ? 0.34 : 0.46) * fit;
  const far = (last ? 54 : 43) * fit + (wide * size) / 2;
  // Nobody has to stand on their head.
  const angle = Math.cos(turn) >= 0 ? turn : turn - Math.sign(turn) * Math.PI;
  return { x: Math.cos(turn) * far, y: Math.sin(turn) * far, size, angle };
};
/** When it divides, in seconds. Then the flower turns, and falls in. */
const BEATS = [0.07, 0.27, 0.47, 0.65];
const [FALL, SLAM] = [1.28, 1.54];
const REST = { x: 0, y: 0, size: 1, angle: 0, vx: 0, vy: 0, vs: 0, va: 0, blue: 0, text: 1 };

/** Sets up the button and returns a function that cleans it up. */
export function mountCopyBloom(box: HTMLButtonElement, options: CopyBloomOptions = {}) {
  const words = box.querySelector("span")!;
  const picture = document.createElement("canvas");
  const field = document.createElement("span");
  const status = document.createElement("span");
  picture.ariaHidden = field.ariaHidden = "true";
  picture.style.cssText = "position:absolute;left:-4px;top:-4px;max-width:none;pointer-events:none";
  field.style.cssText = "position:absolute;left:0;top:0;z-index:10;pointer-events:none";
  status.setAttribute("role", "status");
  status.style.cssText =
    "position:absolute;width:1px;height:1px;overflow:hidden;clip-path:inset(50%);white-space:nowrap";
  box.append(picture, field, status);
  words.style.opacity = "0";

  const pen = picture.getContext("2d")!;
  const less = matchMedia("(prefers-reduced-motion: reduce)");
  const stop = new AbortController();
  const cells = Array.from({ length: 16 }, () => ({ ...REST }));
  /** What the button is doing: waiting, dividing, showing the tick, going back, or saying sorry. */
  let mode: "idle" | "run" | "done" | "back" | "sorry" = "idle";
  let [frame, last, t, W, dpr, timer] = [0, 0, 0, 0, 1, 0];
  let [times, share, fit, apart, press] = [0, 1 / 16, 1, 3.2, 1];
  let [ripple, power, squash, vSquash] = [0, 0, 0, 0];
  let [hover, down, stale] = [false, false, false];
  /** Of the drop at the end: how big, how long, and where its tick and its word are. */
  let [ball, vBall, open, vOpen, mark, slide, vSlide, gone, tickHome] = [1, 0, 1, 0, 0, 0, 0, 0, 0];
  let stage: {
    gl: WebGL2RenderingContext;
    node: HTMLCanvasElement;
    at: (name: string) => WebGLUniformLocation | null;
    w: number;
    h: number;
    dpr: number;
  } | null = null;

  /** The font of the page, at any size, and what the button says in it. */
  let [size, labelSize, label] = [20, 20, ""];
  let font = (px: number) => `600 ${px}px sans-serif`;
  const width = (text: string, px = size) => {
    pen.font = font(px);
    return pen.measureText(text).width;
  };
  const said = () => options.doneLabel ?? "Copied";
  const sorry = () => options.failLabel ?? "Couldn’t copy";

  const enter = (next: typeof mode) => {
    mode = next;
    t = 0;
    box.dataset.state = next;
  };

  const measure = () => {
    stale = false;
    const css = getComputedStyle(box);
    size = parseFloat(css.fontSize);
    font = (px) => `${css.fontWeight} ${px}px ${css.fontFamily}`;
    label = words.textContent!.trim();
    box.ariaLabel = `Copy ${label}`;
    const around = LEFT + GAP + RIGHT;
    const long = Math.max(width(label) + around, width(said()) + 96, width(sorry()) + 56);
    box.style.width = `${2 * Math.ceil(long / 2)}px`;
    // In a narrow place the words get smaller, and then shorter.
    const parent = box.parentElement;
    let free = Infinity;
    if (parent?.clientWidth) {
      const { paddingLeft, paddingRight } = getComputedStyle(parent);
      free = parent.clientWidth - parseFloat(paddingLeft) - parseFloat(paddingRight);
    }
    W = 2 * Math.floor(Math.min(box.offsetWidth, Math.max(free, around)) / 2);
    box.style.width = `${W}px`;
    const room = W - around;
    labelSize = clamp((size * room) / (width(label) || 1), Math.min(size, 13), size);
    if (width(label, labelSize) > room + 1) {
      while (label && width(`${label}…`, labelSize) > room) label = label.slice(0, -1);
      label += "…";
    }
    dpr = Math.min(devicePixelRatio || 1, 3);
    [picture.width, picture.height] = [(W + 8) * dpr, (HIGH + 8) * dpr];
    Object.assign(picture.style, { width: `${W + 8}px`, height: `${HIGH + 8}px` });
  };

  /** The words and the icon in one colour, with the middle of the button at 0, 0. */
  const writeLabel = (c: CanvasRenderingContext2D, color: string, paper?: string) => {
    c.font = font(labelSize);
    c.fillStyle = c.strokeStyle = color;
    c.lineCap = c.lineJoin = "round";
    c.fillText(label, -W / 2 + LEFT, labelSize * 0.35);
    c.lineWidth = 2.2;
    const x = W / 2 - RIGHT;
    c.beginPath();
    c.roundRect(x + apart - 7, -apart - 7, 14, 14, 3.4);
    c.stroke();
    // The front one covers the one behind it.
    c.save();
    c.beginPath();
    c.roundRect(x - apart - 9, apart - 9, 18, 18, 5);
    if (paper) c.fillStyle = paper;
    else c.globalCompositeOperation = "destination-out";
    c.fill();
    c.restore();
    c.beginPath();
    c.roundRect(x - apart - 7, apart - 7, 14, 14, 3.4);
    c.stroke();
  };
  const drawTick = (c: CanvasRenderingContext2D, x: number) => {
    c.lineWidth = 3.6;
    c.lineCap = c.lineJoin = "round";
    c.beginPath();
    c.moveTo(x - 9.5, 1);
    c.lineTo(x - 3, 7.5);
    c.lineTo(x + 9.5, -7);
    c.stroke();
  };
  /** The largest size that fits, for the words on the drop. */
  const fitted = (text: string, room: number) => Math.min(size, (size * room) / (width(text) || 1));

  const ring = () => {
    const shown = !stage && box.matches(":focus-visible");
    box.style.outline = shown ? `2px solid ${BLUE}` : "none";
  };
  const drop = () => {
    stage?.gl.getExtension("WEBGL_lose_context")?.loseContext();
    stage?.node.remove();
    stage = null;
    picture.style.visibility = "";
    ring();
  };

  /** Opens the room for the flower, for as long as it lasts. Without WebGL the button does it plainly. */
  const build = () => {
    if (stage || less.matches) return;
    const node = document.createElement("canvas");
    const gl = node.getContext("webgl2", { premultipliedAlpha: true, antialias: false });
    if (!gl) return;
    const program = gl.createProgram();
    for (const [type, code] of [
      [gl.VERTEX_SHADER, VERTEX],
      [gl.FRAGMENT_SHADER, FRAGMENT],
    ] as const) {
      const shader = gl.createShader(type)!;
      gl.shaderSource(shader, code);
      gl.compileShader(shader);
      gl.attachShader(program, shader);
    }
    gl.bindAttribLocation(program, 0, "at");
    gl.linkProgram(program);
    if (!gl.getProgramParameter(program, gl.LINK_STATUS)) return;
    gl.useProgram(program);
    gl.bindBuffer(gl.ARRAY_BUFFER, gl.createBuffer());
    gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1, -1, 3, -1, -1, 3]), gl.STATIC_DRAW);
    gl.enableVertexAttribArray(0);
    gl.vertexAttribPointer(0, 2, gl.FLOAT, false, 0, 0);
    // The label, the word at the end and the tick, one above the other.
    const sheet = document.createElement("canvas");
    const sharp = Math.min(devicePixelRatio || 1, 2);
    [sheet.width, sheet.height] = [W * sharp * 1.5, HIGH * 3 * sharp * 1.5];
    const c = sheet.getContext("2d")!;
    c.scale(sharp * 1.5, sharp * 1.5);
    c.translate(W / 2, HIGH / 2);
    writeLabel(c, "#fff");
    c.translate(0, HIGH);
    const px = fitted(said(), W - 72);
    tickHome = -(width(said(), px) + 32) / 2 + 9.5;
    c.font = font(px);
    c.fillText(said(), tickHome + 22.5, px * 0.35);
    c.translate(0, HIGH);
    drawTick(c, 0);
    gl.bindTexture(gl.TEXTURE_2D, gl.createTexture());
    gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, sheet);
    gl.generateMipmap(gl.TEXTURE_2D);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR_MIPMAP_LINEAR);
    // It never makes the page wider.
    const r = box.getBoundingClientRect();
    const beside = Math.min(r.left, document.documentElement.clientWidth - r.right);
    const side = Math.floor(clamp(beside, 4, SIDE));
    const [w, h] = [W + side * 2, HIGH + ABOVE * 2];
    fit = Math.min(1, (w / 2 - 5) / 172);
    [node.width, node.height] = [w * sharp, h * sharp];
    node.style.cssText = `position:absolute;left:${-side}px;top:${-ABOVE}px;width:${w}px;height:${h}px;max-width:none;pointer-events:none`;
    gl.viewport(0, 0, node.width, node.height);
    gl.uniform2f(gl.getUniformLocation(program, "size"), w, h);
    gl.uniform2f(gl.getUniformLocation(program, "body"), W, HIGH);
    const rgb = (name: string, color: string) => {
      const dot = document.createElement("canvas").getContext("2d")!;
      dot.fillStyle = color;
      dot.fillRect(0, 0, 1, 1);
      const [red, green, blue] = dot.getImageData(0, 0, 1, 1).data;
      const at = gl.getUniformLocation(program, name);
      gl.uniform3f(at, red / 255, green / 255, blue / 255);
    };
    rgb("paper", options.color ?? COLOR);
    rgb("ink", options.ink ?? INK);
    rgb("blue", BLUE);
    const places = new Map<string, WebGLUniformLocation | null>();
    const at = (name: string) => {
      if (!places.has(name)) places.set(name, gl.getUniformLocation(program, name));
      return places.get(name)!;
    };
    field.append(node);
    stage = { gl, node, at, w, h, dpr: sharp };
    ring();
  };

  const step = (dt: number) => {
    t += dt;
    apart += ((hover ? 4.6 : 3.2) - apart) * (1 - Math.exp(-dt * 14));
    press += ((down ? 0.965 : 1) - press) * (1 - Math.exp(-dt * 22));
    if (mode === "run") {
      times = BEATS.filter((at) => t >= at).length;
      if (t >= SLAM) {
        // One drop is left.
        enter("done");
        [times, share] = [0, 1 / 16];
        [ball, vBall, open, vOpen] = [0.5, 9, HIGH / W, 0];
        for (const one of cells) Object.assign(one, REST, { blue: 1, text: 0 });
        if (buzz) navigator.vibrate?.(12);
      }
    } else if (mode === "done" && t * 1000 > (options.resetAfter ?? 1700) + 300) enter("back");
    else if (mode === "sorry" && t > 2) enter("idle");
    else if (mode === "back") {
      gone = ease(t / 0.2);
      if (t > 0.6 || !stage) enter("idle");
    }
    if (mode === "run") {
      const [k, d] = [250, 22];
      const homes = cells.map((_, i) => home(i, times, W, fit));
      cells.forEach((one, i) => {
        const to = homes[i];
        one.vx += ((to.x - one.x) * k - one.vx * d) * dt;
        one.vy += ((to.y - one.y) * k - one.vy * d) * dt;
        one.vs += ((to.size - one.size) * k - one.vs * d) * dt;
        one.va += ((to.angle - one.angle) * k - one.va * d) * dt;
        one.x += one.vx * dt;
        one.y += one.vy * dt;
        one.size += one.vs * dt;
        one.angle += one.va * dt;
        // Only number zero is the original.
        const blue = i & (2 ** times - 1) || t > FALL ? 1 : 0;
        one.blue += (blue - one.blue) * (1 - Math.exp(-dt * 15));
      });
      // How far twins are from each other: their words melt first, and come back sharp.
      let parted = 1;
      cells.forEach((one, i) => {
        if (!times) return void (one.text = 1);
        const other = i ^ (1 << (times - 1));
        const [twin, a, b] = [cells[other], homes[i], homes[other]];
        const far = Math.hypot(one.x - twin.x, one.y - twin.y) / Math.hypot(a.x - b.x, a.y - b.y);
        one.text = clamp(Math.max(1 - far * 20, (far - 0.6) / 0.32));
        if (!i) parted = far;
      });
      if (t > FALL) for (const one of cells) one.text *= 1 - ease((t - FALL) / 0.12);
      share = times ? 2 ** (times - 1 + clamp(parted * 1.7)) / 16 : 1 / 16;
    }
    if (mode === "done") {
      vBall += ((1 - ball) * 420 - vBall * 21) * dt;
      ball += vBall * dt;
      mark = clamp((t - 0.06) / 0.2) * 28;
      if (t > 0.24) {
        if (!power && !ripple) [power, ripple, vSquash] = [1, 2, 1.6];
        vOpen += ((1 - open) * 270 - vOpen * 21) * dt;
        open += vOpen * dt;
        vSlide += ((1 - slide) * 230 - vSlide * 22) * dt;
        slide += vSlide * dt;
      }
    }
    if (mode === "back") for (const one of cells) one.blue *= Math.exp(-dt * 13);
    vSquash += (-squash * 420 - vSquash * 17) * dt;
    squash += vSquash * dt;
    if (ripple) ripple += dt * 250 * (0.3 + power);
    power *= Math.exp(-dt * 3.4);
  };

  const paintPlain = () => {
    const done = mode === "done";
    const paper = options.color ?? COLOR;
    pen.setTransform(dpr, 0, 0, dpr, picture.width / 2, picture.height / 2);
    pen.clearRect(-W, -HIGH, W * 2, HIGH * 2);
    pen.scale(press, press);
    pen.fillStyle = done ? BLUE : paper;
    pen.beginPath();
    pen.roundRect(-W / 2, -HIGH / 2, W, HIGH, HIGH / 2);
    pen.fill();
    if (!done && mode !== "sorry") return writeLabel(pen, options.ink ?? INK, paper);
    const text = done ? said() : sorry();
    const px = fitted(text, W - (done ? 72 : 40));
    const long = width(text, px);
    pen.fillStyle = pen.strokeStyle = done ? "#FFFFFF" : (options.ink ?? INK);
    pen.fillText(text, done ? 16 - long / 2 : -long / 2, px * 0.35);
    if (done) drawTick(pen, -(long + 32) / 2 + 9.5);
  };

  const paint = () => {
    if (!stage) return paintPlain();
    const { gl, at } = stage;
    const one = (name: string, value: number) => gl.uniform1f(at(name), value);
    // The flower turns, faster and faster, takes a breath and falls in.
    const running = mode === "run";
    const turn = running ? 2.5 * clamp((t - 0.5) / (SLAM - 0.5)) ** 2.4 : 0;
    const q = running ? clamp((t - FALL) / (SLAM - FALL)) : 0;
    const near = 1 + 0.55 * q - 1.55 * q ** 3;
    const [cos, sin] = [Math.cos(turn), Math.sin(turn)];
    const petals = running ? ease((t - BEATS[2]) / 0.4) : 0;
    gl.uniform4fv(
      at("cell"),
      cells.flatMap((each) => {
        const wave = Math.sin(t * 11 - Math.atan2(each.y, each.x) * 2);
        const beat = near * (1 + petals * 0.045 * wave);
        const big = running ? each.size * (1 - 0.2 * q) : ball;
        return [
          (each.x * cos - each.y * sin) * beat,
          (each.x * sin + each.y * cos) * beat,
          Math.max(big, 0.05) * press,
          each.blue,
        ];
      }),
    );
    gl.uniform4fv(
      at("more"),
      cells.flatMap((each) => [
        each.angle + turn,
        running ? each.text : 1,
        running ? 1 - 0.8 * ease(q) : Math.max(open, HIGH / W),
        Math.sin(Math.atan2(each.y, each.x) + 0.6) * petals * (1 - q),
      ]),
    );
    const back = mode === "back" ? ease((t - 0.12) / 0.26) : running ? 1 : 0;
    one("dpr", stage.dpr);
    one("share", share);
    one("squash", squash);
    one("ripple", ripple);
    one("power", power);
    one("label", back);
    one("rise", (1 - back) * 10);
    one("mark", mark);
    one("markAt", tickHome * slide);
    one("said", ease((slide - 0.25) / 0.6));
    one("saidAt", (slide - 1) * 26);
    one("gone", gone);
    gl.drawArrays(gl.TRIANGLES, 0, 3);
    picture.style.visibility = "hidden";
  };

  const tick = (now: number) => {
    frame = 0;
    const dt = Math.min(last ? (now - last) / 1000 : 0, 0.05);
    last = now;
    const parts = Math.ceil(dt / 0.0085);
    for (let i = 0; i < parts; i++) step(dt / parts);
    if (mode === "idle" && stage) {
      for (const one of cells) Object.assign(one, REST);
      [squash, vSquash, share, times, ball, open] = [0, 0, 1 / 16, 0, 1, 1];
      drop();
    }
    if (mode === "idle" && stale) measure();
    paint();
    const still =
      mode === "idle" &&
      Math.abs(apart - (hover ? 4.6 : 3.2)) + Math.abs(press - (down ? 0.965 : 1)) < 0.01;
    if (still || options.paused) last = 0;
    else frame = requestAnimationFrame(tick);
  };
  const wake = () => {
    if (!frame && !options.paused) frame = requestAnimationFrame(tick);
  };

  let buzz = false;
  const go = () => {
    if (mode === "run") return;
    build();
    // Pressed again before it was back: it divides from where it is.
    for (const one of cells) Object.assign(one, { size: 1, vs: -1.2 });
    [times, ripple, power, gone] = [0, 0, 0, 0];
    [ball, vBall, open, vOpen, mark, slide, vSlide] = [1, 0, 1, 0, 0, 0, 0];
    vSquash = 1.1;
    enter(stage ? "run" : "done");
    wake();
  };
  const tell = (text: string) => {
    status.textContent = text;
    clearTimeout(timer);
    timer = window.setTimeout(() => (status.textContent = ""), 2500);
  };

  const over = (event: MouseEvent) => {
    const r = box.getBoundingClientRect();
    const { clientX: x, clientY: y } = event;
    return x >= r.left && x <= r.right && y >= r.top && y <= r.bottom;
  };
  const on = <K extends keyof HTMLElementEventMap>(
    type: K,
    run: (event: HTMLElementEventMap[K]) => void,
  ) => box.addEventListener(type, run, { signal: stop.signal });

  on("pointermove", (event) => {
    const next = event.pointerType !== "touch" && over(event);
    if (next === hover) return;
    hover = next;
    wake();
  });
  on("pointerleave", () => {
    hover = down = false;
    wake();
  });
  on("pointerdown", (event) => {
    down = over(event);
    wake();
  });
  for (const type of ["pointerup", "pointercancel"] as const) {
    on(type, () => {
      down = false;
      wake();
    });
  }
  on("focus", ring);
  on("blur", ring);
  on("click", async (event) => {
    if (event.detail && !event.isTrusted && !over(event)) return;
    buzz = event.isTrusted;
    const text = options.text ?? words.textContent!.trim();
    let done = false;
    try {
      done = (await (options.copy ?? toClipboard)(text)) !== false;
    } catch {
      // It says so below.
    }
    if (stop.signal.aborted) return;
    tell(done ? said() : sorry());
    if (done) {
      go();
      options.onCopied?.(text);
      return;
    }
    if (mode === "run") return;
    drop();
    enter("sorry");
    wake();
    if (less.matches) return;
    const shake = [0, -7, 6, -4, 2, 0].map((x) => ({ transform: `translateX(${x}px)` }));
    box.animate(shake, 360);
  });

  /** Measures again, but never in the middle of the show. */
  const refresh = () => {
    if (mode === "idle") {
      measure();
      paint();
    } else stale = true;
    wake();
  };
  box.addEventListener("refresh", refresh, { signal: stop.signal });
  const around = new ResizeObserver(() => refresh());
  if (box.parentElement) around.observe(box.parentElement);

  box.dataset.state = mode;
  measure();
  paint();
  document.fonts?.load(font(size)).then(
    () => stop.signal.aborted || refresh(),
    () => {},
  );

  return () => {
    stop.abort();
    around.disconnect();
    cancelAnimationFrame(frame);
    clearTimeout(timer);
    drop();
    for (const node of [picture, field, status]) node.remove();
    words.style.opacity = box.style.width = "";
    delete box.dataset.state;
  };
}

/* React */

export function CopyBloom({
  text,
  label = text,
  doneLabel,
  failLabel,
  onCopied,
  copy,
  resetAfter,
  color,
  ink,
  paused,
  disabled,
  className,
  style,
}: CopyBloomOptions & {
  text: string;
  /** What the button shows, if that's different from the text. */
  label?: string;
  disabled?: boolean;
  className?: string;
  style?: CSSProperties;
}) {
  const button = useRef<HTMLButtonElement>(null);
  // The button reads this as it goes, so new settings don't start it again.
  const live = useRef<CopyBloomOptions>({});
  useEffect(() => {
    Object.assign(live.current, {
      text,
      doneLabel,
      failLabel,
      onCopied,
      copy,
      resetAfter,
      color,
      ink,
      paused,
    });
  });
  useEffect(() => mountCopyBloom(button.current!, live.current), []);
  useEffect(() => {
    button.current!.dispatchEvent(new Event("refresh"));
  }, [label, doneLabel, failLabel, color, ink, paused]);
  return (
    <button
      ref={button}
      data-slot="copy-bloom"
      type="button"
      disabled={disabled}
      className={className}
      style={{
        position: "relative",
        boxSizing: "border-box",
        maxWidth: "100%",
        height: 64,
        padding: 0,
        border: 0,
        borderRadius: 32,
        outline: "none",
        outlineOffset: 4,
        background: "none",
        color: ink ?? INK,
        fontFamily: "inherit",
        fontSize: 20,
        fontWeight: 600,
        lineHeight: 1,
        whiteSpace: "nowrap",
        cursor: disabled ? "not-allowed" : "pointer",
        opacity: disabled ? 0.5 : 1,
        touchAction: "manipulation",
        userSelect: "none",
        WebkitUserSelect: "none",
        WebkitTapHighlightColor: "transparent",
        ...style,
      }}
    >
      {/* Only here for its size and for screen readers: what you see is a picture of it. */}
      <span>{label}</span>
    </button>
  );
}
