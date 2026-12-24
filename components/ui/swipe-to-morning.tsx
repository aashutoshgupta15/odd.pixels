"use client";

// Swipe to morning from Oddpixels
// Copyright (c) 2026 Aashutosh Gupta. MIT License: https://opensource.org/license/mit

import { type CSSProperties, useEffect, useRef } from "react";

interface SwipeToMorningOptions {
  /** Written into the fog with a finger. */
  label?: string;
  /** Shown on the clear glass. */
  doneLabel?: string;
  /** Called when the squeegee is all the way across. */
  onWake?: () => void;
  /** The glass fogs up again after this many milliseconds. Leave out to keep it clear. */
  resetAfter?: number;
  /** Holds everything still. */
  paused?: boolean;
}

/** How high the glass is, where the squeegee stops, and how far it sticks out. */
const [HIGH, END, OUT] = [128, 30, 44];
/** The fog is remembered on a coarse grid, one cell for every two pixels. */
const CELL = 2;
const LABEL = "Swipe to wake the town";
const HAND = "'Gochi Hand', 'Comic Sans MS', 'Segoe Print', cursive";
const TAU = Math.PI * 2;
const clamp = (n: number, low = 0, high = 1) => Math.min(Math.max(n, low), high);
const mix = (a: number, b: number, t: number) => a + (b - a) * t;
const ease = (n: number) => {
  const t = clamp(n);
  return t * t * (3 - 2 * t);
};
const rnd = (n: number) => {
  const x = Math.sin(n * 127.1 + 3.7) * 43758.5453;
  return x - Math.floor(x);
};
const sheet = (w: number, h: number) => {
  const node = document.createElement("canvas");
  [node.width, node.height] = [Math.max(1, Math.round(w)), Math.max(1, Math.round(h))];
  return node;
};

// ---- the town, in two layers, each painted once for the night and once for the morning
const WIDER = 24;
const town = (w: number, scale: number, day: boolean, far: boolean) => {
  const node = sheet((w + WIDER * 2) * scale, HIGH * scale);
  const c = node.getContext("2d")!;
  c.scale(scale, scale);
  c.translate(WIDER, HIGH - 112);
  const chimneys: [number, number][] = [];
  const hill = (base: number, high: number, seed: number, top: string, low: string) => {
    const g = c.createLinearGradient(0, base - high, 0, base + 18);
    g.addColorStop(0, top);
    g.addColorStop(1, low);
    c.fillStyle = g;
    c.beginPath();
    c.moveTo(-WIDER, 112);
    for (let x = -WIDER; x <= w + WIDER + 6; x += 6)
      c.lineTo(
        x,
        base -
          high * (0.5 + 0.32 * Math.sin(x * 0.017 + seed) + 0.18 * Math.sin(x * 0.041 + seed * 3)),
      );
    c.lineTo(w + WIDER + 6, 112);
    c.fill();
  };
  if (far) {
    hill(80, 34, 1, day ? "#F3C9C4" : "#2C4E84", day ? "#C9CBE6" : "#27477A");
    hill(90, 21, 4, day ? "#DDE6F7" : "#21406F", day ? "#A9C1E4" : "#1D3966");
    return { node, chimneys };
  }
  const tree = (x: number, y: number, h: number) => {
    for (let k = 0; k < 4; k++) {
      const top = y - h + k * h * 0.2;
      const half = h * (0.13 + k * 0.072);
      c.fillStyle = day ? "#2C6A5A" : "#123247";
      c.beginPath();
      c.moveTo(x, top);
      c.lineTo(x + half, top + h * 0.34);
      c.lineTo(x - half, top + h * 0.34);
      c.fill();
      c.fillStyle = day ? "#FFF4E4" : "#C4D8F0";
      c.beginPath();
      c.moveTo(x, top);
      c.lineTo(x + half * (day ? 1 : -1), top + h * 0.34);
      c.quadraticCurveTo(
        x + half * (day ? 0.45 : -0.45),
        top + h * 0.21,
        x + half * (day ? 0.1 : -0.1),
        top + h * 0.25,
      );
      c.fill();
    }
  };
  const ground = (x: number) => 95 - 3 * Math.sin(x * 0.013 + 1);
  for (let i = 0, x = -WIDER - 8; x < w + WIDER + 8; i++) {
    const wide = 32 + rnd(i * 3.3) * 20;
    const high = 21 + rnd(i * 4.7) * 13;
    const y = ground(x) + 3;
    if (rnd(i * 8.1) > 0.68) {
      tree(x + 14, y, 40 + rnd(i) * 18);
      tree(x + 32, y + 2, 30 + rnd(i * 2) * 12);
      x += 46;
      continue;
    }
    c.fillStyle = (
      day
        ? ["#D9564E", "#E89A4F", "#4F87C4", "#B567A6", "#E3785A"]
        : ["#7A3B3F", "#8A5A3C", "#3F5170", "#6B4A6E", "#A0654A"]
    )[Math.floor(rnd(i * 6.2) * 5)];
    c.fillRect(x, y - high, wide, high);
    // the side away from the light
    const shade = c.createLinearGradient(x, 0, x + wide, 0);
    shade.addColorStop(0, day ? "rgba(70,40,90,.34)" : "rgba(6,14,34,.42)");
    shade.addColorStop(1, day ? "rgba(255,214,150,.22)" : "rgba(6,14,34,.26)");
    c.fillStyle = shade;
    c.fillRect(x, y - high, wide, high);
    const roof = 11 + rnd(i * 2.2) * 6;
    c.fillStyle = day ? "#8A4B45" : "#1B2A47";
    c.fillRect(x + wide * 0.68, y - high - roof - 3, 5, 12);
    if (rnd(i * 5.1) > 0.35)
      chimneys.push([x + wide * 0.68 + 2.5, y - high - roof - 5 + HIGH - 112]);
    const cover = c.createLinearGradient(x, 0, x + wide, 0);
    cover.addColorStop(0, day ? "#D3DBF2" : "#C7DAF2");
    cover.addColorStop(1, day ? "#FFF3DC" : "#E9F3FD");
    c.fillStyle = cover;
    c.beginPath();
    c.moveTo(x - 3.5, y - high + 1.5);
    c.quadraticCurveTo(x + wide * 0.3, y - high - roof * 0.7, x + wide / 2, y - high - roof);
    c.quadraticCurveTo(x + wide * 0.7, y - high - roof * 0.7, x + wide + 3.5, y - high + 1.5);
    c.quadraticCurveTo(x + wide / 2, y - high + 4, x - 3.5, y - high + 1.5);
    c.fill();
    c.fillRect(x + wide * 0.68 - 1, y - high - roof - 4.5, 7, 2.6);
    const cols = Math.floor(wide / 11);
    for (let a = 0; a < cols; a++)
      for (let b = 0; b < (high > 27 ? 2 : 1); b++) {
        const [px, py] = [x + (wide - cols * 11) / 2 + a * 11 + 2.5, y - high + 6 + b * 11];
        const lamp = !day && rnd(i * 9 + a * 3 + b) > 0.2;
        if (lamp) {
          const g = c.createRadialGradient(px + 3, py + 3.5, 0, px + 3, py + 3.5, 13);
          g.addColorStop(0, "rgba(255,190,84,.5)");
          g.addColorStop(1, "rgba(255,190,84,0)");
          c.fillStyle = g;
          c.fillRect(px - 12, py - 12, 30, 31);
        }
        c.fillStyle = day ? "#CFE7FA" : lamp ? "#FFD98A" : "#1C2C4A";
        c.fillRect(px, py, 6, 7);
        c.fillStyle = day ? "rgba(255,255,255,.9)" : "rgba(60,30,20,.65)";
        c.fillRect(px + 2.6, py, 0.8, 7);
      }
    x += wide + 5 + rnd(i * 5.5) * 12;
  }
  const snow = c.createLinearGradient(0, 88, 0, 112);
  snow.addColorStop(0, day ? "#FFF6E4" : "#E9DDD8");
  snow.addColorStop(0.4, day ? "#FBE9DF" : "#B4C9E6");
  snow.addColorStop(1, day ? "#C6D4F0" : "#6E8DBB");
  c.fillStyle = snow;
  c.beginPath();
  c.moveTo(-WIDER, 112);
  for (let x = -WIDER; x <= w + WIDER + 6; x += 6) c.lineTo(x, ground(x));
  c.lineTo(w + WIDER + 6, 112);
  c.fill();
  // bulbs on a wire
  const wire = (x: number) =>
    112 - HIGH + 9 + 15 * Math.sin(((((x % 150) + 150) % 150) / 150) * Math.PI);
  c.strokeStyle = day ? "#5B5470" : "#0A1428";
  c.lineWidth = 1.1;
  c.beginPath();
  for (let x = -WIDER; x <= w + WIDER; x += 4) c.lineTo(x, wire(x + 40));
  c.stroke();
  for (let i = 0, x = 8 - 37; x < w + WIDER; x += 18.5, i++) {
    const y = wire(x + 40) + 3.5;
    const color = ["255,196,80", "255,96,84", "96,214,160", "120,184,255"][i % 4];
    if (!day) {
      const g = c.createRadialGradient(x, y, 0, x, y, 15);
      g.addColorStop(0, `rgba(${color},.75)`);
      g.addColorStop(0.3, `rgba(${color},.25)`);
      g.addColorStop(1, `rgba(${color},0)`);
      c.fillStyle = g;
      c.fillRect(x - 15, y - 15, 30, 30);
    }
    c.fillStyle = day ? `rgb(${color})` : "#FFF6E0";
    c.beginPath();
    c.ellipse(x, y, 2.1, 2.9, 0, 0, TAU);
    c.fill();
  }
  return { node, chimneys };
};

