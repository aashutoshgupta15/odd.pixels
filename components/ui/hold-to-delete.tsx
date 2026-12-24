"use client";

// Hold to delete from Oddpixels
// Copyright (c) 2026 Aashutosh Gupta. MIT License: https://opensource.org/license/mit

import { type CSSProperties, useEffect, useRef } from "react";

interface HoldToDeleteOptions {
  /** Called when the button has been held long enough. If it returns a promise that fails, the button comes back. */
  onDelete?: () => unknown;
  /** Called when the last grain has burned out. A good moment to take the item out of your list. */
  onGone?: () => void;
  /** The words on the button. */
  label?: string;
  /** Read out by screen readers once it is deleted. Nobody sees it, because nothing is left to see. */
  doneLabel?: string;
  /** What the button says after a short tap, after the first press of a screen reader, and after a failure. */
  hints?: { hold: string; again: string; failed: string };
  /** How long to hold, in milliseconds. */
  hold?: number;
  /** Brings the button back this many milliseconds after the explosion. Leave out to keep the space empty. */
  resetAfter?: number;
  /** Colour of the button. */
  color?: string;
  /** Colour of the words. */
  ink?: string;
}

// The picture is a little bigger than the button, and there is room to fly on every side of it.
const [PAD, ROOM] = [4, 240];
/** The size of a grain. */
const CELL = 1.25;
const RED = "#DC2F1F";
const HINTS = { hold: "Keep holding", again: "Press again to delete", failed: "Try again" };
const clamp = (n: number, low = 0, high = 1) => Math.min(Math.max(n, low), high);
const ease = (n: number) => {
  const t = clamp(n);
  return t * t * (3 - 2 * t);
};

/** What the picture and the grains both need to know: when does this grain leave, and is it back? */
const SHARED = `
uniform vec2 faceSize,hole;
uniform float far,u,born,cell,gone;
const float LONG=.46;
const vec3 RED=vec3(.89,.16,.10),GOLD=vec3(1.,.62,.13);
float hash(vec2 p){vec3 q=fract(vec3(p.xyx)*.1031);q+=dot(q,q.yzx+33.33);return fract((q.x+q.y)*q.z);}
float noise(vec2 p){vec2 i=floor(p),f=fract(p);f=f*f*(3.-2.*f);
  return mix(mix(hash(i),hash(i+vec2(1,0)),f.x),mix(hash(i+vec2(0,1)),hash(i+1.),f.x),f.y);}
float leaving(vec2 home,vec2 id){
  float late=length(home-hole)/far*.58+(noise(mat2(.8,.6,-.6,.8)*home*.06+7.)*.65+noise(mat2(.6,-.8,.8,.6)*home*.15+40.)*.35)*.24+hash(id)*.18;
  return clamp((u-late*(1.-LONG))/LONG,0.,1.);}
float coming(vec2 home,vec2 id){
  if(gone>.5)return 0.;
  float late=length(home)/far*.45+hash(id+3.)*.55;
  return clamp((born-.34-late*.3)/.36,0.,1.);}`;

