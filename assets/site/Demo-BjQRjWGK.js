import{r as e}from"./rolldown-runtime-XKyaHtl9.js";import{n as t,t as n}from"./jsx-runtime-C3cWAN_r.js";import{B as r,F as i,P as a,_ as o,a as s,c,d as l,f as u,h as d,i as f,it as p,nt as m,o as h,p as g,q as _,r as v,s as y,st as b,t as x,tt as S,u as C}from"./LiveView-DOXLmoHA.js";import{t as w}from"./Slider-CsTK2bi2.js";import{n as T}from"./useSize-BWNuymGA.js";import{n as E}from"./tinyc-Dn7QmM0n.js";import{r as D,t as O}from"./stats-D2aHeKhO.js";var k=e(t(),1),A=`#include <stdint.h>\r
\r
// Machine fault detector: listens to a motor and says what is wrong with it.\r
//\r
// A damaged ball bearing knocks. Each knock makes the housing ring far above the frequencies of the machine itself,\r
// and the rhythm of the knocks tells which part is damaged. So the code follows the loudness of the ringing (its\r
// envelope), measures the rhythm at multiples of the shaft speed, and lets a small neural network judge the pattern.\r
//\r
// Written for a microcontroller: no libraries, no dynamic memory, about 3 KB of working memory.\r
\r
#define DECIMATE 8       // 8000 samples a second in, 1000 a second kept\r
#define LENGTH   256     // kept samples for one decision: a quarter of a second\r
#define ORDERS   48      // rhythms measured, from 0.25 to 12 knocks for each turn of the shaft\r
#define INPUTS   52\r
#define HIDDEN   16\r
#define CLASSES  4       // healthy, out of balance, outer ring, inner ring\r
#define TWO_PI   6.2831853f\r
\r
static float envelope[LENGTH];   // how loud the ringing is\r
static float motion[LENGTH];     // the slow movement of the housing\r
static float window[LENGTH];\r
static uint16_t count = 0;\r
static uint8_t phase = 0;\r
static float last = 0.0f;\r
static float loudness = 0.0f;\r
static float slow = 0.0f;\r
\r
int8_t inputs[INPUTS];\r
int32_t scores[CLASSES];\r
\r
void restart(void) {\r
  count = 0;\r
  phase = 0;\r
}\r
\r
// Called for each sample. The difference between neighbors keeps the ringing and removes the hum.\r
void push(int16_t sample) {\r
  float x = sample;\r
  float edge = x - last;\r
  last = x;\r
  if (edge < 0.0f) edge = -edge;\r
  loudness += (edge - loudness) * 0.2f;\r
  slow += (x - slow) * 0.2f;\r
  phase++;\r
  if (phase == DECIMATE) {\r
    phase = 0;\r
    if (count < LENGTH) {\r
      envelope[count] = loudness;\r
      motion[count] = slow;\r
      count++;\r
    }\r
  }\r
}\r
\r
uint8_t is_ready(void) { return count == LENGTH; }\r
\r
// Cosine for 0 to two pi, with an error below 0.00002.\r
static float cosine(float x) {\r
  float sign = 1.0f;\r
  if (x > 3.1415927f) x = TWO_PI - x;\r
  if (x > 1.5707963f) { x = 3.1415927f - x; sign = -1.0f; }\r
  float q = x * x;\r
  return sign * (1.0f - q * (0.49999997f - q * (0.04166650f - q * (0.0013885f - q * 0.0000243f))));\r
}\r
\r
// Logarithm to base 2, accurate to about 0.01: enough for a feature that becomes one byte.\r
static float logarithm(float x) {\r
  float e = 0.0f;\r
  if (x < 0.0000001f) x = 0.0000001f;\r
  while (x >= 2.0f) { x = x * 0.5f; e += 1.0f; }\r
  while (x < 1.0f) { x = x * 2.0f; e -= 1.0f; }\r
  x -= 1.0f;\r
  return e + x * (1.4354f - x * (0.6803f - x * 0.2449f));\r
}\r
\r
static int8_t to_byte(float x) {\r
  if (x > 127.0f) return 127;\r
  if (x < -127.0f) return -127;\r
  return (int8_t)x;\r
}\r
\r
// Energy of one rhythm in \`window\`, with Goertzel's method: one multiplication and two additions for each sample.\r
static float rhythm(float hertz) {\r
  float c = 2.0f * cosine(TWO_PI * hertz * 0.001f);\r
  float a = 0.0f;\r
  float b = 0.0f;\r
  for (uint16_t i = 0; i < LENGTH; i++) {\r
    float t = window[i] + c * a - b;\r
    b = a;\r
    a = t;\r
  }\r
  return (a * a + b * b - c * a * b) / 4096.0f;\r
}\r
\r
// Turns a quarter of a second of vibration into 52 bytes that no longer depend on speed or loudness.\r
static void describe(float turns_per_second) {\r
  float mean = 0.0f;\r
  float middle = 0.0f;\r
  float power = 0.0f;\r
  uint16_t i;\r
  for (i = 0; i < LENGTH; i++) { mean += envelope[i]; middle += motion[i]; }\r
  mean = mean / 256.0f;\r
  middle = middle / 256.0f;\r
  if (mean < 1.0f) mean = 1.0f;\r
\r
  for (i = 0; i < LENGTH; i++) {\r
    float shape = 0.5f - 0.5f * cosine(TWO_PI * (float)i / 256.0f);   // fades in and out, so that the ends do not click\r
    window[i] = (envelope[i] / mean - 1.0f) * shape;\r
    motion[i] = (motion[i] - middle) * shape;\r
    power += motion[i] * motion[i];\r
  }\r
  for (i = 0; i < ORDERS; i++) inputs[i] = to_byte(12.0f * (logarithm(rhythm(turns_per_second * 0.25f * (float)(i + 1))) + 6.0f));\r
\r
  for (i = 0; i < LENGTH; i++) window[i] = motion[i] * 0.002f;\r
  for (i = 0; i < 3; i++) inputs[ORDERS + i] = to_byte(8.0f * logarithm(rhythm(turns_per_second * (float)(i + 1))));\r
  inputs[ORDERS + 3] = to_byte(8.0f * (logarithm(mean) - 7.0f));\r
}\r
\r
// Learned by build.py from simulated motors. Do not edit by hand.\r
#define SHIFT 7\r
static const int8_t WEIGHT1[INPUTS * HIDDEN] = {\r
  -4, -5, 1, -37, 0, 6, -1, 2, 5, 1, 5, -58, -4, -1, -9, -16, -5, 6, -5, -40,\r
  0, -4, -6, -33, -8, 1, 4, 1, -6, 10, 6, 13, 5, 2, -12, -7, -5, -3, -4, -9,\r
  6, 1, 1, 0, -4, 9, 3, 0, 127, -12, -21, -127, 1, -5, 4, 7, 0, -1, 3, -1,\r
  -6, -6, 9, -76, 3, -1, -10, 10, -10, -5, -2, 9, -8, -3, -5, -1, 1, 0, -5, 4,\r
  2, -9, 6, 4, -4, 0, -11, 15, -10, -4, 2, 1, 2, -5, -9, -5, -9, -4, 0, 1,\r
  127, -23, -14, -82, -3, -3, -2, -12, 0, -2, -3, -2, -2, 1, -3, 41, 10, -5, -4, -13,\r
  -3, -3, 1, -20, 3, -2, -3, 7, 16, 2, -3, -4, -4, 0, -2, -3, 3, -1, -3, 1,\r
  13, 2, -6, -3, 0, -4, -2, 0, 4, -2, -8, 8, -127, 2, -6, 32, -6, -6, -7, 26,\r
  -10, -3, 1, 0, -7, 0, 0, 11, -15, 0, -4, 22, 2, -4, 1, 37, -10, -6, -3, 21,\r
  -5, -3, -2, -2, 3, 1, -5, 0, -2, -6, -3, 10, -5, 0, 5, 2, 1, -5, 9, -4,\r
  -3, -2, 1, -5, -127, -5, 0, 94, -3, -6, 4, -15, -3, 0, -4, -1, -2, -5, -8, 66,\r
  1, -3, 2, -13, 0, -1, 3, -20, 7, -6, 1, 22, 22, -4, -4, 1, -5, -2, -1, -5,\r
  5, 2, -6, 4, 11, 4, -5, -6, 1, 0, 5, -1, -1, 1, -1, -3, 127, 3, -5, 33,\r
  -1, 1, 1, -30, 8, -4, 2, -7, 6, -4, 2, -49, -2, 5, -6, -14, -9, 4, -10, -33,\r
  1, -1, -2, -23, -6, -1, -5, 4, -4, 3, 4, 0, 4, 8, -7, -7, -12, -2, -6, -4,\r
  1, 1, -3, 1, -6, 0, -1, 3, 121, -6, -14, -127, -6, -1, 8, -7, -1, 8, 8, 6,\r
  1, 2, 1, -1, 6, -1, -3, 4, -4, 1, 7, 5, 10, -4, 2, 0, -3, -3, 5, 4,\r
  -2, -4, -5, 11, 1, 0, -1, -2, -6, -3, 8, 4, -1, -1, 8, 9, 11, 5, 7, 2,\r
  -7, -6, 8, -4, -4, -3, -3, -30, 4, 1, -5, -4, -5, 4, 1, 20, 5, -2, 0, -9,\r
  -5, -1, 0, -31, 0, 0, 1, 1, 13, -1, -3, -7, -1, -4, -1, -4, -2, 4, 0, 2,\r
  10, 3, -1, -7, -1, -2, -5, 1, -2, 2, 1, 8, -127, -5, -7, -42, -11, 1, -5, 18,\r
  -6, 3, -4, 4, 1, -2, 2, -2, 7, 0, -4, 8, -1, -5, 5, 21, 0, 4, 0, 19,\r
  2, 1, -8, 4, 0, -1, -1, 0, -1, -8, 3, -3, 6, 4, 12, 6, -4, -7, 3, 6,\r
  -5, -8, 1, -2, 127, 1, -5, 48, 2, -2, 0, -6, 11, 10, 11, 10, -6, 6, 6, -3,\r
  7, -2, 4, 3, 10, -2, -4, 6, 6, 7, 6, 0, 8, -5, 4, 7, 9, -2, -3, 6,\r
  -4, -5, -5, -2, 1, -3, -1, -6, 8, 0, -3, 4, -4, 9, 8, -6, -4, -3, -2, -2,\r
  -7, -5, -1, -15, -1, -2, 0, -1, -5, 2, 0, 19, 3, -4, -3, -10, 0, -1, -1, -14,\r
  5, -4, -1, 5, 4, 0, -3, -1, -4, 0, -4, -3, 0, -3, 1, 0, 12, -1, -3, -4,\r
  1, -2, -3, 2, -2, 1, -3, 1, -127, 1, 3, 17, -13, 0, -14, 24, -2, -6, -10, -1,\r
  -1, -7, -13, 85, 8, 6, -6, 7, -5, -2, -8, 23, 1, 7, 9, 64, 20, -1, -5, 5,\r
  -16, -12, -3, 6, -6, -3, 1, 34, 18, 8, 5, 8, -11, -6, -4, 3, -8, -5, -6, 9,\r
  -63, -11, 9, 91, 1, -1, 0, -9, 1, 5, 2, -1, -1, 1, 2, -18, -2, -5, -8, -4,\r
  -1, 1, 0, -4, 4, 2, -2, -10, -7, 2, -2, 1, -1, -1, -4, 3, -2, 7, 1, -6,\r
  -6, 3, -2, -2, 1, 0, 1, 1, -6, 0, 4, -1, -127, -1, -4, -54, -2, -4, 9, -2,\r
  9, 10, -4, -2, 3, -6, 5, -2, -2, -5, 6, -3, -5, 0, -3, -7, 6, -1, 9, 9,\r
  -4, -3, -1, 8, 2, -1, 8, 11, 9, -5, 0, 1, 10, -2, -3, 2, 0, 6, 3, -3,\r
  9, 8, 4, -6, 6, 9, 5, -6, -3, -11, -10, 75, -5, -9, -4, -1, -3, -8, 9, -47,\r
  -18, 0, 5, 66, -12, -11, 19, 127, -15, -3, -3, 34, -23, -12, -4, 6, 0, 5, -6, 6,\r
  -6, 3, 4, 8, -12, 17, 20, 23, -4, 0, 5, 16, 0, 2, -1, -14, -95, -11, -10, 64,\r
  2, -2, -6, 13, -4, 2, -3, 2, -4, -4, 4, -51, -4, 0, 1, 17, -8, -3, 9, 24,\r
  -1, -2, 6, 2, -16, -1, 0, 6, 0, -4, 0, 6, -3, 1, -1, -3, -12, -1, 8, 15,\r
  0, 0, -1, 9, -7, -1, -4, -8, -127, -10, -10, -21\r
};\r
static const int32_t BIAS1[HIDDEN] = {\r
  -1132, -472, 969, 1427, 1014, -1615, -232, 295,\r
  1549, -403, -115, 1601, -178, -571, 876, 509\r
};\r
static const int8_t WEIGHT2[CLASSES * HIDDEN] = {\r
  8, 14, 9, -2, -64, 15, -6, 32, -96, -9, 25, -92, 56, 0, -55, 39,\r
  30, 50, -107, -127, 85, 40, -17, -55, 90, 0, -114, -51, -93, 3, -69, -87,\r
  -46, -92, 40, 8, 50, -54, 5, 41, -21, 4, 45, 75, -2, 4, -53, -53,\r
  -40, -5, -16, 38, -110, -44, 0, -25, 24, -12, -7, 42, 8, 7, 62, 56\r
};\r
static const int32_t BIAS2[CLASSES] = {\r
  1092, 524, -936, -113\r
};\r
\r
\r
// Two layers, whole numbers only. Returns the class with the highest score.\r
uint8_t decide(float turns_per_second) {\r
  int16_t hidden[HIDDEN];\r
  uint8_t best = 0;\r
  uint16_t i;\r
  uint8_t j;\r
  uint8_t k;\r
  describe(turns_per_second);\r
  for (j = 0; j < HIDDEN; j++) {\r
    int32_t sum = BIAS1[j];\r
    for (i = 0; i < INPUTS; i++) sum += (int32_t)WEIGHT1[j * INPUTS + i] * inputs[i];\r
    sum = sum >> SHIFT;\r
    if (sum < 0) sum = 0;\r
    if (sum > 255) sum = 255;\r
    hidden[j] = (int16_t)sum;\r
  }\r
  for (k = 0; k < CLASSES; k++) {\r
    int32_t sum = BIAS2[k];\r
    for (j = 0; j < HIDDEN; j++) sum += (int32_t)WEIGHT2[k * HIDDEN + j] * hidden[j];\r
    scores[k] = sum;\r
    if (scores[k] > scores[best]) best = k;\r
  }\r
  restart();\r
  return best;\r
}\r
`,j=8e3,M=[`healthy`,`imbalance`,`outer`,`inner`],N={balls:8,ratio:.2375},P={outer:N.balls/2*(1-N.ratio),inner:N.balls/2*(1+N.ratio),cage:(1-N.ratio)/2};function F(e){let t=D(e.seed),n=O(t),r=1/j,i=[2100+500*t(),3150+450*t()].map(e=>({a:0,b:0,c:Math.cos(2*Math.PI*e*r),s:Math.sin(2*Math.PI*e*r),d:Math.exp(-125e-6/(.0011+8e-4*t()))})),a=e.fault===`outer`?P.outer:e.fault===`inner`?P.inner:0,o=.75+.5*t(),s=100+t()*20,c=t()*6.28,l=4+3*t(),u=t(),d=t(),f=0,p=0,m=0;return h=>{let g=new Int16Array(h);for(let _=0;_<h;_++){let h=e.speed*(1+.004*Math.sin(2*Math.PI*.7*f+c));u+=h*r,f+=r;let v=2*Math.PI*u,y=l*o*(1+(e.fault===`imbalance`?9*e.damage:0))*Math.sin(v)+2*Math.sin(2*v+1)+1.5*Math.sin(3*v+2)+2.5*Math.sin(2*Math.PI*s*f);if(d+=a*h*r,a&&d>=1){d-=1+.025*n();let r=e.fault===`inner`?Math.max(.12,.5+.62*Math.cos(v)):1,a=e.damage*62*o*r*(.85+.3*t());i[0].a+=a,i[1].a+=a*.7}for(let e of i){let t=e.d*(e.a*e.c-e.b*e.s);e.b=e.d*(e.a*e.s+e.b*e.c),e.a=t,y+=e.b}p=.97*p+.25*n(),m*=.985,t()<9e-4*e.noise&&(m+=26*e.noise*(t()+.4)),y+=2.4*n()*(1+3.2*e.noise)+5*p+m*Math.sin(2*Math.PI*1500*f),g[_]=Math.max(-32768,Math.min(32767,Math.round(y*60)))}return g}}var I=2048,L=class{p;constructor(e){this.p=new E(e)}hear(e,t){this.p.call(`restart`);for(let t of e)this.p.call(`push`,[t]);let n=this.p.call(`decide`,[t]),r=M.map((e,t)=>this.p.read(`scores`,t)),i=Math.max(...r),a=r.map(e=>Math.exp((e-i)/4200)),o=a.reduce((e,t)=>e+t,0);return{fault:M[n],sure:a[n]/o,scores:r,rhythm:Array.from({length:48},(e,t)=>this.p.read(`inputs`,t))}}};function R(e,t,n,i,a=96){let o=e.map(([e,t])=>new b(e,t)),s=t.clone();s.side=2;let c=v(f(new r(o,a,n,i),s)),l=new m(new S(o));for(let e of[n,n+i])c.add(f(l,s,[0,0,0],[0,e-Math.PI/2,0]));return c}function z({shell:e=15265263,cap:t=13149803,dark:n=4608347}={}){let r=C(e,{roughness:.4}),m=C(t,{roughness:.38}),b=C(n,{roughness:.55}),x=l(13620440,.24),w=l(10068392,.34),T=l(15133421,.12),E=C(1382427,{roughness:.7}),D=e=>s(v(e),[0,0,0],[0,0,-Math.PI/2]),O=new a;O.add(D(f(o([[0,-2.1],[1.32,-2.1,.06],[1.32,1.3,.05],[1.2,1.3],[1.2,1.25],[0,1.25]]),r)));let k=new S;k.moveTo(-.035,0),k.lineTo(-.02,.3),k.lineTo(.02,.3),k.lineTo(.035,0),k.closePath();let A=c(k,2.9,.008,4);for(let e=0;e<40;e++){let t=e/40*Math.PI*2;if(Math.sin(t)>.9||Math.sin(t)<-.86)continue;let n=f(A,r);n.rotation.set(0,Math.PI/2,0),O.add(s(v(s(v(n),[-.4,1.3,0])),[0,0,0],[t-Math.PI/2,0,0]))}O.add(f(g(1.25,.62,1.05,.07),r,[-.45,1.66,0]),f(g(1.17,.05,.97,.02),m,[-.45,1.985,0])),O.add(s(v(d(4,.62,.05,x,0)),[-.45,2.02,0],[0,.72,0]),f(y(.16,.3,.03),b,[-.45,1.62,.62],[Math.PI/2,0,0]),f(u(.12,.08,.1,.01),E,[-.45,1.62,.8],[Math.PI/2,0,0])),O.add(f(g(1,.42,.02,.005),w,[-.5,.42,1.63],[-.26,0,0]));for(let e of[-1.5,.7])for(let t of[-1,1])O.add(f(g(.62,.16,.95,.04),r,[e,-1.62,t*1.02]),f(g(.2,.62,.62,.05),r,[e,-1.36,t*.82]),f(y(.12,.12,.02,6),x,[e,-1.5,t*1.26]));O.add(f(g(3.5,.14,3.2,.04),b,[-.4,-1.77,0])),O.add(D(f(o([[1.36,-2.95],[1.5,-2.85,.1],[1.5,-2,.03],[1.44,-2],[1.44,-2.8,.08],[1.3,-2.88]]),b)));for(let e=0;e<6;e++)O.add(D(f(u(1.4-e*.22,1.33-e*.22,.05,.01),b,[0,-2.9,0])));for(let e=0;e<4;e++)O.add(s(v(f(g(.045,2.8,.06,.01),b)),[-2.9,0,0],[e*Math.PI/4,0,0]));let j=Math.PI*.02,M=Math.PI*1.42;O.add(D(R([[.98,1.3],[1.36,1.3],[1.36,1.5],[1.22,1.62],[1.16,2.16],[.98,2.16],[.98,1.3]],r,j,M)));let N=D(R([[.82,1.52],[.97,1.52],[.97,2],[.82,2],[.82,1.9],[.86,1.84],[.875,1.76],[.86,1.68],[.82,1.62],[.82,1.52]],x,j,M,128));O.add(N);let P=v(f(y(.2,.26,.03,6),x),f(y(.17,.2,.03),b,[0,.2,0]),f(y(.045,.03,.005),new _({color:5226928,emissive:5226928,emissiveIntensity:1.5}),[.09,.31,0]));O.add(s(P,[1.42,1.5,0],[0,0,-.35])),h(O);let F=new a;F.add(D(f(o([[0,-2.6],[.24,-2.6,.02],[.24,-2.1],[.46,-2.1],[.46,2.12,.02],[.38,2.12,.02],[.38,3.35,.05],[0,3.35]]),T)),f(g(.75,.13,.16,.04),w,[2.82,.37,0])),F.add(D(f(o([[.46,1.52],[.62,1.52,.015],[.62,1.62],[.585,1.68],[.57,1.76],[.585,1.84],[.62,1.9],[.62,2,.015],[.46,2]],128),x)));for(let e=0;e<9;e++)F.add(s(v(f(g(.36,.9,.05,.015),b,[0,.72,0],[0,.5,0])),[-2.5,0,0],[e/9*Math.PI*2,0,0]));h(F);let I=new a,L=[],z=l(13081164,.32);for(let e=0;e<8;e++){let t=e/8*Math.PI*2,n=f(new p(.146,40,28),T,[1.76,.722*Math.cos(t),.722*Math.sin(t)]);L.push(n),I.add(n)}I.add(D(f(u(.755,.69,.03,.006,96),z,[0,1.62,0])),D(f(u(.755,.69,.03,.006,96),z,[0,1.9,0])));let B=C(2757648,{roughness:.95,clearcoat:0}),V=new i(1,2),H=V.attributes.position;for(let e=0;e<H.count;e++){let t=.72+.4*Math.abs(Math.sin(e*12.9898)*43758.5453%1);H.setXYZ(e,H.getX(e)*t,H.getY(e)*t,H.getZ(e)*t)}V.computeVertexNormals();let U=f(V,B),W=f(V,B),G=f(g(.2,.26,.42,.04),C(11880506,{roughness:.5}),[3,.5,0]);F.add(W,G);let K=v(O,F,I,U),q=(e,t)=>{let n=.05+.12*t;U.visible=e===`outer`,W.visible=e===`inner`,G.visible=e===`imbalance`,U.scale.set(n*1.3,n*.3,n),U.position.set(1.76,-.866*Math.cos(.42),.866*Math.sin(.42)),U.rotation.x=-.42,W.scale.set(n*1.3,n*.3,n),W.position.set(1.76,.578,0),G.scale.setScalar(.6+.6*t)};return q(`healthy`,0),K.userData={turn:(e,t)=>{F.rotation.x=-e,I.rotation.x=-e*t,L.forEach(t=>{t.rotation.x=e*2.1})},setDamage:q,fixed:O,rotor:F,sensor:[1.42,1.5,0],bearing:[1.76,0,0]},K}var B={eye:[8.6,3.4,9.4],look:[.35,-.1,0],fov:24,width:8,floor:5.4,floorY:-1.84,span:5,polar:[.5,1.5],key:[5,7,6]};function V(e,t){let{THREE:n,scene:r}=e,i=z({shell:15265263,cap:13149803,dark:4608347}),a=window.matchMedia(`(prefers-reduced-motion: reduce)`).matches;r.add(i);let o=new n.Mesh(new n.TorusGeometry(1,.02,10,80),new n.MeshBasicMaterial({color:13149803,transparent:!0,opacity:0}));o.rotation.y=Math.PI/2,o.position.set(1.76,0,0),r.add(o);let s=`healthy`,c=0,l=25,u=0,d=0,f=0,p=()=>{};e.onTick(e=>{if(a)return!1;let t=e*l/25;u+=t*2*Math.PI,i.userData.turn(u,P.cage);let n=s===`outer`?P.outer:s===`inner`?P.inner:0;d+=n*t,d>=1&&(d%=1,f=1,p()),f=Math.max(0,f-e*4.5),o.scale.setScalar(.95+(1-f)*1.1),o.material.opacity=f*(.25+.6*c);let r=s===`imbalance`?.035*c:0;return i.position.set(f*.012*c*Math.sin(d*60),r*Math.cos(u),r*Math.sin(u)),!0}),t({set(t,n,r){s=t,c=n,l=r,i.userData.setDamage(t,n),e.touch()},onKnock(e){p=e}})}var H=n(),U=[{id:`healthy`,name:`Healthy`},{id:`outer`,name:`Damage the outer ring`},{id:`inner`,name:`Damage the inner ring`},{id:`imbalance`,name:`Put it out of balance`}],W={healthy:`This motor is healthy.`,outer:`The outer ring of the bearing is damaged.`,inner:`The inner ring of the bearing is damaged.`,imbalance:`The shaft is out of balance.`},G={healthy:`Nothing to do.`,outer:`Order a bearing, and replace it at the next planned stop.`,inner:`Order a bearing, and replace it at the next planned stop.`,imbalance:`Clean the fan, and balance the rotor.`};function K({v:e}){let[t,n]=T(700),r=(n-8)/48,i=e=>4+(e/.25-.5)*r,a=e=>Math.max(2,(e+100)/200*130),o=[[P.outer,`outer ring`],[P.inner,`inner ring`]],s=e=>o.find(([t])=>[1,2].some(n=>Math.abs(e-t*n)<.13));return(0,H.jsx)(`div`,{ref:t,children:(0,H.jsxs)(`svg`,{width:n,height:190,viewBox:`0 0 ${n} 190`,role:`img`,"aria-label":`Strength of each rhythm, from one quarter knock to twelve knocks for each turn of the shaft`,className:`block`,children:[(e?.rhythm??Array(48).fill(-90)).map((e,t)=>{let n=(t+1)*.25,i=a(e);return(0,H.jsx)(`rect`,{x:4+t*r+.5,y:156-i,width:Math.max(1.5,r-1.5),height:i,fill:s(n)?`var(--c-gold)`:`var(--c-green)`,opacity:s(n)?1:.55},t)}),o.map(([e,t])=>(0,H.jsx)(`text`,{x:i(e),y:t===`outer ring`?13:28,textAnchor:`middle`,className:`fill-sand-ink text-[12.5px]`,children:t},t)),(0,H.jsx)(`line`,{x1:`0`,x2:n,y1:156,y2:156,className:`stroke-graphite`}),[1,3,5,7,9,11].map(e=>(0,H.jsx)(`text`,{x:i(e),y:176,textAnchor:`middle`,className:`num fill-faint text-[12px]`,children:e},e)),(0,H.jsx)(`text`,{x:n-2,y:189,textAnchor:`end`,className:`fill-faint text-[12px]`,children:`knocks for each turn of the shaft`})]})})}function q(){let[e,t]=(0,k.useState)(`outer`),[n,r]=(0,k.useState)(60),[i,a]=(0,k.useState)(25),[o,s]=(0,k.useState)(20),[c,l]=(0,k.useState)(null),[u,d]=(0,k.useState)(!1),[f,p]=(0,k.useState)(0),m=(0,k.useRef)(null),h=(0,k.useRef)(null),g=(0,k.useRef)(null),_=(0,k.useMemo)(()=>new L(A),[]),v=(0,k.useMemo)(()=>{let t=F({fault:e,damage:e===`healthy`?0:n/100,speed:i,noise:o/100,seed:17});return t(600),t},[e,n,i,o]);(0,k.useEffect)(()=>{m.current?.set(e,n/100,i)},[e,n,i]),(0,k.useEffect)(()=>{let e=0,t=!1,n=!1,r=[],a=()=>{if(!n){if(t&&!document.hidden){let e=v(I),t=performance.now(),n=_.hear(e,i);p(Math.round(performance.now()-t)),r=[...r.slice(-2),n];let a=r.reduce((e,t)=>r.filter(e=>e.fault===t.fault).length>r.filter(t=>t.fault===e.fault).length?t:e,n);l({...a,rhythm:n.rhythm});let o=g.current;if(o){let t=o.c.createBuffer(1,I,j),n=t.getChannelData(0);for(let t=0;t<I;t++)n[t]=e[t]/9e3;let r=o.c.createBufferSource();r.buffer=t,r.connect(o.g),o.at=Math.max(o.at,o.c.currentTime+.03),r.start(o.at),o.at+=I/j}}e=window.setTimeout(a,g.current?Math.max(40,I/j*1e3-70):520)}},o=new IntersectionObserver(e=>{t=e.at(-1).isIntersecting},{rootMargin:`60px`});return o.observe(h.current),e=window.setTimeout(a,60),()=>{n=!0,window.clearTimeout(e),o.disconnect()}},[v,_,i,u]),(0,k.useEffect)(()=>{if(!u)return;let e=new AudioContext,t=e.createGain();return t.gain.value=.5,t.connect(e.destination),g.current={c:e,at:0,g:t},()=>{g.current=null,e.close()}},[u]);let y=c?.fault===e;return(0,H.jsxs)(`div`,{ref:h,children:[(0,H.jsxs)(`div`,{className:`grid items-center gap-x-12 gap-y-8 lg:grid-cols-[minmax(0,1.35fr)_minmax(0,1fr)]`,children:[(0,H.jsxs)(`div`,{className:`min-w-0`,children:[(0,H.jsx)(x,{options:B,setup:t=>V(t,t=>{m.current=t,t.set(e,n/100,i)}),poster:`/assets/images/machines/motor.webp`,label:`An electric motor with its front bearing cut open`,className:`h-[340px] sm:h-[500px]`}),(0,H.jsxs)(`p`,{className:`text-center text-[13.5px] text-faint`,children:[`Shown `,25,` times slower than it turns. Drag to look around.`]})]}),(0,H.jsxs)(`div`,{className:`min-w-0`,children:[(0,H.jsx)(`p`,{className:`text-[15px] text-muted`,children:`It hears`}),(0,H.jsx)(`p`,{className:`mt-1 min-h-[2.4em] text-[clamp(1.6rem,2.6vw,2.1rem)] font-semibold leading-[1.18] tracking-[-.025em] ${c&&c.fault!==`healthy`?`text-sand-ink`:`text-teal`}`,"aria-live":`polite`,children:c?W[c.fault]:`Listening…`}),(0,H.jsxs)(`p`,{className:`mt-2 min-h-[3em] text-[15px] leading-relaxed text-muted`,children:[c&&`${c.sure>.95?`It is sure.`:c.sure>.75?`It is fairly sure.`:`It is not sure.`} ${c.sure>.75?G[c.fault]:`It would listen longer before it raises an alarm.`}`,c&&!y&&e!==`healthy`&&(0,H.jsxs)(`span`,{className:`text-ink`,children:[` It is wrong here: `,n<25?`the damage is still too small to hear.`:`the noise around it hides the pattern.`]})]}),(0,H.jsx)(`div`,{className:`mt-6 flex flex-wrap gap-2`,role:`group`,"aria-label":`Condition of the motor`,children:U.map(n=>(0,H.jsx)(`button`,{type:`button`,"aria-pressed":e===n.id,onClick:()=>t(n.id),className:`h-9 rounded-full px-4 text-[13.5px] ring-1 ring-inset transition-colors ${e===n.id?`text-teal ring-teal`:`text-muted ring-line-strong hover:text-ink`}`,children:n.name},n.id))}),(0,H.jsxs)(`div`,{className:`mt-7 space-y-6 ${e===`healthy`?`[&>label:first-child]:opacity-35`:``}`,children:[(0,H.jsx)(w,{label:`Damage`,value:n,min:5,max:100,step:5,show:e===`healthy`?`None`:n<25?`Barely there`:n<60?`Small`:`Clear`,onChange:r}),(0,H.jsx)(w,{label:`Noise of other machines`,value:o,min:0,max:100,step:5,show:o<15?`Quiet`:o<60?`A workshop`:`A loud factory`,onChange:s}),(0,H.jsx)(w,{label:`Speed`,value:i,min:18,max:32,step:1,show:`${i*60} turns a minute`,onChange:a})]}),(0,H.jsx)(`button`,{type:`button`,"aria-pressed":u,onClick:()=>d(!u),className:`mt-7 h-11 rounded-xl bg-btn px-6 text-[15px] font-medium text-btn-ink`,children:u?`Stop the sound`:`Listen to it yourself`})]})]}),(0,H.jsxs)(`div`,{className:`mt-12 border-t border-line pt-8`,children:[(0,H.jsx)(`h2`,{className:`text-[1.35rem] font-semibold tracking-[-.02em] text-ink`,children:`What it sees in the sound`}),(0,H.jsxs)(`p`,{className:`mb-5 mt-1.5 max-w-[70ch] text-[15px] leading-relaxed text-muted`,children:[`Each bar is a rhythm. A damaged ring knocks in a rhythm that follows from the shape of the bearing, at the places marked here. The network compares the whole picture.`,f>0&&` One decision takes ${f} ms in this browser.`]}),(0,H.jsx)(K,{v:c})]})]})}export{q as default};