/** A drop: red and green say which way the glass bends, blue how thick it is. */
const makeDrop = () => {
  const node = sheet(64, 64);
  const c = node.getContext("2d")!;
  const data = c.createImageData(64, 64);
  for (let y = 0; y < 64; y++)
    for (let x = 0; x < 64; x++) {
      const [u, v] = [(x - 31.5) / 31, (y - 31.5) / 31];
      const r = Math.hypot(u, v);
      const i = (y * 64 + x) * 4;
      const deep = Math.sqrt(Math.max(0, 1 - r * r));
      data.data.set([127 + u * 127, 127 + v * 127, deep * 255, 255 * clamp((1 - r) * 4.5)], i);
    }
  c.putImageData(data, 0, 0);
  return node;
};

const VERTEX = `#version 300 es
in vec2 at;void main(){gl_Position=vec4(at,0.,1.);}`;
const FRAGMENT = `#version 300 es
precision highp float;
uniform sampler2D farN,farD,nearN,nearD,softN,softD,fog,words,water;
uniform vec2 size,smoke[7];
uniform float dpr,time,written,hour,pan,burst;
out vec4 color;
float hash(vec2 p){vec3 q=fract(vec3(p.xyx)*.1031);q+=dot(q,q.yzx+33.33);return fract((q.x+q.y)*q.z);}
float noise(vec2 p){vec2 i=floor(p),f=fract(p);f=f*f*(3.-2.*f);
  return mix(mix(hash(i),hash(i+vec2(1,0)),f.x),mix(hash(i+vec2(0,1)),hash(i+1.),f.x),f.y);}
vec2 sunAt(){return vec2(size.x*.76-pan*.2,mix(size.y*1.02,size.y*.3,smoothstep(.34,1.,hour)));}
vec3 three(vec3 a,vec3 b,vec3 c,float t){return mix(mix(a,b,clamp(t*2.,0.,1.)),c,clamp(t*2.-1.,0.,1.));}
// four skies: night, the blue hour, dawn, morning
vec3 sky(vec2 p){
  float y=clamp(p.y/(size.y*.84),0.,1.);
  vec3 a=three(vec3(.022,.055,.16),vec3(.07,.18,.36),vec3(.16,.33,.52),y);
  vec3 b=three(vec3(.07,.12,.36),vec3(.29,.28,.60),vec3(.80,.49,.62),y);
  vec3 c=three(vec3(.27,.36,.72),vec3(.93,.56,.60),vec3(1.,.77,.46),y);
  vec3 d=three(vec3(.17,.50,.92),vec3(.44,.72,.97),vec3(1.,.84,.60),y);
  float t=hour*3.;
  vec3 s=mix(mix(mix(a,b,smoothstep(0.,1.,t)),c,smoothstep(1.,2.,t)),d,smoothstep(2.,3.,t));
  float night=1.-smoothstep(.12,.45,hour);
  // northern lights
  float wave_=noise(vec2(p.x*.011+time*.05,time*.07))*34.+noise(vec2(p.x*.035-time*.09,3.))*13.;
  float up=p.y-10.-wave_*.8;
  float curtain=exp(-max(up,0.)/19.)*smoothstep(-26.,4.,up)*(.45+.55*noise(vec2(p.x*.11+wave_*.05,time*.35)));
  s+=mix(vec3(.10,.86,.56),vec3(.46,.30,.92),smoothstep(6.,-22.,up))*curtain*.62*night;
  vec2 id=floor(p/9.),at=(vec2(hash(id),hash(id+40.))*.8+.1)*9.;
  float star=1.-smoothstep(.2,1.,length(p-id*9.-at)/(.45+hash(id+9.)*.65));
  s+=star*step(.62,hash(id+70.))*night*(.6+.4*sin(time*2.+hash(id)*40.))*(1.-y);
  // the sun
  vec2 q=p-sunAt();
  float r=length(q),on=smoothstep(.36,.6,hour);
  float ray=.55+.45*sin(atan(q.y,q.x)*13.+time*.35)*sin(atan(q.y,q.x)*7.-time*.22);
  s+=vec3(1.,.62,.30)*exp(-r/mix(54.,30.,smoothstep(.7,1.,hour)))*on*mix(.75,.34,smoothstep(.7,1.,hour));
  s+=vec3(1.,.80,.50)*exp(-r/(90.+burst*160.))*ray*on*(mix(.24,.13,smoothstep(.7,1.,hour))+burst*.4);
  s=mix(s,vec3(1.,.80,.30),(1.-smoothstep(13.,16.5,r))*on*.9);
  s=mix(s,vec3(1.,.95,.70),(1.-smoothstep(11.6,13.,r))*on);
  // clouds with a lit belly
  float cl=smoothstep(.52,.86,noise(vec2(p.x*.017-time*.02,p.y*.052+2.))*.65+noise(vec2(p.x*.05-time*.03,p.y*.12))*.35);
  s=mix(s,mix(vec3(.16,.22,.42),mix(vec3(1.,.66,.60),vec3(1.,.98,.94),smoothstep(.7,1.,hour)),smoothstep(.15,.6,hour)),cl*.55);
  return s;
}
vec4 layer(sampler2D n,sampler2D d,vec2 p,float move,float t){
  vec2 uv=vec2((p.x+${WIDER}.+move)/(size.x+${WIDER * 2}.),p.y/size.y);
  uv=clamp(uv,.001,.999);
  return mix(texture(n,uv),texture(d,uv),t);
}
vec3 view(vec2 p){
  vec3 c=sky(p);
  float day=smoothstep(.36,.86,hour);
  vec4 f=layer(farN,farD,p,pan*.4,day);
  c=c*(1.-f.a)+f.rgb;
  // birds, once it is light
  for(int i=0;i<6;i++){
    float n=float(i);
    vec2 b=vec2(mod(time*(21.+n*1.3)+n*13.+hash(vec2(n,2.))*50.,size.x+260.)-110.,20.+n*4.5+sin(time*.8+n)*5.+hash(vec2(n,7.))*13.);
    vec2 q=p-b;float s=3.2+hash(vec2(n,4.))*1.5;
    float wing=abs(q.x)/s;
    float y=q.y+(wing-.35*wing*wing)*s*(.25+.75*sin(time*9.+n*2.));
    c=mix(c,vec3(.16,.16,.30),(1.-smoothstep(.35,1.1,abs(y)))*(1.-smoothstep(.85,1.,wing))*smoothstep(.74,.9,hour)*.9);
  }
  // smoke from the chimneys
  for(int i=0;i<7;i++){
    vec2 q=p-smoke[i]+vec2(pan,0.);
    float h=-q.y;
    if(h>0.&&h<64.&&smoke[i].y>0.){
      float x=q.x-h*.32-sin(h*.09-time*1.1+float(i)*2.)*h*.07;
      float puff=noise(vec2(x*.17+float(i)*9.,h*.13-time*1.5))*.7+noise(vec2(x*.4,h*.3-time*2.2))*.3;
      float a=(1.-smoothstep(.3,1.,abs(x)/(2.4+h*.2)))*smoothstep(.12,.62,puff)*(1.-h/64.)*smoothstep(0.,4.,h);
      c=mix(c,mix(vec3(.46,.55,.72),vec3(1.,.93,.88),day),a*.62);
    }
  }
  float t=day;
  vec4 n=layer(nearN,nearD,p,pan,t);
  // the first sun runs over the roofs
  n.rgb+=vec3(1.,.55,.24)*n.a*exp(-abs(p.x-sunAt().x)/150.)*smoothstep(.4,.68,hour)*(1.-smoothstep(.8,1.05,hour))*.3;
  n.rgb*=mix(.95+.05*sin(time*3.+floor(p.x/18.5)*2.1),1.,t);
  c=c*(1.-n.a)+n.rgb;
  float still=1.-smoothstep(.45,.85,hour);
  for(int i=0;i<3;i++){
    float k=float(i),s=mix(15.,30.,k/2.);
    vec2 q=p+vec2(sin(time*.5+k*2.+p.y*.03)*5.+k*31.+pan*(1.+k*.5),-time*(13.+k*9.));
    vec2 id=floor(q/s),at=(vec2(hash(id+k*7.),hash(id+k*7.+50.))*.7+.15)*s;
    float r=.65+k*.55;
    c=mix(c,vec3(1.),(1.-smoothstep(r*.5,r*1.5,length(q-id*s-at)))*step(.5,hash(id+90.))*.9*still);
  }
  return c+vec3(1.,.82,.5)*burst*.06;
}
void main(){
  vec2 p=vec2(gl_FragCoord.x,size.y*dpr-gl_FragCoord.y)/dpr;
  vec2 uv=p/size;
  float finger=texture(words,uv).a*smoothstep(0.,26.,written-p.x);
  float wiped=texture(fog,uv).r;
  float open=max(wiped,finger*.96);
  float grain=noise(p*.9)*.5+noise(p*2.3)*.5;
  float clouds=noise(p*.021+3.)*.6+noise(p*.06)*.4;
  float day=smoothstep(.3,.95,hour);
  vec3 blur=vec3(0.);
  for(int i=0;i<8;i++){
    float a=float(i)*.785;
    vec2 at=clamp(uv+vec2(cos(a),sin(a))*9./size,.01,.99);
    vec4 w=mix(texture(softN,at),texture(softD,at),day);
    blur+=w.rgb;
  }
  blur=blur/8.;
  // the fog ahead already knows that the sun is coming
  float far=length((p-sunAt())*vec2(1.,1.35));
  float dawn=smoothstep(.3,.62,hour);
  vec3 air=mix(vec3(.80,.87,.94),mix(vec3(.99,.84,.80),vec3(.99,.95,.88),smoothstep(.6,1.,hour)),dawn);
  float thick=.64+clouds*.2+(1.-uv.y)*.03;
  vec3 mist=mix(blur*1.1,air,thick)+(grain-.5)*.07;
  mist+=vec3(1.,.55,.18)*exp(-far/70.)*dawn*.42;
  float edge=smoothstep(.22,.7,open+(grain-.5)*.22);
  vec3 seen=view(p);
  // letters stay dark and whole
  float only=clamp(finger*1.3,0.,1.)*(1.-smoothstep(.15,.6,wiped));
  seen=mix(seen,seen*.2+mix(vec3(.04,.10,.23),vec3(.20,.08,.17),dawn)*.85,only);
  vec3 c=mix(mist,seen,edge);
  float rim=edge*(1.-edge)*4.;
  c=mix(c,c*.82+vec3(.02,.04,.07),rim*.5);
  vec4 w=texture(water,uv);
  if(w.a>.02){
    vec2 n=(w.rg-.5)*2.;
    float body=smoothstep(.34,.62,w.a);
    vec3 inside=view(p-n*vec2(26.,30.))*1.06+.03;
    inside*=1.-.5*pow(clamp(length(n),0.,1.),4.)*step(-.3,-n.y);
    vec3 to=normalize(mix(vec3(-.45,-.62,.6),vec3((sunAt()-p)/90.,.7),dawn));
    inside+=pow(clamp(dot(normalize(vec3(n,w.b+.15)),to),0.,1.),mix(26.,12.,dawn))*mix(vec3(.95),vec3(1.2,.95,.6),dawn)*(1.+burst);
    inside+=smoothstep(.45,.95,n.y)*.16;
    c=mix(c*(1.-.16*w.a),inside,body);
  }
  // when it is up, its light comes through the pane
  c+=vec3(1.,.74,.38)*exp(-far/(46.+burst*150.))*smoothstep(.62,1.,hour)*(.05+burst*.34);
  float glare=smoothstep(.0,.02,sin((p.x+p.y*.55)*.0125+.6)-.82)*.055;
  c+=glare*(1.-uv.y*.6);
  vec2 q=abs(p-size*.5)-size*.5+size.y*.5;
  float d=length(max(q,0.))+min(max(q.x,q.y),0.)-size.y*.5;
  c*=1.-.34*smoothstep(-13.,0.,d)*(1.2-uv.y*.7);
  c+=smoothstep(-2.4,-.8,d)*.18*uv.y;
  color=vec4(c,1.);
}`;
const PICTURES = [
  "farN",
  "farD",
  "nearN",
  "nearD",
  "softN",
  "softD",
  "fog",
  "words",
  "water",
] as const;
type Picture = (typeof PICTURES)[number];