const QUAD = `#version 300 es
in vec2 at;void main(){gl_Position=vec4(at,0.,1.);}`;
/** The part of the button that is still whole, and later the hole itself. */
const PLATE = `#version 300 es
precision highp float;
uniform sampler2D face;
uniform vec2 size;
uniform float dpr,rim,layer,flash,wave,waveAt,time;
${SHARED}
out vec4 color;
vec4 over(vec4 a,vec4 b){return a+b*(1.-a.a);}
void main(){
  vec2 q=vec2(gl_FragCoord.x,size.y*dpr-gl_FragCoord.y)/dpr-size*.5;
  if(layer<.5){
    vec2 p=q+faceSize*.5,uv=p/faceSize;
    if(uv.x<0.||uv.y<0.||uv.x>1.||uv.y>1.)discard;
    vec2 id=floor(p/cell),home=(id+.5)*cell-faceSize*.5;
    if(born<1.?coming(home,id)<1.:leaving(home,id)>0.)discard;
    color=texture(face,uv);return;
  }
  vec2 d=q-hole;float r=length(d);
  vec4 c=vec4(0.);
  if(layer<1.5){
    if(rim>.2){
      float on=clamp(rim/9.,0.,1.);
      float glow=exp(-max(r-rim,0.)/(3.+rim*.34))*.5*on;
      c=vec4(mix(RED,GOLD,exp(-max(r-rim,0.)/5.)),1.)*glow;
      c=over(vec4(.027,.027,.035,1.)*(1.-smoothstep(rim-.6,rim+.6,r)),c);
      c=over(vec4(1.,.8,.5,1.)*(1.-smoothstep(.5,1.7,abs(r-rim)))*on*.9,c);
    }
    color=c;return;
  }
  // light first, then two waves
  float core=exp(-r*r/(300.+9000.*(1.-flash)))*flash;
  c=vec4(mix(GOLD,vec3(1.,.95,.8),core),1.)*clamp(core*1.5,0.,1.);
  c=over(vec4(RED,1.)*(1.-smoothstep(.6,2.2,abs(r-waveAt)))*clamp(wave*1.3,0.,1.),c);
  c=over(vec4(GOLD,1.)*(1.-smoothstep(.4,1.4,abs(r-waveAt*.62)))*clamp(wave,0.,1.)*.8,c);
  vec2 rest=1.-smoothstep(size*.5-70.,size*.5-4.,abs(q));
  color=c*rest.x*rest.y;
}`;
/** One point for every bit of the button. */
const GRAIN = `#version 300 es
precision highp float;
uniform sampler2D face;
uniform vec2 size;
uniform float dpr,rim,fall,loose,time,cols,tilt,roll,jet,side,ghost;
${SHARED}
out vec4 tint;out float round_;
void main(){
  float n=float(gl_VertexID);
  vec2 id=vec2(mod(n,cols),floor(n/cols));
  vec2 home=(id+.5)*cell-faceSize*.5;
  vec4 own=textureLod(face,(home+faceSize*.5)/faceSize,0.);
  float a=hash(id+11.),b=hash(id+27.),k=0.;
  vec2 pos=home;
  float burn=1.;
  gl_Position=vec4(9.);gl_PointSize=1.;tint=vec4(0.);round_=0.;
  if(own.a<.05)return;
  vec2 flow=vec2(noise(home*.028+vec2(time*.7,a*1.4))-.5,noise(home*.028+vec2(31.+b*1.4,-time*.6))-.5)*2.;
  if(born<1.){
    // it blows up, hangs there for a moment, and rushes back as a word
    if(side>.5)return;
    float e=coming(home,id);
    if(e>=1.)return;
    float q=e*e*(3.-2.*e);
    float way=(a+n*.6180339)*6.2831;
    float far_=(34.+pow(b,.7)*230.)*(1.-exp(-born*13.))*(1.+born*.22);
    float ray=noise(vec2(cos(way),sin(way))*3.1+5.)*.65+noise(vec2(cos(way),sin(way))*11.+60.)*.35;
    far_*=.3+1.35*ray*ray*1.7;
    float turn=way+q*(2.2+b*2.)+born*.5;
    vec2 out_=vec2(cos(turn),sin(turn))*far_*(1.-q);
    pos=mix(out_,home+out_,q)+flow*(30.*sin(q*3.1416)+14.*min(born*6.,1.)*(1.-q));
    k=1.-e;
    vec3 fire=mix(RED,GOLD,b*b);
    float left=1.;
    if(gone>.5){
      // they float up, slower and slower, and burn out one by one
      float age=clamp((born-.1-a*.42)/.46,0.,1.);
      left=1.-age;
      pos+=flow*born*46.+vec2(0.,-58.*born*born*(.4+b));
      fire=mix(fire,mix(GOLD,RED,b),age);
      if(age>=1.)return;
    }
    tint=vec4(mix(own.rgb/own.a,fire,smoothstep(.06,.4,k)),1.)*mix(1.,own.a,e)*pow(left,.7);
    burn=left;
  }else{
    k=leaving(home,id);
    if(k<=0.)return;
    vec2 d=home-hole;
    float r=length(d),s=k*k*(3.-2.*k);
    // every grain gets its own circle around the hole
    float orbit=rim+4.+pow(a,1.9)*70.;
    float angle=atan(d.y,d.x)+s*s*(3.8+b*2.4);
    float round=b*6.2831+time*(1.6+150./(orbit+4.))+a*40.;
    vec2 one=vec2(cos(angle),sin(angle)),two=vec2(cos(round),sin(round));
    float join=smoothstep(.72,1.,k);
    vec2 dir=normalize(mix(one,two,join)+1e-4);
    float out_=mix(r,orbit,pow(s,1.25))*(1.-fall);
    vec2 off=dir*out_;
    // the ring leans over: half of it is behind the hole now
    float lean=join*tilt,cr=cos(roll),sr=sin(roll);
    float back=step(dir.y,0.)*lean;
    vec2 flat_=vec2(off.x,off.y*.24);
    // and the light from behind is bent around the edge
    float far_=length(flat_);
    vec2 bent=(far_>.01?flat_/far_:vec2(0.,-1.))*sqrt(far_*far_+rim*rim*1.5);
    bent.y=-abs(bent.y)-rim*.5*exp(-off.x*off.x/(rim*rim*2.2+1.));
    flat_=mix(flat_,mix(flat_,bent,exp(-max(abs(off.x)-rim,0.)/(rim*.8+1.))),step(dir.y,0.));
    off=mix(off,mat2(cr,sr,-sr,cr)*flat_,lean);
    if(abs(side-step(.01,back))>.5)return;
    float beam=0.;
    if(b>.9&&jet>.01){
      // some of them never fall in: they are shot out at both ends
      beam=join*jet;
      float go=fract(time*1.5+fract(n*.5698403)),up=a>.5?1.:-1.;
      vec2 shot=vec2((fract(n*.7548777)-.5)*(3.+go*go*44.),up*(rim*.8+go*210.));
      off=mix(off,mat2(cr,sr,-sr,cr)*shot,beam);
      beam*=1.-go;
    }
    pos=hole+off*(b>.9?1.-fall:1.)+flow*sin(k*3.1416)*mix(30.,46.,loose);
    float hot=clamp(exp(-max(out_-rim,0.)/13.)*join+beam*1.4,0.,1.);
    vec3 col=mix(own.rgb/own.a,RED,smoothstep(.12,.66,k));
    tint=vec4(mix(col,GOLD,hot*.75),1.)*own.a*mix(1.,.55+.45*b,join)*(1.-smoothstep(.72,1.,fall))*(b>.9&&jet>.01?mix(1.,min(1.,beam*2.),join*jet):1.);
  }
  float fly=smoothstep(0.,.22,k);
  round_=fly;
  gl_PointSize=mix(cell,(.95+b*1.35)*mix(1.,.62,ghost)*(born<1.?1.+.75*(1.-smoothstep(.3,.75,born)):1.),fly)*mix(.45,1.,burn)*dpr;
  // a trail of paler copies, and nothing is cut off at the edge
  vec2 edge=1.-smoothstep(size*.5-34.,size*.5-2.,abs(pos));
  tint*=(1.-ghost)*(ghost>0.?fly*.6:1.)*mix(1.,edge.x*edge.y,fly);
  vec2 p=(pos+size*.5)/size*2.-1.;
  gl_Position=vec4(p.x,-p.y,0.,1.);
}`;
const DOT = `#version 300 es
precision highp float;
in vec4 tint;in float round_;out vec4 color;
void main(){float r=length(gl_PointCoord-.5)*2.;color=tint*mix(1.,1.-smoothstep(.62,1.,r),round_);}`;

