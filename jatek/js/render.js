'use strict';
/* Néma Állomás – WebGL megjelenítő: pályageometria sütött fényekkel, dinamikus fények,
   kockákból épített modellek egyetlen kötegben, utófeldolgozás (ragyogás, élsimítás). */
const Render = (function () {
  let gl = null, cv = null, W = 1, H = 1, quality = 'high', touch = false;
  let pW, pB, pBright, pBlur, pFinal;
  let quadVbo, lvlVbo, doorVbo, boxVbo;
  let fbScene = null, fbA = null, fbB = null;
  let level = null;
  const tex = {};
  const fog = [0.02, 0.03, 0.045];
  const proj = new Float32Array(16), view = new Float32Array(16), vp = new Float32Array(16);
  const lPos = new Float32Array(32), lCol = new Float32Array(24), cand = [];
  const WF = 11, BF = 13, MAXB = 1500;
  const bd = new Float32Array(MAXB * 36 * BF);
  let bn = 0, eX = 0, eY = 0, eZ = 0, eC = 1, eS = 0, aR = 1, aG = 1, aB = 1, eF = 0;
  let doorData = new Float32Array(0);

  /* ---------- shaderek ---------- */
  const HEAD = '#ifdef GL_FRAGMENT_PRECISION_HIGH\nprecision highp float;\n#else\nprecision mediump float;\n#endif\n';
  const LIGHTS = 'uniform vec3 uEye;uniform vec4 uLPos[8];uniform vec3 uLCol[8];uniform vec3 uFog;\n';
  const VS_W = 'attribute vec3 aPos;attribute vec3 aNor;attribute vec2 aUV;attribute vec3 aLight;uniform mat4 uVP;' +
    'varying vec3 vPos;varying vec3 vNor;varying vec2 vUV;varying vec3 vLight;' +
    'void main(){vPos=aPos;vNor=aNor;vUV=aUV;vLight=aLight;gl_Position=uVP*vec4(aPos,1.);}';
  const FS_W = HEAD + LIGHTS + 'uniform sampler2D uTex;uniform sampler2D uNrm;' +
    'varying vec3 vPos;varying vec3 vNor;varying vec2 vUV;varying vec3 vLight;' +
    'void main(){vec4 t=texture2D(uTex,vUV);vec3 n=normalize(vNor);' +
    'vec3 T=abs(n.y)>0.5?vec3(1.,0.,0.):vec3(-n.z,0.,n.x);vec3 B=cross(n,T);' +
    'vec3 m=texture2D(uNrm,vUV).xyz*2.-1.;vec3 N=normalize(T*m.x+B*m.y+n*m.z);' +
    'vec3 te=uEye-vPos;float dist=length(te);vec3 V=te/max(dist,.001);' +
    'vec3 lit=vLight*(0.5+0.5*m.z);' +
    'for(int i=0;i<8;i++){vec3 d=uLPos[i].xyz-vPos;float dl=length(d);float a=max(0.,1.-dl/uLPos[i].w);a*=a;' +
    'vec3 L=d/max(dl,.001);float nl=max(dot(N,L),0.);float s=pow(max(dot(N,normalize(L+V)),0.),28.);lit+=uLCol[i]*a*(nl+s*0.45);}' +
    'vec3 col=t.rgb*lit+t.rgb*t.a*1.7;gl_FragColor=vec4(mix(uFog,col,exp(-dist*0.065)),1.);}';
  const VS_B = 'attribute vec3 aPos;attribute vec3 aNor;attribute vec3 aCol;attribute vec3 aAmb;attribute float aEm;uniform mat4 uVP;' +
    'varying vec3 vPos;varying vec3 vNor;varying vec3 vCol;varying vec3 vAmb;varying float vEm;' +
    'void main(){vPos=aPos;vNor=aNor;vCol=aCol;vAmb=aAmb;vEm=aEm;gl_Position=uVP*vec4(aPos,1.);}';
  const FS_B = HEAD + LIGHTS + 'varying vec3 vPos;varying vec3 vNor;varying vec3 vCol;varying vec3 vAmb;varying float vEm;' +
    'void main(){vec3 N=normalize(vNor);vec3 te=uEye-vPos;float dist=length(te);vec3 V=te/max(dist,.001);' +
    'vec3 lit=vAmb*(0.55+0.45*(N.y*0.5+0.5));' +
    'for(int i=0;i<8;i++){vec3 d=uLPos[i].xyz-vPos;float dl=length(d);float a=max(0.,1.-dl/uLPos[i].w);a*=a;' +
    'vec3 L=d/max(dl,.001);float nl=max(dot(N,L),0.);float s=pow(max(dot(N,normalize(L+V)),0.),20.);lit+=uLCol[i]*a*(nl+s*0.3);}' +
    'vec3 col=vCol*lit+vCol*vEm*0.62;gl_FragColor=vec4(mix(uFog,col,exp(-dist*0.065)),1.);}';
  const VS_Q = 'attribute vec2 aP;varying vec2 vUV;void main(){vUV=aP*.5+.5;gl_Position=vec4(aP,0.,1.);}';
  const FS_BRIGHT = HEAD + 'uniform sampler2D uTex;uniform vec2 uPx;varying vec2 vUV;' +
    'void main(){vec3 c=(texture2D(uTex,vUV+uPx*vec2(-1.,-1.)).rgb+texture2D(uTex,vUV+uPx*vec2(1.,-1.)).rgb+texture2D(uTex,vUV+uPx*vec2(-1.,1.)).rgb+texture2D(uTex,vUV+uPx).rgb)*.25;' +
    'float b=max(c.r,max(c.g,c.b));gl_FragColor=vec4(c*smoothstep(0.6,0.95,b),1.);}';
  const FS_BLUR = HEAD + 'uniform sampler2D uTex;uniform vec2 uDir;varying vec2 vUV;' +
    'void main(){vec3 c=texture2D(uTex,vUV).rgb*0.227;' +
    'c+=(texture2D(uTex,vUV+uDir*1.385).rgb+texture2D(uTex,vUV-uDir*1.385).rgb)*0.316;' +
    'c+=(texture2D(uTex,vUV+uDir*3.231).rgb+texture2D(uTex,vUV-uDir*3.231).rgb)*0.070;gl_FragColor=vec4(c,1.);}';
  const FS_FINAL = HEAD + 'uniform sampler2D uTex;uniform sampler2D uBloom;uniform vec2 uPx;varying vec2 vUV;' +
    'float lu(vec3 c){return dot(c,vec3(0.299,0.587,0.114));}' +
    'void main(){vec3 nw=texture2D(uTex,vUV+uPx*vec2(-1.,-1.)).rgb;vec3 ne=texture2D(uTex,vUV+uPx*vec2(1.,-1.)).rgb;' +
    'vec3 sw=texture2D(uTex,vUV+uPx*vec2(-1.,1.)).rgb;vec3 se=texture2D(uTex,vUV+uPx).rgb;vec3 mm=texture2D(uTex,vUV).rgb;' +
    'float a=lu(nw),b=lu(ne),c=lu(sw),d=lu(se),e=lu(mm);float mn=min(e,min(min(a,b),min(c,d)));float mx=max(e,max(max(a,b),max(c,d)));' +
    'vec2 dir=vec2(-((a+b)-(c+d)),(a+c)-(b+d));float red=max((a+b+c+d)*0.03125,0.0078125);' +
    'dir=clamp(dir/(min(abs(dir.x),abs(dir.y))+red),-8.,8.)*uPx;' +
    'vec3 ra=0.5*(texture2D(uTex,vUV+dir*(1./3.-.5)).rgb+texture2D(uTex,vUV+dir*(2./3.-.5)).rgb);' +
    'vec3 rb=ra*.5+.25*(texture2D(uTex,vUV-dir*.5).rgb+texture2D(uTex,vUV+dir*.5).rgb);float lb=lu(rb);' +
    'vec3 col=(lb<mn||lb>mx)?ra:rb;col+=texture2D(uBloom,vUV).rgb*0.75;' +
    'vec2 q=vUV-.5;col*=1.-dot(q,q)*0.55;col=pow(col,vec3(0.94));gl_FragColor=vec4(col,1.);}';

  function program(vs, fs, attrs, unis) {
    const mk = (type, src) => {
      const s = gl.createShader(type);
      gl.shaderSource(s, src); gl.compileShader(s);
      if (!gl.getShaderParameter(s, gl.COMPILE_STATUS)) throw new Error('Shader: ' + gl.getShaderInfoLog(s));
      return s;
    };
    const p = gl.createProgram();
    gl.attachShader(p, mk(gl.VERTEX_SHADER, vs)); gl.attachShader(p, mk(gl.FRAGMENT_SHADER, fs));
    gl.linkProgram(p);
    if (!gl.getProgramParameter(p, gl.LINK_STATUS)) throw new Error('Program: ' + gl.getProgramInfoLog(p));
    const o = { p, a: {}, u: {} };
    for (const a of attrs) o.a[a] = gl.getAttribLocation(p, a);
    for (const u of unis) o.u[u] = gl.getUniformLocation(p, u);
    return o;
  }
  function texture(data, size, aniso) {
    const t = gl.createTexture();
    gl.bindTexture(gl.TEXTURE_2D, t);
    gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, size, size, 0, gl.RGBA, gl.UNSIGNED_BYTE, data);
    gl.generateMipmap(gl.TEXTURE_2D);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR_MIPMAP_LINEAR);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.LINEAR);
    if (aniso) gl.texParameterf(gl.TEXTURE_2D, aniso.TEXTURE_MAX_ANISOTROPY_EXT, Math.min(8, gl.getParameter(aniso.MAX_TEXTURE_MAX_ANISOTROPY_EXT)));
    return t;
  }
  function target(w, h, depth) {
    const t = gl.createTexture();
    gl.bindTexture(gl.TEXTURE_2D, t);
    gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, w, h, 0, gl.RGBA, gl.UNSIGNED_BYTE, null);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.LINEAR);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
    const fb = gl.createFramebuffer();
    gl.bindFramebuffer(gl.FRAMEBUFFER, fb);
    gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, gl.TEXTURE_2D, t, 0);
    let rb = null;
    if (depth) {
      rb = gl.createRenderbuffer();
      gl.bindRenderbuffer(gl.RENDERBUFFER, rb);
      gl.renderbufferStorage(gl.RENDERBUFFER, gl.DEPTH_COMPONENT16, w, h);
      gl.framebufferRenderbuffer(gl.FRAMEBUFFER, gl.DEPTH_ATTACHMENT, gl.RENDERBUFFER, rb);
    }
    const ok = gl.checkFramebufferStatus(gl.FRAMEBUFFER) === gl.FRAMEBUFFER_COMPLETE;
    gl.bindFramebuffer(gl.FRAMEBUFFER, null);
    return ok ? { fb, t, rb, w, h } : null;
  }
  function freeTarget(o) { if (!o) return; gl.deleteFramebuffer(o.fb); gl.deleteTexture(o.t); if (o.rb) gl.deleteRenderbuffer(o.rb); }

  function init(canvas, isTouch) {
    cv = canvas; touch = isTouch;
    const opt = { antialias: true, alpha: false, powerPreference: 'high-performance' };
    gl = cv.getContext('webgl', opt) || cv.getContext('experimental-webgl', opt);
    if (!gl) return false;
    try {
      const L = ['uVP', 'uEye', 'uLPos', 'uLCol', 'uFog'];
      pW = program(VS_W, FS_W, ['aPos', 'aNor', 'aUV', 'aLight'], L.concat(['uTex', 'uNrm']));
      pB = program(VS_B, FS_B, ['aPos', 'aNor', 'aCol', 'aAmb', 'aEm'], L);
      pBright = program(VS_Q, FS_BRIGHT, ['aP'], ['uTex', 'uPx']);
      pBlur = program(VS_Q, FS_BLUR, ['aP'], ['uTex', 'uDir']);
      pFinal = program(VS_Q, FS_FINAL, ['aP'], ['uTex', 'uBloom', 'uPx']);
    } catch (e) { console.error(e); gl = null; return false; }
    const aniso = gl.getExtension('EXT_texture_filter_anisotropic');
    const src = GFX.create();
    for (const k in src) tex[k] = { c: texture(src[k].rgba, src[k].size, aniso), n: texture(src[k].nrm, src[k].size, aniso) };
    quadVbo = gl.createBuffer();
    gl.bindBuffer(gl.ARRAY_BUFFER, quadVbo);
    gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1, -1, 1, -1, -1, 1, -1, 1, 1, -1, 1, 1]), gl.STATIC_DRAW);
    lvlVbo = gl.createBuffer(); doorVbo = gl.createBuffer(); boxVbo = gl.createBuffer();
    return true;
  }
  function setQuality(q) { quality = q === 'low' ? 'low' : 'high'; resize(); }
  function resize() {
    if (!gl) return;
    const cap = quality === 'low' ? 1 : (touch ? 1.5 : 2);
    const dpr = Math.min(window.devicePixelRatio || 1, cap);
    const w = Math.max(2, Math.floor(cv.clientWidth * dpr)), h = Math.max(2, Math.floor(cv.clientHeight * dpr));
    const need = quality === 'high';
    if (w === W && h === H && !!fbScene === need) return;
    W = w; H = h; cv.width = w; cv.height = h;
    freeTarget(fbScene); freeTarget(fbA); freeTarget(fbB);
    fbScene = fbA = fbB = null;
    if (need) {
      const qw = Math.max(2, w >> 2), qh = Math.max(2, h >> 2);
      fbScene = target(w, h, true); fbA = target(qw, qh, false); fbB = target(qw, qh, false);
      if (!fbScene || !fbA || !fbB) { freeTarget(fbScene); freeTarget(fbA); freeTarget(fbB); fbScene = fbA = fbB = null; }
    }
  }

  /* ---------- mátrixok ---------- */
  function camera(ex, ey, ez, yaw) {
    const asp = W / H;
    let fovy = 1.2;
    if (asp < 1.2) fovy = 2 * Math.atan(Math.tan(0.62) * 1.2 / asp);
    const t = 1 / Math.tan(fovy / 2), n = 0.04, f = 80;
    proj.fill(0);
    proj[0] = t / asp; proj[5] = t; proj[10] = (f + n) / (n - f); proj[11] = -1; proj[14] = 2 * f * n / (n - f);
    const c = Math.cos(yaw), s = Math.sin(yaw);
    // jobbra: (-s,0,c), fel: (0,1,0), előre: (c,0,s)
    view[0] = -s; view[4] = 0; view[8] = c; view[12] = s * ex - c * ez;
    view[1] = 0; view[5] = 1; view[9] = 0; view[13] = -ey;
    view[2] = -c; view[6] = 0; view[10] = -s; view[14] = c * ex + s * ez;
    view[3] = 0; view[7] = 0; view[11] = 0; view[15] = 1;
    for (let i = 0; i < 4; i++) for (let j = 0; j < 4; j++) {
      let v = 0;
      for (let k = 0; k < 4; k++) v += proj[k * 4 + j] * view[i * 4 + k];
      vp[i * 4 + j] = v;
    }
  }

  /* ---------- pályageometria sütött fényekkel ---------- */
  function buildLevel(L, theme) {
    const w = L.w, h = L.h, map = L.map;
    theme = theme || { amb: [0.18, 0.2, 0.24], lamp: [0.8, 0.9, 1], fog: [0.02, 0.03, 0.045] };
    fog[0] = theme.fog[0]; fog[1] = theme.fog[1]; fog[2] = theme.fog[2];
    const solid = (x, y) => { if (x < 0 || y < 0 || x >= w || y >= h) return true; const t = map[y * w + x]; return t >= 1 && t <= T_EXIT; };

    // állandó fényforrások
    const lights = [], lamp = new Uint8Array(w * h);
    const LI = 0.72;
    for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
      const i = y * w + x, t = map[i];
      if (t === 0 && x % 3 === 1 && y % 3 === 1) { lamp[i] = 1; lights.push([x + 0.5, 0.9, y + 0.5, theme.lamp[0] * LI, theme.lamp[1] * LI, theme.lamp[2] * LI, 4.8]); }
      else if (t === T_DOOR_R) lights.push([x + 0.5, 0.5, y + 0.5, 0.75, 0.12, 0.1, 2.8]);
      else if (t === T_DOOR_B) lights.push([x + 0.5, 0.5, y + 0.5, 0.12, 0.3, 0.85, 2.8]);
      else if (t === T_EXIT) for (const [dx, dy] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) if (!solid(x + dx, y + dy)) lights.push([x + 0.5 + dx * 0.8, 0.5, y + 0.5 + dy * 0.8, 0.15, 0.8, 0.3, 3.6]);
    }
    for (const it of L.items) if (it.type === 'pillar') lights.push([it.x, 0.5, it.y, 0.25, 0.75, 0.9, 4.2]);
    const clear = (x0, z0, x1, z1) => {
      const dx = x1 - x0, dz = z1 - z0, n = Math.ceil(Math.hypot(dx, dz) / 0.15);
      for (let i = 1; i < n; i++) if (solid(Math.floor(x0 + dx * i / n), Math.floor(z0 + dz * i / n))) return false;
      return true;
    };
    const out = [0, 0, 0];
    const bake = (px, py, pz, nx, ny, nz, tx, tz) => {
      let r = theme.amb[0], g = theme.amb[1], b = theme.amb[2];
      const sx = px * 0.8 + tx * 0.2, sz = pz * 0.8 + tz * 0.2;
      for (const l of lights) {
        const dx = l[0] - px, dy = l[1] - py, dz = l[2] - pz, d = Math.sqrt(dx * dx + dy * dy + dz * dz);
        if (d >= l[6] || !clear(l[0], l[2], sx, sz)) continue;
        let a = 1 - d / l[6];
        a *= a;
        if (nx !== 2) a *= Math.max(0.3, (dx * nx + dy * ny + dz * nz) / Math.max(d, 0.001));
        r += l[3] * a; g += l[4] * a; b += l[5] * a;
      }
      out[0] = r; out[1] = g; out[2] = b;
    };

    const groups = {};
    const arr = k => groups[k] || (groups[k] = []);
    const corner = (cx, cz) => (solid(cx - 1, cz - 1) ? 1 : 0) + (solid(cx, cz - 1) ? 1 : 0) + (solid(cx - 1, cz) ? 1 : 0) + (solid(cx, cz) ? 1 : 0);
    const V = (a, x, y, z, nx, ny, nz, u, v, ao, tx, tz) => {
      bake(x, y, z, nx, ny, nz, tx, tz);
      a.push(x, y, z, nx, ny, nz, u, v, out[0] * ao, out[1] * ao, out[2] * ao);
    };
    L.amb = new Float32Array(w * h * 3);
    for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
      if (solid(x, y)) continue;
      const i = y * w + x, tx = x + 0.5, tz = y + 0.5;
      bake(tx, 0.5, tz, 2, 0, 0, tx, tz);
      L.amb[i * 3] = out[0]; L.amb[i * 3 + 1] = out[1]; L.amb[i * 3 + 2] = out[2];
      const cs = [[x, y], [x + 1, y], [x + 1, y + 1], [x, y + 1]];
      // padló és mennyezet
      for (const top of [0, 1]) {
        const a = arr(top ? (lamp[i] ? 'lamp' : 'ceil') : 'floor'), yy = top ? 1 : 0, ny = top ? -1 : 1;
        for (const k of [0, 1, 2, 0, 2, 3]) {
          const cx = cs[k][0], cz = cs[k][1];
          V(a, cx, yy, cz, 0, ny, 0, cx, top ? cz : -cz, 1 - 0.19 * corner(cx, cz), tx, tz);
        }
      }
      // falak a szomszédos tömör csempék felé
      for (const [dx, dz] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) {
        if (!solid(x + dx, y + dz)) continue;
        const inb = x + dx >= 0 && y + dz >= 0 && x + dx < w && y + dz < h;
        const a = arr(inb ? map[(y + dz) * w + x + dx] : 1);
        const nx = -dx, nz = -dz, Tx = -nz, Tz = nx;
        const cx = tx + dx * 0.5, cz = tz + dz * 0.5;
        const ax = cx - Tx * 0.5, az = cz - Tz * 0.5, bx = cx + Tx * 0.5, bz = cz + Tz * 0.5;
        const aoA = corner(Math.round(ax), Math.round(az)) >= 3 ? 0.6 : 1, aoB = corner(Math.round(bx), Math.round(bz)) >= 3 ? 0.6 : 1;
        const q = [[ax, 1, az, 0, 0, aoA * 0.9], [bx, 1, bz, 1, 0, aoB * 0.9], [bx, 0, bz, 1, 1, aoB * 0.8], [ax, 0, az, 0, 1, aoA * 0.8]];
        for (const k of [0, 1, 2, 0, 2, 3]) { const p = q[k]; V(a, p[0], p[1], p[2], nx, 0, nz, p[3], p[4], p[5], tx, tz); }
      }
    }
    let total = 0;
    for (const k in groups) total += groups[k].length;
    const data = new Float32Array(total), list = [];
    let off = 0;
    for (const k in groups) { data.set(groups[k], off); list.push({ key: k, start: off / WF, count: groups[k].length / WF }); off += groups[k].length; }
    gl.bindBuffer(gl.ARRAY_BUFFER, lvlVbo);
    gl.bufferData(gl.ARRAY_BUFFER, data, gl.STATIC_DRAW);

    // a kapulap arra a tengelyre áll, amelyiken több fal fogja közre
    const doors = [];
    for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
      const i = y * w + x;
      if (map[i] < 10) continue;
      const alongX = (solid(x - 1, y) ? 1 : 0) + (solid(x + 1, y) ? 1 : 0) >= (solid(x, y - 1) ? 1 : 0) + (solid(x, y + 1) ? 1 : 0);
      doors.push({ i, x, y, key: map[i], alongX });
    }
    doorData = new Float32Array(Math.max(1, doors.length) * 18 * WF);
    level = { list, doors };
  }
  function amb(x, z) {
    const L = G.L, i = ((z | 0) * L.w + (x | 0)) * 3, a = L.amb;
    ambOut[0] = a[i] || 0.2; ambOut[1] = a[i + 1] || 0.2; ambOut[2] = a[i + 2] || 0.2;
    return ambOut;
  }
  const ambOut = [0.2, 0.2, 0.2];

  /* ---------- kockaköteg a modellekhez ---------- */
  const NS = [1, 0, 0, -1, 0, 0, 0, 1, 0, 0, -1, 0, 0, 0, 1, 0, 0, -1];
  const CS = (function () {
    const quads = [
      [[1, -1, -1], [1, 1, -1], [1, 1, 1], [1, -1, 1]], [[-1, -1, -1], [-1, 1, -1], [-1, 1, 1], [-1, -1, 1]],
      [[-1, 1, -1], [1, 1, -1], [1, 1, 1], [-1, 1, 1]], [[-1, -1, -1], [1, -1, -1], [1, -1, 1], [-1, -1, 1]],
      [[-1, -1, 1], [1, -1, 1], [1, 1, 1], [-1, 1, 1]], [[-1, -1, -1], [1, -1, -1], [1, 1, -1], [-1, 1, -1]]
    ];
    const o = [];
    for (const q of quads) for (const k of [0, 1, 2, 0, 2, 3]) o.push(q[k][0], q[k][1], q[k][2]);
    return new Float32Array(o);
  })();
  // egy modell helye és iránya; a helyi tengelyek: x előre, y fel, z jobbra
  function ent(x, y, z, yaw, a, flash) {
    eX = x; eY = y; eZ = z; eC = Math.cos(yaw); eS = Math.sin(yaw);
    aR = a[0]; aG = a[1]; aB = a[2]; eF = flash || 0;
  }
  function box(lx, ly, lz, hx, hy, hz, col, em, yaw2) {
    if (bn >= MAXB) return;
    let c2 = 1, s2 = 0;
    if (yaw2) { c2 = Math.cos(yaw2); s2 = Math.sin(yaw2); }
    let r = col[0], g = col[1], b = col[2];
    em = em || 0;
    if (eF > 0) { r += (1 - r) * eF; g += (1 - g) * eF; b += (1 - b) * eF; em += eF * 1.4; }
    let o = bn * 36 * BF;
    for (let f = 0; f < 6; f++) {
      const nx = NS[f * 3], ny = NS[f * 3 + 1], nz = NS[f * 3 + 2];
      const ax = nx * c2 - nz * s2, az = nx * s2 + nz * c2;
      const wnx = ax * eC - az * eS, wnz = ax * eS + az * eC;
      for (let v = 0; v < 6; v++) {
        const k = (f * 6 + v) * 3, ox = CS[k] * hx, oz = CS[k + 2] * hz;
        const qx = ox * c2 - oz * s2 + lx, qz = ox * s2 + oz * c2 + lz;
        bd[o++] = eX + qx * eC - qz * eS; bd[o++] = eY + ly + CS[k + 1] * hy; bd[o++] = eZ + qx * eS + qz * eC;
        bd[o++] = wnx; bd[o++] = ny; bd[o++] = wnz;
        bd[o++] = r; bd[o++] = g; bd[o++] = b;
        bd[o++] = aR; bd[o++] = aG; bd[o++] = aB;
        bd[o++] = em;
      }
    }
    bn++;
  }
  function flushBoxes() {
    if (!bn) return;
    const S = BF * 4, a = pB.a;
    gl.bindBuffer(gl.ARRAY_BUFFER, boxVbo);
    gl.bufferData(gl.ARRAY_BUFFER, bd.subarray(0, bn * 36 * BF), gl.DYNAMIC_DRAW);
    gl.vertexAttribPointer(a.aPos, 3, gl.FLOAT, false, S, 0);
    gl.vertexAttribPointer(a.aNor, 3, gl.FLOAT, false, S, 12);
    gl.vertexAttribPointer(a.aCol, 3, gl.FLOAT, false, S, 24);
    gl.vertexAttribPointer(a.aAmb, 3, gl.FLOAT, false, S, 36);
    gl.vertexAttribPointer(a.aEm, 1, gl.FLOAT, false, S, 48);
    gl.drawArrays(gl.TRIANGLES, 0, bn * 36);
    bn = 0;
  }

  /* ---------- képkocka ---------- */
  function addLight(x, y, z, r, g, b, rad) { cand.push([x, y, z, r, g, b, rad, 0]); }
  function gatherLights(ex, ey, ez) {
    const L = G.L, p = G.p;
    cand.length = 0;
    const c = Math.cos(p.a), s = Math.sin(p.a), w = WEAPONS[p.cur];
    if (p.fireT > 0) {
      const k = w.kind === 'melee' ? 0.8 : 1.7, col = Models.weaponLight[p.cur];
      addLight(ex + c * 0.5, ey, ez + s * 0.5, col[0] * k, col[1] * k, col[2] * k, 5.5);
    }
    for (const pr of L.proj) { const col = Models.projCol[pr.kind]; addLight(pr.x, 0.5, pr.y, col[0] * 1.3, col[1] * 1.3, col[2] * 1.3, 3.6); }
    for (const f of L.fx) { const k = Math.max(0, 1 - f.t / f.dur) * (f.small ? 1.4 : 2.6); addLight(f.x, 0.5, f.y, f.col[0] * k, f.col[1] * k, f.col[2] * k, f.small ? 2.6 : 6.5); }
    const b = L.boss;
    if (b && b.state !== 'dead') addLight(b.x, 0.55, b.y, 0.75, 0.2, 0.65, 4.5);
    for (const l of cand) l[7] = (l[0] - ex) * (l[0] - ex) + (l[2] - ez) * (l[2] - ez);
    if (cand.length > 7) cand.sort((a, b2) => a[7] - b2[7]);
    lPos.fill(0); lCol.fill(0);
    lPos[0] = ex; lPos[1] = ey; lPos[2] = ez; lPos[3] = 6.5;
    lCol[0] = 0.5; lCol[1] = 0.48; lCol[2] = 0.44;
    for (let i = 1; i < 8; i++) {
      const l = cand[i - 1];
      if (!l) { lPos[i * 4 + 3] = 0.001; continue; }
      lPos[i * 4] = l[0]; lPos[i * 4 + 1] = l[1]; lPos[i * 4 + 2] = l[2]; lPos[i * 4 + 3] = l[6];
      lCol[i * 3] = l[3]; lCol[i * 3 + 1] = l[4]; lCol[i * 3 + 2] = l[5];
    }
  }
  function useProgram(P, ex, ey, ez) {
    gl.useProgram(P.p);
    gl.uniformMatrix4fv(P.u.uVP, false, vp);
    gl.uniform3f(P.u.uEye, ex, ey, ez);
    gl.uniform4fv(P.u.uLPos, lPos);
    gl.uniform3fv(P.u.uLCol, lCol);
    gl.uniform3f(P.u.uFog, fog[0], fog[1], fog[2]);
  }
  function attribs(P, on) { for (const k in P.a) if (P.a[k] >= 0) { if (on) gl.enableVertexAttribArray(P.a[k]); else gl.disableVertexAttribArray(P.a[k]); } }
  function worldPointers() {
    const S = WF * 4, a = pW.a;
    gl.vertexAttribPointer(a.aPos, 3, gl.FLOAT, false, S, 0);
    gl.vertexAttribPointer(a.aNor, 3, gl.FLOAT, false, S, 12);
    gl.vertexAttribPointer(a.aUV, 2, gl.FLOAT, false, S, 24);
    gl.vertexAttribPointer(a.aLight, 3, gl.FLOAT, false, S, 32);
  }
  function bindTex(key) {
    const t = tex[key] || tex[1];
    gl.activeTexture(gl.TEXTURE0); gl.bindTexture(gl.TEXTURE_2D, t.c);
    gl.activeTexture(gl.TEXTURE1); gl.bindTexture(gl.TEXTURE_2D, t.n);
  }
  // egy függőleges négyszög (kapulap oldala) a dinamikus tömbbe
  function wallQuad(o, cx, cz, nx, nz, hw, l) {
    const Tx = -nz, Tz = nx, d = doorData;
    const q = [[cx - Tx * hw, 1, cz - Tz * hw, 0, 0], [cx + Tx * hw, 1, cz + Tz * hw, 1, 0], [cx + Tx * hw, 0, cz + Tz * hw, 1, 1], [cx - Tx * hw, 0, cz - Tz * hw, 0, 1]];
    for (const k of [0, 1, 2, 0, 2, 3]) {
      const p = q[k];
      d[o++] = p[0]; d[o++] = p[1]; d[o++] = p[2]; d[o++] = nx; d[o++] = 0; d[o++] = nz; d[o++] = p[3]; d[o++] = p[4]; d[o++] = l[0]; d[o++] = l[1]; d[o++] = l[2];
    }
    return o;
  }
  function drawDoors() {
    const L = G.L;
    let o = 0;
    for (const d of level.doors) {
      const op = L.door[d.i] * 0.97, l = amb(d.x, d.y);
      l[0] *= 0.8; l[1] *= 0.8; l[2] *= 0.8;
      const ax = d.alongX ? 1 : 0, az = d.alongX ? 0 : 1;
      const cx = d.x + 0.5 + ax * op, cz = d.y + 0.5 + az * op;
      o = wallQuad(o, cx + az * 0.07, cz + ax * 0.07, az, ax, 0.5, l);
      o = wallQuad(o, cx - az * 0.07, cz - ax * 0.07, -az, -ax, 0.5, l);
      o = wallQuad(o, cx - ax * 0.5, cz - az * 0.5, -ax, -az, 0.07, l);
    }
    if (!o) return;
    gl.bindBuffer(gl.ARRAY_BUFFER, doorVbo);
    gl.bufferData(gl.ARRAY_BUFFER, doorData, gl.DYNAMIC_DRAW);
    worldPointers();
    for (let k = 0; k < level.doors.length; k++) {
      bindTex(level.doors[k].key); gl.drawArrays(gl.TRIANGLES, k * 18, 12);
      bindTex('edge'); gl.drawArrays(gl.TRIANGLES, k * 18 + 12, 6);
    }
  }
  function quadPass(P, fb, w, h) {
    gl.bindFramebuffer(gl.FRAMEBUFFER, fb);
    gl.viewport(0, 0, w, h);
    gl.bindBuffer(gl.ARRAY_BUFFER, quadVbo);
    gl.enableVertexAttribArray(P.a.aP);
    gl.vertexAttribPointer(P.a.aP, 2, gl.FLOAT, false, 0, 0);
    gl.drawArrays(gl.TRIANGLES, 0, 6);
    gl.disableVertexAttribArray(P.a.aP);
  }
  function draw() {
    if (!gl || !level || !G.L) return;
    const p = G.p, hi = quality === 'high' && fbScene;
    const ey = G.state === 'dead' ? 0.16 : 0.56 + Math.sin(p.bob * 2) * 0.012, ex = p.x, ez = p.y;
    camera(ex, ey, ez, p.a);
    gatherLights(ex, ey, ez);

    gl.bindFramebuffer(gl.FRAMEBUFFER, hi ? fbScene.fb : null);
    gl.viewport(0, 0, W, H);
    gl.clearColor(fog[0], fog[1], fog[2], 1);
    gl.enable(gl.DEPTH_TEST); gl.disable(gl.BLEND); gl.disable(gl.CULL_FACE);
    gl.clear(gl.COLOR_BUFFER_BIT | gl.DEPTH_BUFFER_BIT);

    useProgram(pW, ex, ey, ez);
    gl.uniform1i(pW.u.uTex, 0); gl.uniform1i(pW.u.uNrm, 1);
    attribs(pW, true);
    gl.bindBuffer(gl.ARRAY_BUFFER, lvlVbo);
    worldPointers();
    for (const g of level.list) { bindTex(g.key); gl.drawArrays(gl.TRIANGLES, g.start, g.count); }
    drawDoors();
    attribs(pW, false);

    useProgram(pB, ex, ey, ez);
    attribs(pB, true);
    Models.world(ex, ey, ez);
    flushBoxes();
    gl.clear(gl.DEPTH_BUFFER_BIT);
    Models.weapon(ex, ey, ez);
    flushBoxes();
    attribs(pB, false);

    if (!hi) return;
    gl.disable(gl.DEPTH_TEST);
    gl.activeTexture(gl.TEXTURE0);
    gl.useProgram(pBright.p);
    gl.bindTexture(gl.TEXTURE_2D, fbScene.t);
    gl.uniform1i(pBright.u.uTex, 0); gl.uniform2f(pBright.u.uPx, 1 / W, 1 / H);
    quadPass(pBright, fbA.fb, fbA.w, fbA.h);
    gl.useProgram(pBlur.p);
    gl.uniform1i(pBlur.u.uTex, 0);
    for (let i = 0; i < 2; i++) {
      gl.bindTexture(gl.TEXTURE_2D, fbA.t); gl.uniform2f(pBlur.u.uDir, 1 / fbA.w, 0); quadPass(pBlur, fbB.fb, fbB.w, fbB.h);
      gl.bindTexture(gl.TEXTURE_2D, fbB.t); gl.uniform2f(pBlur.u.uDir, 0, 1 / fbA.h); quadPass(pBlur, fbA.fb, fbA.w, fbA.h);
    }
    gl.useProgram(pFinal.p);
    gl.bindTexture(gl.TEXTURE_2D, fbScene.t);
    gl.activeTexture(gl.TEXTURE1); gl.bindTexture(gl.TEXTURE_2D, fbA.t);
    gl.uniform1i(pFinal.u.uTex, 0); gl.uniform1i(pFinal.u.uBloom, 1); gl.uniform2f(pFinal.u.uPx, 1 / W, 1 / H);
    quadPass(pFinal, null, W, H);
  }

  return { init, resize, setQuality, buildLevel, draw, ent, box, amb, get quality() { return quality; }, get ok() { return !!gl; } };
})();