/** The tool: a teak handle, brass, and a black rubber blade at x = 0. The handle can be shorter. */
const drawSqueegee = (c: CanvasRenderingContext2D, handle: number) => {
  const shadow = (on: boolean) => {
    c.shadowColor = on ? "rgba(4,14,34,.5)" : "transparent";
    [c.shadowBlur, c.shadowOffsetX, c.shadowOffsetY] = on ? [22, -3, 12] : [0, 0, 0];
  };
  const wood = c.createLinearGradient(0, -13, 0, 13);
  for (const [q, color] of [
    [0, "#8E4F22"],
    [0.16, "#E0A262"],
    [0.34, "#F0BC80"],
    [0.6, "#C47C3D"],
    [1, "#6B3614"],
  ] as const)
    wood.addColorStop(q, color);
  c.save();
  c.translate(-24, 0);
  c.scale(handle, 1);
  c.translate(24, 0);
  shadow(true);
  c.fillStyle = wood;
  c.beginPath();
  c.moveTo(-24, -7);
  c.bezierCurveTo(-38, -8, -44, -13, -60, -12.5);
  c.bezierCurveTo(-76, -12, -82, -8, -82, 0);
  c.bezierCurveTo(-82, 8, -76, 12, -60, 12.5);
  c.bezierCurveTo(-44, 13, -38, 8, -24, 7);
  c.fill();
  shadow(false);
  c.save();
  c.clip();
  c.strokeStyle = "rgba(92,44,14,.3)";
  c.lineWidth = 0.8;
  for (let i = 0; i < 6; i++) {
    c.beginPath();
    c.moveTo(-84, -9 + i * 3.7);
    c.bezierCurveTo(-64, -12 + i * 4.4, -46, -6 + i * 2.6, -22, -5 + i * 2);
    c.stroke();
  }
  c.fillStyle = "rgba(255,240,214,.5)";
  c.beginPath();
  c.ellipse(-59, -7.5, 17, 1.7, 0, 0, TAU);
  c.fill();
  c.restore();
  c.fillStyle = "#4A220A";
  c.beginPath();
  c.ellipse(-74, 0, 2.8 / handle, 2.8, 0, 0, TAU);
  c.fill();
  c.restore();
  const brass = (y0: number, y1: number) => {
    const g = c.createLinearGradient(0, y0, 0, y1);
    for (const [q, color] of [
      [0, "#7E5510"],
      [0.12, "#F7DA8A"],
      [0.3, "#D9A33A"],
      [0.55, "#FFEDB4"],
      [0.7, "#C98F28"],
      [1, "#6E470A"],
    ] as const)
      g.addColorStop(q, color);
    return g;
  };
  c.fillStyle = brass(-8.5, 8.5);
  c.beginPath();
  c.roundRect(-30, -8.5, 15, 17, 2.5);
  c.fill();
  shadow(true);
  c.fillStyle = "#15181D";
  c.beginPath();
  c.roundRect(-9, -47, 10, 94, [1.5, 3, 3, 1.5]);
  c.fill();
  c.fillStyle = brass(-45, 45);
  c.beginPath();
  c.roundRect(-18, -45, 13, 90, 3.5);
  c.fill();
  shadow(false);
  c.fillStyle = "rgba(255,250,226,.6)";
  c.fillRect(-16.5, -42, 1.6, 84);
  c.fillStyle = "rgba(70,40,0,.35)";
  c.fillRect(-7.4, -43, 2, 86);
  c.fillStyle = "rgba(255,255,255,.2)";
  c.fillRect(-0.8, -44, 1, 88);
  for (const y of [-31, 31]) {
    c.fillStyle = "#8A5C12";
    c.beginPath();
    c.arc(-12, y, 2.5, 0, TAU);
    c.fill();
    c.strokeStyle = "#FFE9A8";
    c.lineWidth = 0.9;
    c.beginPath();
    c.moveTo(-13.6, y - 1);
    c.lineTo(-10.4, y + 1);
    c.stroke();
  }
};