type Tool = { program: WebGLProgram; at: (name: string) => WebGLUniformLocation | null };
type Values = Record<string, number>;
type Stage = {
  gl: WebGL2RenderingContext;
  node: HTMLCanvasElement;
  plate: Tool;
  grain: Tool;
  w: number;
  h: number;
  dpr: number;
};

/**
 * Makes `box` a button that has to be held to delete something. It holds one <span> with the words.
 * `options` is read as it goes: send the button a "refresh" event after changing the words or colours.
 * Returns a function that takes it all away again.
 */
function mountHoldToDelete(box: HTMLButtonElement, options: HoldToDeleteOptions = {}): () => void {
  const words = box.querySelector("span")!;
  const first = words.textContent ?? "";
  const less = matchMedia("(prefers-reduced-motion: reduce)");
  const stop = new AbortController();
  const { signal } = stop;
  const part = (tag: "span" | "canvas", style: Partial<CSSStyleDeclaration>, home: Node = box) => {
    const node = document.createElement(tag);
    Object.assign(node.style, { position: "absolute", ...style });
    home.appendChild(node);
    return node;
  };
  const shell = part("span", { inset: "0" });
  const face = part("canvas", { maxWidth: "none" }, shell) as HTMLCanvasElement;
  const track = part("span", { inset: "0", overflow: "hidden", borderRadius: "inherit" });
  const bar = part(
    "span",
    {
      inset: "auto 0 0",
      height: "6px",
      background: RED,
      transform: "scaleX(0)",
      transformOrigin: "0 50%",
    },
    track,
  );
  const field = part("span", { left: "0", top: "0", zIndex: "10", pointerEvents: "none" });
  const status = part("span", {
    width: "1px",
    height: "1px",
    overflow: "hidden",
    clipPath: "inset(50%)",
  });
  for (const node of [shell, track, field]) node.setAttribute("aria-hidden", "true");
  status.setAttribute("role", "status");
  words.style.opacity = "0";

  let mode: "idle" | "wait" | "shut" | "born" = "idle";
  let [down, armed, touched, real, focused, done] = [false, false, false, false, false, false];
  let [px, py, start, timer, frame, last, time, t] = [0, 0, 0, 0, 0, 0, 0, 0];
  /** How far it is swallowed, from 0 to 1. */
  let [u, v] = [0, 0];
  let [hx, hy, rim, wave, waveAt, born, loose] = [0, 0, 0, 0, 0, 1, 0];
  let [flash, jet, tilt] = [0, 0, 0];
  let trail: Values[] = [];
  let answer: boolean | null = null;
  let [gone, told] = [false, false];
  let hint: string | null = null;
  let stage: Stage | null = null;

  // ---- the button at rest. The same picture is what the hole bends
  const upload = () => {
    if (!stage) return;
    const { gl, node, w } = stage;
    gl.pixelStorei(gl.UNPACK_PREMULTIPLY_ALPHA_WEBGL, true);
    gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, face);
    gl.generateMipmap(gl.TEXTURE_2D);
    node.style.left = `${(box.offsetWidth - w) / 2}px`;
  };
  const draw = () => {
    const [w, h] = [box.offsetWidth, box.offsetHeight];
    if (!w) return;
    const dpr = Math.min(devicePixelRatio || 1, 3);
    [face.width, face.height] = [(w + PAD * 2) * dpr, (h + PAD * 2) * dpr];
    Object.assign(face.style, {
      left: `${-PAD}px`,
      top: `${-PAD}px`,
      width: `${w + PAD * 2}px`,
      height: `${h + PAD * 2}px`,
    });
    const c = face.getContext("2d")!;
    const { fontWeight, fontSize, fontFamily } = getComputedStyle(words);
    c.scale(dpr, dpr);
    c.translate(PAD, PAD);
    c.fillStyle = options.color ?? "#27272A";
    c.beginPath();
    c.roundRect(0, 0, w, h, h / 2);
    c.fill();
    c.fillStyle = options.ink ?? "#FAFAFA";
    c.font = `${fontWeight} ${fontSize} ${fontFamily}`;
    c.textAlign = "center";
    c.fillText(words.textContent ?? "", w / 2, h / 2 + parseFloat(fontSize) * 0.35);
    upload();
  };
  const ring = () => {
    box.style.outline = focused && !stage && !done ? `2px solid ${RED}` : "none";
  };
  /** Puts the right words on the button, and tells screen readers. */
  const update = () => {
    const text = hint ?? options.label ?? first;
    if (words.textContent !== text) words.textContent = text;
    const spoken = done ? (options.doneLabel ?? "Deleted") : text;
    box.setAttribute("aria-label", spoken);
    status.textContent = done ? spoken : (hint ?? "");
    box.tabIndex = done ? -1 : 0;
    box.style.pointerEvents = done ? "none" : "";
    shell.style.transition = done
      ? `opacity ${less.matches ? 0.3 : 0}s`
      : `opacity ${less.matches ? 0.3 : 0.7}s`;
    shell.style.opacity = done ? "0" : "1";
    ring();
    draw();
    wake();
  };
  const tell = (text: string) => {
    hint = text;
    update();
    clearTimeout(timer);
    timer = window.setTimeout(() => {
      armed = false;
      hint = null;
      update();
    }, 1800);
  };

  // ---- space only exists while something happens in it. A page can have many of these buttons
  const build = () => {
    if (stage || less.matches) return;
    const node = document.createElement("canvas");
    const gl = node.getContext("webgl2", { premultipliedAlpha: true, antialias: false });
    if (!gl) return;
    const tool = (vertex: string, fragment: string): Tool | null => {
      const program = gl.createProgram()!;
      for (const [type, code] of [
        [gl.VERTEX_SHADER, vertex],
        [gl.FRAGMENT_SHADER, fragment],
      ] as const) {
        const shader = gl.createShader(type)!;
        gl.shaderSource(shader, code);
        gl.compileShader(shader);
        gl.attachShader(program, shader);
      }
      gl.bindAttribLocation(program, 0, "at");
      gl.linkProgram(program);
      if (!gl.getProgramParameter(program, gl.LINK_STATUS)) return null;
      const found = new Map<string, WebGLUniformLocation | null>();
      return {
        program,
        at: (name) => {
          if (!found.has(name)) found.set(name, gl.getUniformLocation(program, name));
          return found.get(name)!;
        },
      };
    };
    const [plate, grain] = [tool(QUAD, PLATE), tool(GRAIN, DOT)];
    if (!plate || !grain) return;
    gl.enable(gl.BLEND);
    gl.blendFunc(gl.ONE, gl.ONE_MINUS_SRC_ALPHA);
    gl.bindBuffer(gl.ARRAY_BUFFER, gl.createBuffer());
    gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1, -1, 3, -1, -1, 3]), gl.STATIC_DRAW);
    gl.enableVertexAttribArray(0);
    gl.vertexAttribPointer(0, 2, gl.FLOAT, false, 0, 0);
    gl.bindTexture(gl.TEXTURE_2D, gl.createTexture());
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR_MIPMAP_LINEAR);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
    // it never makes the page wider
    const r = box.getBoundingClientRect();
    const near = Math.min(r.left, document.documentElement.clientWidth - r.right);
    const side = Math.floor(clamp(near / (r.width / box.offsetWidth || 1), 6, ROOM));
    const [w, h] = [box.offsetWidth + side * 2, box.offsetHeight + ROOM * 2];
    const dpr = Math.min(devicePixelRatio || 1, 2);
    [node.width, node.height] = [w * dpr, h * dpr];
    Object.assign(node.style, {
      position: "absolute",
      top: `${-ROOM}px`,
      width: `${w}px`,
      height: `${h}px`,
      maxWidth: "none",
      pointerEvents: "none",
    });
    field.append(node);
    gl.viewport(0, 0, node.width, node.height);
    stage = { gl, node, plate, grain, w, h, dpr };
    ring();
    upload();
  };
  const drop = () => {
    if (!stage) return;
    stage.gl.getExtension("WEBGL_lose_context")?.loseContext();
    stage.node.remove();
    trail = [];
    stage = null;
    face.style.visibility = "";
    ring();
  };

  // ---- one picture
  const paint = () => {
    bar.style.transform = `scaleX(${stage ? 0 : clamp(u)})`;
    if (!stage) {
      face.style.opacity = mode === "wait" || mode === "shut" ? "0.35" : "1";
      return;
    }
    const { gl, node, plate, grain, w, h, dpr } = stage;
    const [fw, fh] = [face.offsetWidth, face.offsetHeight];
    const [cols, rows] = [Math.floor(fw / CELL), Math.floor(fh / CELL)];
    const values: Values = {
      dpr,
      rim,
      wave,
      waveAt,
      time,
      cols,
      loose,
      born,
      hx,
      hy,
      u: clamp(u),
      cell: CELL,
      far: Math.hypot(Math.abs(hx) + fw / 2, Math.abs(hy) + fh / 2),
      fall: mode === "shut" ? ease(t / 0.34) : 0,
      flash,
      gone: gone ? 1 : 0,
      jet,
      tilt,
      roll: -0.42 + Math.sin(time * 0.8) * 0.2,
    };
    // where everything was a moment ago
    trail.unshift(values);
    trail.length = Math.min(trail.length, 7);
    const shake = clamp(u) ** 3 * (mode === "idle" || mode === "wait" ? 2.4 : 0) + flash * 9;
    node.style.transform = `translate(${Math.sin(time * 83) * shake}px,${Math.cos(time * 71) * shake}px)`;
    gl.clearColor(0, 0, 0, 0);
    gl.clear(gl.COLOR_BUFFER_BIT);
    const set = ({ program, at }: Tool, all: Values) => {
      gl.useProgram(program);
      gl.uniform2f(at("size"), w, h);
      gl.uniform2f(at("faceSize"), fw, fh);
      gl.uniform2f(at("hole"), all.hx, all.hy);
      for (const name in all) gl.uniform1f(at(name), all[name]);
    };
    const plates = (layer: number) => {
      set(plate, { ...values, layer });
      gl.drawArrays(gl.TRIANGLES, 0, 3);
    };
    const grains = (side: number) => {
      for (let i = trail.length - 1; i >= 0; i--) {
        if (i % 2) continue;
        set(grain, { ...values, ...trail[i], cols, side, ghost: i / 8 });
        gl.drawArrays(gl.POINTS, 0, cols * rows);
      }
    };
    if (!(gone && mode === "born")) plates(0);
    grains(1);
    plates(1);
    grains(0);
    if (wave > 0.02 || flash > 0.01) plates(2);
    face.style.visibility = "hidden";
  };

  // ---- what happens
  const enter = (next: typeof mode) => {
    [mode, t] = [next, 0];
    box.dataset.state = next === "born" ? (gone ? "gone" : "back") : next;
  };
  const step = (dt: number) => {
    const calm = !stage;
    time += dt;
    t += dt;
    const q = 1 - Math.exp(-dt * 9);
    const [mw, mh] = [box.offsetWidth / 2 - 8, box.offsetHeight / 2 - 6];
    if (mode === "idle" && (down || u > 0.02)) {
      // it follows your finger
      hx += (clamp(px, -mw, mw) - hx) * q;
      hy += (clamp(py, -mh, mh) - hy) * q;
    }
    let goal = 0;
    if (mode === "idle") {
      if (down) {
        const pace = 1000 / Math.max(options.hold ?? 1700, 100);
        v += (pace - v) * (1 - Math.exp(-dt * 7));
        u += v * dt;
        if (u >= 1) finish();
      } else if (calm) {
        [u, v] = [Math.max(0, u - dt * 3), 0];
      } else {
        // like sand that settles: quick at first, then soft
        v += (-(u + 0.03) * 34 - v * 9) * dt;
        u += v * dt;
        if (u < 0) u = v = 0;
      }
      goal = u > 0.01 ? 5 + 21 * Math.sqrt(clamp(u)) + Math.sin(time * (9 + u * 14)) * u * 2.2 : 0;
      if (!down) goal *= clamp(u * 1.3);
    } else if (mode === "wait") {
      goal = 27 + Math.sin(time * 19) * 2.6;
      [hx, hy] = [hx * (1 - q * 0.6), hy * (1 - q * 0.6)];
      if (answer !== null && t > (calm ? 0.1 : 0.9)) enter("shut");
    } else if (mode === "shut") {
      if (t > (calm ? 0.02 : 0.42)) {
        [u, v, hx, hy, waveAt] = [0, 0, 0, 0, 4];
        born = calm ? 1 : 0;
        wave = flash = calm ? 0 : 1;
        trail = [];
        gone = done = answer === true;
        enter("born");
        if (!gone) hint = (options.hints ?? HINTS).failed;
        update();
      }
    } else {
      born = Math.min(born + dt / (gone ? 2.5 : 2), 1);
      const over = born === 1 && t > 0.3;
      if (over && gone && !told) {
        told = true;
        options.onGone?.();
      }
      const { resetAfter } = options;
      if (over && (!gone || (resetAfter !== undefined && t * 1000 > resetAfter))) {
        if (gone) hint = null;
        gone = told = done = false;
        enter("idle");
        update();
      }
    }
    // it closes faster than it opens, with a last gasp
    const shut = mode === "shut";
    const gasp = shut && t < 0.16 ? 20 : 0;
    rim += (goal + gasp - rim) * (1 - Math.exp(-dt * (shut ? (t < 0.16 ? 16 : 24) : 13)));
    if (rim < 0.25 && !goal) rim = 0;
    loose += ((mode === "idle" && !down ? 1 : 0) - loose) * (1 - Math.exp(-dt * 5));
    waveAt += dt * 520;
    wave *= Math.exp(-dt * 3.4);
    flash *= Math.exp(-dt * 7);
    const holding = mode === "idle" || mode === "wait";
    tilt += ((holding ? ease((u - 0.42) / 0.4) : 0) - tilt) * (1 - Math.exp(-dt * 9));
    const beams = mode === "wait" || (holding && u > 0.8) ? 1 : 0;
    jet += (beams - jet) * (1 - Math.exp(-dt * (shut ? 14 : 5)));
  };
  const tick = (now: number) => {
    frame = 0;
    // small steps, so a slow device doesn't make people hold for longer
    const dt = Math.min(last ? (now - last) / 1000 : 0, 0.12);
    const steps = Math.ceil(dt / 0.012);
    last = now;
    if (down && box.disabled) release();
    for (let i = 0; i < steps; i++) step(dt / steps);
    if (signal.aborted) return;
    paint();
    const still = !down && u < 0.004 && rim < 0.3 && born === 1 && wave < 0.02;
    if (still && (mode === "idle" || told)) {
      drop();
      if (mode === "idle" || options.resetAfter === undefined) {
        last = 0;
        return;
      }
    }
    if (!frame) frame = requestAnimationFrame(tick);
  };
  const wake = () => {
    if (!frame) frame = requestAnimationFrame(tick);
  };
  const finish = () => {
    if (mode !== "idle") return;
    build();
    [down, armed, u, v, answer] = [false, false, 1, 0, null];
    clearTimeout(timer);
    enter("wait");
    // a pretend hand never makes a phone buzz
    if (real) navigator.vibrate?.(12);
    Promise.resolve()
      .then(() => options.onDelete?.())
      .then(
        () => (answer = true),
        () => (answer = false),
      );
    wake();
  };
  const press = () => {
    if (box.disabled || mode !== "idle") return;
    down = true;
    start = performance.now();
    clearTimeout(timer);
    if (!stage) {
      build();
      [hx, hy] = [px, py];
    }
    wake();
  };
  const release = () => {
    if (!down) return;
    down = false;
    if (performance.now() - start < 220) tell((options.hints ?? HINTS).hold);
    wake();
  };

  // ---- a finger, a key, or a screen reader
  const aim = ({ clientX, clientY }: PointerEvent) => {
    const r = box.getBoundingClientRect();
    // a parent may have been scaled
    const scale = r.width / box.offsetWidth || 1;
    px = (clientX - r.left - r.width / 2) / scale;
    py = (clientY - r.top - r.height / 2) / scale;
  };
  const on = <K extends keyof HTMLElementEventMap>(
    type: K,
    act: (event: HTMLElementEventMap[K]) => void,
  ) => box.addEventListener(type, act, { signal });
  on("pointerdown", (event) => {
    if (event.button || (event.isTrusted && !event.isPrimary)) return;
    real = event.isTrusted;
    if (event.isTrusted) box.setPointerCapture(event.pointerId);
    touched = true;
    aim(event);
    press();
  });
  on("pointermove", (event) => {
    if (down) aim(event);
  });
  on("pointerup", release);
  on("pointercancel", () => {
    touched = false;
    release();
  });
  on("contextmenu", (event) => event.preventDefault());
  const isKey = (event: KeyboardEvent) => event.key === " " || event.key === "Enter";
  on("keydown", (event) => {
    if (!isKey(event)) return;
    event.preventDefault();
    if (event.repeat) return;
    [px, py] = [0, 0];
    press();
  });
  on("keyup", (event) => {
    if (!isKey(event)) return;
    // some browsers click on the way up
    event.preventDefault();
    release();
  });
  on("click", () => {
    // a screen reader cannot hold, so it presses twice
    if (touched) touched = false;
    else if (mode === "idle" && !box.disabled) {
      if (armed) finish();
      else {
        armed = true;
        tell((options.hints ?? HINTS).again);
      }
    }
  });
  on("focus", () => {
    focused = box.matches(":focus-visible");
    ring();
  });
  on("blur", () => {
    focused = false;
    ring();
    release();
  });
  box.addEventListener("refresh", update, { signal });

  const size = new ResizeObserver(draw);
  size.observe(box);
  enter("idle");
  update();
  // Web fonts can arrive late: write the words again once they are here.
  const { fontWeight, fontSize, fontFamily } = getComputedStyle(words);
  document.fonts?.load(`${fontWeight} ${fontSize} ${fontFamily}`).then(
    () => {
      if (!signal.aborted) draw();
    },
    () => {},
  );

  return () => {
    stop.abort();
    cancelAnimationFrame(frame);
    clearTimeout(timer);
    size.disconnect();
    drop();
    for (const node of [shell, track, field, status]) node.remove();
    words.textContent = options.label ?? first;
    words.style.opacity = "";
    box.style.outline = box.style.pointerEvents = "";
    box.removeAttribute("aria-label");
    box.removeAttribute("tabindex");
  };
}