type Drop = {
  x: number;
  y: number;
  r: number;
  v: number;
  wait: number;
  long: number;
  trail: boolean;
};

/**
 * Puts the window into `box`, which holds one empty element with the slider role: the glass.
 * `options` is read as it goes: send the box a "refresh" event after changing the words or `paused`.
 * Returns a function that takes it all away again.
 */
function mountSwipeToMorning(box: HTMLElement, options: SwipeToMorningOptions = {}): () => void {
  const track = box.querySelector<HTMLElement>("[role=slider]")!;
  const less = matchMedia("(prefers-reduced-motion: reduce)");
  const stop = new AbortController();
  const { signal } = stop;
  const layer = <K extends "canvas" | "p">(tag: K, style: Partial<CSSStyleDeclaration>) => {
    const node = document.createElement(tag);
    node.setAttribute("aria-hidden", "true");
    Object.assign(node.style, { position: "absolute", pointerEvents: "none", ...style });
    track.append(node);
    return node;
  };
  const pane = layer("canvas", {
    inset: "0",
    width: "100%",
    height: "100%",
    borderRadius: "inherit",
  });
  const greeting = layer("p", {
    inset: "0",
    display: "grid",
    placeItems: "center",
    margin: "0",
    padding: "0 40px",
    background:
      "radial-gradient(closest-side,rgba(255,250,238,.74),rgba(255,248,232,.42) 55%,transparent)",
    color: "#14284F",
    fontWeight: "700",
    lineHeight: "1.25",
    letterSpacing: "-.02em",
    textAlign: "center",
  });
  const over = layer("canvas", { left: `${-OUT}px`, top: `${-OUT}px`, maxWidth: "none" });
  const t2 = over.getContext("2d")!;

  // ---- the glass
  const open = () => {
    const gl = pane.getContext("webgl2", { antialias: false });
    if (!gl) return null;
    const program = gl.createProgram()!;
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
    if (!gl.getProgramParameter(program, gl.LINK_STATUS)) return null;
    gl.useProgram(program);
    gl.bindBuffer(gl.ARRAY_BUFFER, gl.createBuffer());
    gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1, -1, 3, -1, -1, 3]), gl.STATIC_DRAW);
    gl.enableVertexAttribArray(0);
    gl.vertexAttribPointer(0, 2, gl.FLOAT, false, 0, 0);
    const found = new Map<string, WebGLUniformLocation | null>();
    const at = (name: string) => {
      if (!found.has(name)) found.set(name, gl.getUniformLocation(program, name));
      return found.get(name)!;
    };
    PICTURES.forEach((name, i) => {
      gl.activeTexture(gl.TEXTURE0 + i);
      gl.bindTexture(gl.TEXTURE_2D, gl.createTexture());
      for (const [key, value] of [
        [gl.TEXTURE_MIN_FILTER, gl.LINEAR],
        [gl.TEXTURE_MAG_FILTER, gl.LINEAR],
        [gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE],
        [gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE],
      ])
        gl.texParameteri(gl.TEXTURE_2D, key, value);
      gl.uniform1i(at(name), i);
    });
    return { gl, at };
  };
  const glass = open();
  const load = (name: Picture, node: TexImageSource, clear = false) => {
    if (!glass) return;
    const { gl } = glass;
    gl.pixelStorei(gl.UNPACK_PREMULTIPLY_ALPHA_WEBGL, clear);
    gl.activeTexture(gl.TEXTURE0 + PICTURES.indexOf(name));
    gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, node);
  };
  /** Without WebGL: the town at night and by day, and the writing. */
  const simple: Record<string, HTMLCanvasElement> = {};

  const drop = makeDrop();
  let [W, dpr, id, last, time, busy] = [0, 1, 0, 0, 0, 0];
  /** Where the squeegee rests. */
  let start = 104;
  let [seen, real, auto, pen] = [true, false, false, false];
  let hand: { dx: number; y0: number } | null = null;
  /** Where the hand wants the blade, and how far up or down it pushes. */
  let [to, push] = [start, 0];
  let pencil = [0, 0];
  let [cols, rows] = [0, 0];
  let grid = new Float32Array();
  let bytes = new Uint8Array();
  /** Soft clouds from 0 to 1, so that fog never comes or goes evenly. */
  let patch = new Float32Array();
  /** Seconds that a drawing is safe from new fog. */
  let safe = new Float32Array();
  let water = sheet(1, 1);
  let drops: Drop[] = [];
  /** Places under the letters, where water gathers. */
  let feet: { x: number; y: number }[] = [];
  let beads: { y: number; r: number }[] = [];
  let mode: "ready" | "clear" | "fogging" = "ready";
  let [x, v, lean, vLean, lift, t, written, hour] = [start, 0, 0, 0, 0, 0, 0, 0];
  let [breath, wet, drip, away, burst, shown] = [0, 0, 1.4, 0, 0, 0];

  /** Tells the page and screen readers how far it is. */
  const report = () => {
    const done = mode === "clear";
    const label = options.label ?? LABEL;
    const doneLabel = options.doneLabel ?? "Good morning";
    box.dataset.state = mode;
    track.tabIndex = done ? -1 : 0;
    track.setAttribute("aria-label", label);
    track.setAttribute("aria-valuemin", "0");
    track.setAttribute("aria-valuemax", "100");
    track.setAttribute("aria-valuenow", String(done ? 100 : shown));
    track.setAttribute("aria-valuetext", done ? doneLabel : `${shown}%`);
    track.setAttribute("aria-disabled", String(done));
    track.style.cursor = done ? "" : "crosshair";
    greeting.textContent = doneLabel;
    Object.assign(greeting.style, {
      opacity: done ? "1" : "0",
      filter: done || less.matches ? "none" : "blur(6px)",
      translate: done || less.matches ? "none" : "0 6px",
      transition: done
        ? "opacity .7s .3s, filter .7s .3s, translate .7s .3s"
        : "opacity .5s, filter 0s .5s, translate 0s .5s",
    });
  };

  // ---- what is behind the glass, and what is written on it
  const layout = () => {
    if (track.clientWidth === W) return;
    W = track.clientWidth;
    if (!W) return;
    // a narrow window gets a shorter handle, so there is room to write
    const rest = W < 340 ? 74 : 104;
    if (x === start) x = rest;
    if (to === start) to = rest;
    start = rest;
    dpr = Math.min(devicePixelRatio || 1, 2);
    [pane.width, pane.height] = [W * dpr, HIGH * dpr];
    glass?.gl.viewport(0, 0, pane.width, pane.height);
    const sharp = Math.min(devicePixelRatio || 1, 3);
    [over.width, over.height] = [(W + OUT * 2) * sharp, (HIGH + OUT * 2) * sharp];
    Object.assign(over.style, { width: `${W + OUT * 2}px`, height: `${HIGH + OUT * 2}px` });
    t2.setTransform(sharp, 0, 0, sharp, OUT * sharp, OUT * sharp);
    greeting.style.fontSize = W < 480 ? "27px" : "40px";
    for (const day of [false, true]) {
      const [far, near] = [town(W, dpr, day, true), town(W, dpr, day, false)];
      load(day ? "farD" : "farN", far.node, true);
      load(day ? "nearD" : "nearN", near.node, true);
      if (glass && !day) {
        const every = Math.ceil(near.chimneys.length / 7);
        const pick = near.chimneys.filter((_, i) => i % every === 0);
        const smoke = Array.from({ length: 7 }, (_, i) => pick[i] ?? [0, -99]).flat();
        glass.gl.uniform2fv(glass.at("smoke"), smoke);
      }
      // small and smaller again is a blur
      let small = sheet(W, HIGH);
      const c = small.getContext("2d")!;
      const g = c.createLinearGradient(0, 0, 0, HIGH);
      g.addColorStop(0, day ? "#5FAAF2" : "#0A1A3C");
      g.addColorStop(0.8, day ? "#FFE2B4" : "#3D5F96");
      c.fillStyle = g;
      c.fillRect(0, 0, W, HIGH);
      for (const { node } of [far, near]) c.drawImage(node, -WIDER, 0, W + WIDER * 2, HIGH);
      simple[day ? "day" : "night"] = small;
      for (const size of [4, 9, 18]) {
        const next = sheet((W * 1.2) / size, (HIGH * 1.2) / size);
        const d = next.getContext("2d")!;
        d.imageSmoothingQuality = "high";
        d.drawImage(small, 0, 0, next.width, next.height);
        small = next;
      }
      load(day ? "softD" : "softN", small);
    }
    water = sheet(W * 1.5, HIGH * 1.5);
    const [a, b] = [Math.ceil(W / CELL), Math.ceil(HIGH / CELL)];
    if (a !== cols) {
      [cols, rows, grid, bytes] = [a, b, new Float32Array(a * b), new Uint8Array(a * b)];
      [patch, safe] = [new Float32Array(a * b), new Float32Array(a * b)];
      const smooth = (px: number, py: number) => {
        const [i, j] = [Math.floor(px), Math.floor(py)];
        const [u, k] = [ease(px - i), ease(py - j)];
        const at = (q: number, n: number) => rnd(q * 7.31 + n * 41.7);
        return mix(mix(at(i, j), at(i + 1, j), u), mix(at(i, j + 1), at(i + 1, j + 1), u), k);
      };
      for (let j = 0; j < b; j++)
        for (let i = 0; i < a; i++)
          patch[j * a + i] =
            smooth(i / 15, j / 13) * 0.6 +
            smooth(i / 5 + 9, j / 5) * 0.28 +
            rnd(i * 3.7 + j * 91.3) * 0.12;
      if (mode === "clear") grid.fill(1);
      drops = Array.from({ length: Math.round(W / 26) }, (_, i) => ({
        x: rnd(i * 3.1) * W,
        y: rnd(i * 4.3) * HIGH,
        r: 1.3 + rnd(i * 5.7) * 1.7,
        v: 0,
        wait: 1e9,
        long: 1,
        trail: false,
      }));
    }
    write();
    paint();
    wake();
  };
  const write = () => {
    if (!W) return;
    const node = sheet(W * 2, HIGH * 2);
    const c = node.getContext("2d")!;
    c.scale(2, 2);
    const narrow = start < 100;
    const room = W - start - (narrow ? 40 : 60);
    const parts = (options.label ?? LABEL).split(" ");
    c.font = `42px ${HAND}`;
    const long = (words: string) => c.measureText(words).width || 1;
    /** Breaks the words into this many lines, as evenly as it can. */
    const split = (from: number, count: number): string[] => {
      if (count === 1) return [parts.slice(from).join(" ")];
      let best: string[] = [];
      for (let i = from + 1; i <= parts.length - count + 1; i++) {
        const lines = [parts.slice(from, i).join(" "), ...split(i, count - 1)];
        if (!best.length || Math.max(...lines.map(long)) < Math.max(...best.map(long)))
          best = lines;
      }
      return best;
    };
    let lines = split(0, 1);
    let size = Math.min(42, (42 * room) / long(lines[0]));
    // the first way to write it that is large enough to read
    for (const [count, most] of [
      [2, 36],
      [3, 29],
    ]) {
      if (size >= (count === 2 ? 30 : 24) || parts.length < count) break;
      const next = split(0, count);
      const fits = Math.min(most, (42 * room) / Math.max(...next.map(long)));
      if (fits > size) [lines, size] = [next, fits];
    }
    c.font = `${size}px ${HAND}`;
    c.textBaseline = "middle";
    c.lineJoin = c.lineCap = "round";
    feet = [];
    lines.forEach((line, row) => {
      let x = start + (narrow ? 14 : 22) + (room - long(line)) / 2;
      const middle = HIGH / 2 + 2 + (row - (lines.length - 1) / 2) * size * 0.98;
      // no two letters of a finger stand quite the same
      [...line].forEach((char, i) => {
        c.save();
        c.translate(x, middle + (rnd(i * 3) - 0.5) * 3);
        c.rotate((rnd(i * 7) - 0.5) * 0.1);
        c.lineWidth = size * 0.034;
        c.strokeText(char, 0, 0);
        c.fillText(char, 0, 0);
        c.restore();
        const wide = long(char);
        if (char.trim() && row === lines.length - 1)
          feet.push({ x: x + wide * (0.3 + rnd(i) * 0.4), y: middle + size * 0.26 });
        x += wide;
      });
    });
    simple.words = node;
    load("words", node);
  };

  // ---- fog and water
  /** Takes the fog away around a point. */
  const wipe = (px: number, py: number, r: number, amount = 1, keep = 0) => {
    const [x0, x1] = [
      Math.max(0, Math.floor((px - r) / CELL)),
      Math.min(cols - 1, Math.ceil((px + r) / CELL)),
    ];
    const [y0, y1] = [
      Math.max(0, Math.floor((py - r) / CELL)),
      Math.min(rows - 1, Math.ceil((py + r) / CELL)),
    ];
    for (let j = y0; j <= y1; j++)
      for (let i = x0; i <= x1; i++) {
        const far = Math.hypot((i + 0.5) * CELL - px, (j + 0.5) * CELL - py) / r;
        const want = amount * clamp((1 - far) * (keep ? 1.7 : 2.6));
        const k = j * cols + i;
        if (grid[k] < want) grid[k] = want;
        if (keep && want > 0.3) safe[k] = keep;
      }
  };
  const run = (px: number, py: number, r: number, wait = 0) => {
    if (drops.length < 90) drops.push({ x: px, y: py, r, v: 0, wait, long: 1, trail: true });
  };
  /** Everything the blade went over since the last frame. */
  const pull = (from: number, until: number) => {
    const slope = Math.tan((lean * Math.PI) / 180);
    const middle = HIGH / 2 + lift;
    for (let j = 0; j < rows; j++) {
      const y = (j + 0.5) * CELL;
      // the rubber leaves a thin line here and there
      const line = rnd(j * 1.31) > 0.955 ? 0.4 : 1;
      const shift = (middle - y) * slope;
      const ragged = from <= start + 3 ? patch[j * cols + 40] * 16 - 6 : 5;
      const a = Math.floor((from - shift - ragged) / CELL);
      const b = Math.floor((until - shift) / CELL);
      for (let i = Math.max(0, a); i <= Math.min(cols - 1, b); i++) {
        const k = j * cols + i;
        if (grid[k] < line) grid[k] = line;
      }
    }
    drops = drops.filter((one) => {
      const hit = one.x > from - 7 && one.x < until + 1;
      if (hit) wet = Math.min(wet + one.r * 0.02, 1);
      return !hit;
    });
    wet = Math.min(1, wet + Math.max(0, until - from) / (W * 0.8));
    if (Math.random() < (until - from) * 0.045)
      run(
        from - 8 - Math.random() * 12,
        12 + Math.random() * 70,
        1.4 + Math.random() * 1.8,
        0.3 + Math.random() * 2.5,
      );
  };
  /** A finger draws in the fog. */
  const draw = (px: number, py: number) => {
    if (mode !== "ready") return;
    const [ox, oy] = pencil;
    const far = Math.hypot(px - ox, py - oy);
    for (let i = 0; i <= Math.ceil(far / 2); i++) {
      const q = far ? Math.min((i * 2) / far, 1) : 0;
      wipe(mix(ox, px, q), mix(oy, py, q), 5.2, 1, 14);
    }
    // it pushes water in front of it
    drops = drops.filter((one) => Math.hypot(one.x - px, one.y - py) > 8);
    if (Math.random() < far * 0.012)
      run(px + (Math.random() - 0.5) * 4, py + 5, 1.6 + Math.random(), 0.5 + Math.random() * 2);
    pencil = [px, py];
    wake();
  };

  // ---- time
  const finish = () => {
    [mode, t, hand, auto, pen] = ["clear", 0, null, false, false];
    for (const bead of beads)
      if (bead.r > 2) run(Math.min(x + 3, W - 24), bead.y, bead.r * 0.9, Math.random() * 0.5);
    [beads, wet] = [[], 0];
    report();
    // a pretend hand never makes a phone buzz
    if (real) navigator.vibrate?.(12);
    options.onWake?.();
  };
  const step = (dt: number) => {
    const calm = less.matches;
    time += dt;
    t += dt;
    const from = x;
    const end = W - END;
    let goal = to;
    if (hand) auto = false;
    else if (mode === "ready" && !auto) {
      // it slides home, and the fog comes back behind it
      goal = to = start;
      push = 0;
      // now and then it nudges, to show the way
      const beat = (time % 4.2) - 3.4;
      if (!calm && x < start + 14 && beat > 0 && beat < 0.7 && written > W)
        goal += Math.sin((beat / 0.7) * Math.PI) * 12;
    }
    if (mode === "clear") goal = end + (t > 0.18 ? 190 : 6);
    if (mode === "fogging") goal = start;
    const k = hand ? 900 : auto ? 160 : mode === "clear" ? 70 : 120;
    v += ((goal - x) * k - v * 2 * Math.sqrt(k) * 0.92) * dt;
    x += v * dt;
    if (calm && !hand) [x, v] = [goal, 0];
    lift += (push - lift) * (1 - Math.exp(-dt * 16));
    vLean += ((clamp(v * 0.011, -7, 9) - lean) * 260 - vLean * 20) * dt;
    lean += vLean * dt;
    if (mode === "clear") away = clamp((t - 0.12) / 0.4);
    if (mode === "ready" && x > from + 0.02) pull(from, Math.min(x, W + 8));
    if (mode === "clear" && t < 0.5) pull(from, x + 40);
    if (mode === "ready") {
      // where the blade is, is what time it is
      const far = clamp((x - start) / (end - start));
      const want = far * 0.9;
      hour += (want - hour) * (1 - Math.exp(-dt * (want > hour ? 9 : 2.6)));
      const now = Math.round(far * 20) * 5;
      if (now !== shown) {
        shown = now;
        report();
      }
      if (x >= end - 5) finish();
    }
    if (mode === "clear") {
      hour += (1 - hour) * (1 - Math.exp(-dt * 3));
      burst = calm ? 0 : t < 0.35 ? ease(t / 0.35) : Math.exp(-(t - 0.35) * 1.5);
    } else burst *= Math.exp(-dt * 4);
    if (mode === "ready" && !hand && !auto) {
      // fog grows back in patches, slower on what was wiped just now
      for (let n = 0; n < grid.length; n++)
        if (safe[n] > 0) safe[n] -= dt;
        else if (grid[n] > 0) grid[n] = Math.max(0, grid[n] - dt * (0.12 + patch[n] * 1.05));
    } else if (hand || auto) {
      // the thin lines of water even out
      for (let n = 0; n < grid.length; n++)
        if (grid[n] > 0.3 && grid[n] < 1) grid[n] = Math.min(1, grid[n] + dt * 0.55);
    } else if (mode === "clear" && t > 0.25) {
      // what the blade could not reach melts away
      for (let n = 0; n < grid.length; n++)
        if (grid[n] < 1) grid[n] = Math.min(1, grid[n] + dt * (0.25 + patch[n] * 1.5));
    }
    if (mode === "fogging") {
      // somebody breathes on it
      breath += dt / 1.5;
      const r = ease(breath) * (W * 0.62 + 200);
      for (let j = 0; j < rows; j++)
        for (let i = 0; i < cols; i++) {
          const n = j * cols + i;
          const far =
            Math.hypot((i + 0.5) * CELL - W / 2, ((j + 0.5) * CELL - HIGH / 2) * 1.7) +
            patch[n] * 90;
          if (far < r) grid[n] = Math.max(0, grid[n] - dt * 2.1);
        }
      hour *= Math.exp(-dt * 2.2);
      if (breath > 1.3) {
        [mode, breath, written, to, shown] = ["ready", 0, 0, start, 0];
        grid.fill(0);
        safe.fill(0);
        report();
      }
    }
    const { resetAfter } = options;
    if (mode === "clear" && resetAfter !== undefined && t * 1000 > resetAfter) {
      [mode, t, breath, x, v, away, written, shown] = ["fogging", 0, 0, -60, 0, 0, 0, 0];
      report();
    }
    // a finger writes, from left to right
    if (mode === "ready") written = calm ? W + 99 : Math.min(W + 99, written + dt * W * 0.72);
    // water that ran together under a letter
    drip -= dt;
    if (mode === "ready" && written > W && drip < 0 && feet.length && !calm) {
      const foot = feet[Math.floor(Math.random() * feet.length)];
      if (foot.x > x + 10) run(foot.x, foot.y, 1.7 + Math.random() * 0.8, 0.2);
      drip = 1.1 + Math.random() * 1.8;
    }
    // and water in front of the blade
    if (mode === "ready") {
      if (!beads.length) beads = Array.from({ length: 11 }, (_, i) => ({ y: 16 + i * 9.6, r: 0 }));
      if (!hand && !auto) wet *= Math.exp(-dt * 2);
      beads.forEach((bead, i) => {
        const want = wet * (1.5 + rnd(i * 2.7) * 4.6 + (i / 11) * 2.6);
        bead.r += (want - bead.r) * (1 - Math.exp(-dt * 7));
        if (bead.r > 6.4 && Math.random() < dt * 0.5) {
          run(x + 5, bead.y, bead.r * 0.62);
          bead.r *= 0.3;
        }
      });
    }
    for (const one of drops) {
      if (one.wait > 0) {
        one.wait -= dt;
        one.r += one.trail ? dt * 0.35 : 0;
        continue;
      }
      // it stops, and slips, and stops again
      const slip = Math.sin(time * 3.1 + one.x) > -0.35 ? 1 : 0.12;
      one.v += ((26 + one.r * 15) * slip - one.v) * (1 - Math.exp(-dt * 5));
      one.y += one.v * dt;
      one.x += Math.sin(one.y * 0.16 + one.x) * dt * 5;
      one.long += (1 + one.v * 0.011 - one.long) * (1 - Math.exp(-dt * 6));
      one.r = Math.max(1.1, one.r - one.v * dt * 0.006);
      if (one.trail && mode !== "fogging") wipe(one.x, one.y - 1, one.r * 1.25, 0.95);
    }
    drops = drops.filter((one) => one.y < HIGH + 10);
  };

  // ---- one picture
  const squeegee = () => {
    t2.clearRect(-OUT, -OUT, W + OUT * 2, HIGH + OUT * 2);
    if (away >= 1) return;
    t2.save();
    t2.globalAlpha = 1 - ease((away - 0.35) / 0.65);
    t2.translate(x, HIGH / 2 + lift - ease(away) * 22);
    t2.rotate((lean * Math.PI) / 180 + ease(away) * 0.35);
    const s = hand ? 1.16 : 1.13;
    t2.scale(s, s);
    drawSqueegee(t2, start < 100 ? 0.55 : 1);
    t2.restore();
  };
  /** The same window without WebGL: no drops, and no drawing in the fog. */
  const plain = () => {
    const c = pane.getContext("2d");
    if (!c) return;
    c.setTransform(dpr, 0, 0, dpr, 0, 0);
    c.globalAlpha = 1;
    c.drawImage(simple.night, 0, 0);
    c.globalAlpha = clamp(hour);
    c.drawImage(simple.day, 0, 0);
    if (mode === "clear") return;
    const from = x > start + 3 ? x : 0;
    c.save();
    c.beginPath();
    c.rect(from, 0, W, HIGH);
    c.clip();
    c.globalAlpha = 0.85;
    c.fillStyle = "#C9D6E0";
    c.fillRect(from, 0, W, HIGH);
    c.globalAlpha = 1;
    c.drawImage(simple.words, 0, 0, W, HIGH);
    c.restore();
  };
  const paint = () => {
    if (!W) return;
    squeegee();
    if (!glass) {
      plain();
      return;
    }
    const { gl, at } = glass;
    const c = water.getContext("2d")!;
    c.setTransform(1.5, 0, 0, 1.5, 0, 0);
    c.clearRect(0, 0, W, HIGH);
    for (const { x, y, r, long } of drops)
      c.drawImage(drop, x - r, y - r * long * 1.15, r * 2, r * 2 * long * 1.1);
    if (mode === "ready") {
      const slope = Math.tan((lean * Math.PI) / 180);
      for (const { y, r } of beads)
        if (r > 0.7)
          c.drawImage(
            drop,
            x + (HIGH / 2 + lift - y) * slope - r * 0.5,
            y - r * 1.35,
            r * 1.8,
            r * 2.7,
          );
    }
    load("water", water);
    for (let n = 0; n < grid.length; n++) bytes[n] = grid[n] * 255;
    gl.activeTexture(gl.TEXTURE0 + PICTURES.indexOf("fog"));
    gl.pixelStorei(gl.UNPACK_PREMULTIPLY_ALPHA_WEBGL, false);
    gl.pixelStorei(gl.UNPACK_ALIGNMENT, 1);
    gl.texImage2D(gl.TEXTURE_2D, 0, gl.R8, cols, rows, 0, gl.RED, gl.UNSIGNED_BYTE, bytes);
    gl.pixelStorei(gl.UNPACK_ALIGNMENT, 4);
    gl.uniform2f(at("size"), W, HIGH);
    for (const [name, value] of [
      ["dpr", dpr],
      ["time", less.matches ? 4 : time],
      ["written", mode === "ready" ? written : -99],
      ["hour", hour],
      ["pan", (0.5 - clamp((x - start) / (W - start - END))) * -22],
      ["burst", burst],
    ] as const)
      gl.uniform1f(at(name), value);
    gl.drawArrays(gl.TRIANGLES, 0, 3);
  };
  const tick = (now: number) => {
    id = 0;
    if (!seen || !W) return;
    // small steps, so a slow device is not left behind
    const dt = options.paused || !last ? 0 : Math.min((now - last) / 1000, 0.1);
    last = now;
    const steps = Math.ceil(dt / 0.017);
    for (let i = 0; i < steps; i++) step(dt / steps);
    if (signal.aborted) return;
    paint();
    // with reduced motion there is nothing to watch once all the fog is back
    const waits = mode === "fogging" || (mode === "clear" && options.resetAfter !== undefined);
    const still = less.matches && !hand && !waits && now - busy > 9000;
    if (options.paused || still) last = 0;
    else if (!id) id = requestAnimationFrame(tick);
  };
  const again = () => {
    if (!id) id = requestAnimationFrame(tick);
  };
  const wake = () => {
    busy = performance.now();
    again();
  };

  // ---- a hand. Places are worked out by hand, because a parent may have been scaled
  const where = ({ clientX, clientY }: MouseEvent) => {
    const r = track.getBoundingClientRect();
    const scale = r.width / W || 1;
    return [(clientX - r.left) / scale, (clientY - r.top) / scale];
  };
  const onTool = (px: number) => px > x - start && px < x + 20;
  box.addEventListener(
    "pointerdown",
    (event) => {
      if (event.button || options.paused || mode !== "ready") return;
      if (event.isTrusted && !event.isPrimary) return;
      const [px, py] = where(event);
      if (px < 0 || py < 0 || px > W || py > HIGH) return;
      real = event.isTrusted;
      if (real) track.setPointerCapture(event.pointerId);
      // on the squeegee it is taken, on the glass it draws
      if (onTool(px)) {
        [hand, to] = [{ dx: x - px, y0: py }, x];
        track.style.cursor = "grabbing";
      } else {
        [pen, pencil] = [true, [px, py]];
        draw(px, py);
      }
      wake();
    },
    { signal },
  );
  box.addEventListener(
    "pointermove",
    (event) => {
      const [px, py] = where(event);
      if (pen) {
        const all = event.getCoalescedEvents?.() ?? [];
        for (const one of all.length ? all : [event]) {
          const [ax, ay] = where(one);
          draw(ax, ay);
        }
      } else if (hand) {
        to = clamp(px + hand.dx, start, W - END);
        push = clamp((py - hand.y0) * 0.2, -7, 7);
        wake();
      } else if (mode === "ready") track.style.cursor = onTool(px) ? "grab" : "crosshair";
    },
    { signal },
  );
  for (const type of ["pointerup", "pointercancel", "lostpointercapture"])
    box.addEventListener(
      type,
      () => {
        if (!hand && !pen) return;
        [hand, pen] = [null, false];
        if (mode === "ready") track.style.cursor = "grab";
        wake();
      },
      { signal },
    );
  const KEYS: Record<string, number> = {
    ArrowRight: 0.12,
    ArrowUp: 0.12,
    ArrowLeft: -0.12,
    ArrowDown: -0.12,
    PageUp: 0.3,
    PageDown: -0.3,
    End: 1,
    Home: -1,
    Enter: 1,
    " ": 1,
  };
  track.addEventListener(
    "keydown",
    (event) => {
      const by = KEYS[event.key];
      if (!by || options.paused || mode !== "ready") return;
      event.preventDefault();
      real = event.isTrusted;
      to = clamp((auto ? to : x) + by * (W - start - END), start, W - END);
      [push, auto] = [0, true];
      wake();
    },
    { signal },
  );
  track.addEventListener(
    "focus",
    () => {
      if (track.matches(":focus-visible")) track.style.outline = "3px solid #3B82F6";
    },
    { signal },
  );
  track.addEventListener("blur", () => (track.style.outline = "none"), { signal });

  const refresh = () => {
    // a window that is held from the start is already written on
    if (options.paused && !time) written = 1e4;
    report();
    write();
    paint();
    last = 0;
    wake();
  };
  const size = new ResizeObserver(layout);
  const eye = new IntersectionObserver(([entry]) => {
    [seen, last] = [entry.isIntersecting, 0];
    if (seen) again();
  });
  refresh();
  layout();
  size.observe(track);
  eye.observe(box);
  box.addEventListener("refresh", refresh, { signal });
  less.addEventListener("change", refresh, { signal });
  // The handwriting can arrive late: write again once it is here.
  document.fonts?.load(`40px ${HAND}`).then(
    () => {
      if (signal.aborted) return;
      write();
      paint();
    },
    () => {},
  );

  return () => {
    stop.abort();
    cancelAnimationFrame(id);
    size.disconnect();
    eye.disconnect();
    glass?.gl.getExtension("WEBGL_lose_context")?.loseContext();
    for (const node of [pane, greeting, over]) node.remove();
  };
}

/* React */

export function SwipeToMorning({
  label = LABEL,
  doneLabel = "Good morning",
  onWake,
  resetAfter,
  paused = false,
  className,
  style,
}: SwipeToMorningOptions & {
  className?: string;
  style?: CSSProperties;
}) {
  const frame = useRef<HTMLDivElement>(null);
  // The window reads this as it goes, so new settings don't start it again.
  const live = useRef<SwipeToMorningOptions>({});
  useEffect(() => {
    Object.assign(live.current, { label, doneLabel, onWake, resetAfter, paused });
  });
  useEffect(() => mountSwipeToMorning(frame.current!, live.current), []);
  useEffect(() => {
    frame.current!.dispatchEvent(new Event("refresh"));
  }, [label, doneLabel, paused]);
  return (
    <div
      ref={frame}
      data-slot="swipe-to-morning"
      className={className}
      style={{
        boxSizing: "border-box",
        width: "100%",
        maxWidth: 640,
        padding: 9,
        borderRadius: 73,
        background: "linear-gradient(#FFFFFF, #EFEBE2 45%, #D3CCBE)",
        boxShadow:
          "0 1px 0 #FFF inset, 0 -2px 3px rgba(120,104,78,.35) inset, 0 2px 3px rgba(40,34,24,.25), 0 22px 40px -14px rgba(40,34,24,.5)",
        ...style,
      }}
    >
      <div
        role="slider"
        tabIndex={0}
        aria-label={label}
        aria-valuemin={0}
        aria-valuemax={100}
        aria-valuenow={0}
        style={{
          position: "relative",
          height: HIGH,
          borderRadius: HIGH / 2,
          outline: "none",
          outlineOffset: 13,
          background: "#C9D6E0",
          boxShadow: "0 2px 5px rgba(30,30,40,.55), 0 0 0 1px rgba(90,76,54,.35)",
          touchAction: "pan-y",
          userSelect: "none",
          WebkitUserSelect: "none",
          WebkitTouchCallout: "none",
          WebkitTapHighlightColor: "transparent",
        }}
      />
    </div>
  );
}