/* React */

export function HoldToDelete({
  label = "Hold to delete",
  onDelete,
  onGone,
  doneLabel,
  hints,
  hold,
  resetAfter,
  color,
  ink,
  disabled,
  className,
  style,
}: HoldToDeleteOptions & {
  disabled?: boolean;
  className?: string;
  style?: CSSProperties;
}) {
  const button = useRef<HTMLButtonElement>(null);
  // The button reads this as it goes, so new settings don't start it again.
  const live = useRef<HoldToDeleteOptions>({});
  useEffect(() => {
    Object.assign(live.current, {
      label,
      onDelete,
      onGone,
      doneLabel,
      hints,
      hold,
      resetAfter,
      color,
      ink,
    });
  });
  useEffect(() => mountHoldToDelete(button.current!, live.current), []);
  useEffect(() => {
    button.current!.dispatchEvent(new Event("refresh"));
  }, [label, doneLabel, color, ink]);
  return (
    <button
      ref={button}
      data-slot="hold-to-delete"
      type="button"
      disabled={disabled}
      className={className}
      style={{
        position: "relative",
        boxSizing: "border-box",
        height: 64,
        padding: "0 32px",
        border: 0,
        borderRadius: 32,
        outline: "none",
        outlineOffset: 4,
        background: "none",
        color: ink ?? "#FAFAFA",
        fontFamily: "inherit",
        fontSize: 20,
        fontWeight: 600,
        lineHeight: 1,
        whiteSpace: "nowrap",
        cursor: disabled ? "not-allowed" : "pointer",
        opacity: disabled ? 0.5 : 1,
        touchAction: "none",
        userSelect: "none",
        WebkitUserSelect: "none",
        WebkitTouchCallout: "none",
        WebkitTapHighlightColor: "transparent",
        ...style,
      }}
    >
      {/* Only here for its size and for screen readers: what you see is a picture of it. */}
      <span>{label}</span>
    </button>
  );
}
