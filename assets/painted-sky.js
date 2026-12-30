(()=>{
  const cv=document.getElementById("skyVanGogh"),heroEl=document.querySelector(".hero-shell"),skyEl=document.querySelector(".hero-sky");
  if(!cv||!heroEl)return;
  const motion=matchMedia("(prefers-reduced-motion: reduce)");
  const gl=cv.getContext("webgl",{alpha:true,antialias:false,powerPreference:"high-performance"});
  if(!gl)return;

  const vsSrc=`
    attribute vec2 aPos;
    varying vec2 vUv;
    void main(){
      vUv=aPos*0.5+0.5;
      vUv.y=1.0-vUv.y;
      gl_Position=vec4(aPos,0.0,1.0);
    }`;

  const fsSrc=`
    precision highp float;
    varying vec2 vUv;
    uniform sampler2D uDayTex;
    uniform sampler2D uNightTex;
    uniform float uTime;
    uniform float uNight;
    uniform float uBeat;
    uniform vec2 uRes;
    uniform vec2 uDaySize;
    uniform vec2 uNightSize;

    vec2 coverUv(vec2 uv, float imgAsp, float vpAsp){
      vec2 s=vec2(1.0);
      if(vpAsp>imgAsp){ s.y=imgAsp/vpAsp; }
      else{ s.x=vpAsp/imgAsp; }
      return vec2((uv.x-0.5)*s.x+0.5, uv.y*s.y);
    }

    // All coordinates below are in painting-height units so the flow stays
    // attached to the brushwork when the hero crops the image on mobile.
    vec2 eddy(vec2 offset, float radius) {
      vec2 d = offset / radius;
      float r2 = dot(d,d);
      return vec2(-d.y,d.x) / (1.0 + 2.6*r2*r2);
    }

    vec2 starSpin(vec2 p, vec2 center, float radius, float dir) {
      vec2 d = (p - center) / radius;
      float r2 = dot(d,d);
      return dir * vec2(-d.y,d.x) * exp(-r2 * 1.9);
    }

    vec2 paintVelocity(vec2 p, float aspect, vec2 a, vec2 b, vec2 radii, float isNight) {
      float x = p.x/aspect;
      vec2 uv = vec2(x,p.y);
      vec2 join = mix(a,b,0.52);
      // Strong sweeping S-shaped wind current flowing across the sky & through both spirals
      float phase = (x-join.x/aspect)*6.2;
      float centerY = join.y-0.14*sin(phase);
      float distanceY = (p.y-centerY)/0.29;
      float ribbon = 1.0/(1.0+distanceY*distanceY);
      vec2 tangent = normalize(vec2(1.0,-0.868*cos(phase)/aspect));
      vec2 v = tangent*(0.015+0.044*ribbon);

      // Iconic central double vortices (counter-rotating)
      v -= 0.135*eddy(p-a,radii.x);
      v += 0.105*eddy(p-b,radii.y);

      // Rotating halos on the Moon/Sun orb, Venus, and major Starry Night stars (Wallpaper Engine feel)
      vec2 metric = vec2(aspect, 1.0);
      v += 0.088*starSpin(p, vec2(0.90, 0.24)*metric, 0.155, -1.0); // Crescent Moon / Sun orb
      v += 0.082*starSpin(p, vec2(0.35, 0.74)*metric, 0.115, -1.0); // Bright Venus star
      v += 0.072*starSpin(p, vec2(0.61, 0.13)*metric, 0.090,  1.0); // Upper-right star
      v += 0.068*starSpin(p, vec2(0.71, 0.33)*metric, 0.082, -1.0); // Mid-right star
      v += 0.068*starSpin(p, vec2(0.24, 0.24)*metric, 0.085, -1.0); // Left-mid star
      v += 0.064*starSpin(p, vec2(0.10, 0.08)*metric, 0.080,  1.0); // Top-left star
      v += 0.060*starSpin(p, vec2(0.35, 0.08)*metric, 0.075, -1.0); // Top-center star

      // Protect the dark cypress tree in 1889 Starry Night so it sways gently instead of smearing
      float cxMask = smoothstep(0.12,0.17,uv.x)*(1.0-smoothstep(0.24,0.30,uv.x))*smoothstep(0.14,0.34,uv.y);
      float treeKeep = 1.0 - cxMask * 0.85 * isNight;

      // Taper displacement cleanly at frame edges
      vec2 edge = min(uv,1.0-uv);
      return v * treeKeep * smoothstep(0.0,0.04,min(edge.x,edge.y)) *
               (1.0-smoothstep(0.84,0.99,uv.y));
    }

    vec2 upstream(vec2 p, float age, float aspect, vec2 a, vec2 b, vec2 radii, float isNight) {
      vec2 mid = p-0.5*age*paintVelocity(p,aspect,a,b,radii,isNight);
      return p-age*paintVelocity(mid,aspect,a,b,radii,isNight);
    }

    vec3 paintedSky(sampler2D paint, vec2 size, float vpAspect, vec2 largeCenter,
                    vec2 smallCenter, vec2 radii, float isNight) {
      float aspect=size.x/size.y;
      vec2 metric=vec2(aspect,1.0);
      vec2 p=coverUv(vUv,aspect,vpAspect)*metric;
      vec2 a=largeCenter*metric, b=smallCenter*metric;
      // Smooth dual-phase advection with gentle speed boost on music beat
      const float duration=2.25;
      float tClock=uTime*(1.0+uBeat*0.18)/duration;
      float first=fract(tClock);
      float second=fract(first+0.5);
      vec2 u=upstream(p,(first-0.5)*duration,aspect,a,b,radii,isNight)/metric;
      vec2 v=upstream(p,(second-0.5)*duration,aspect,a,b,radii,isNight)/metric;
      float weight=smoothstep(0.06,0.94,1.0-abs(2.0*first-1.0));
      return mix(texture2D(paint,v).rgb,texture2D(paint,u).rgb,weight);
    }

    // Soft 4-point starlight flare & halo pulse for key Starry Night stars
    float starFlare(vec2 uv, vec2 pos, float asp, float rad, float phase) {
      vec2 d = uv - pos; d.x *= asp;
      float r = length(d);
      float pulse = 0.65 + 0.35 * sin(uTime * 2.3 + phase);
      float core = exp(-(r*r) / (rad*rad*0.18)) * pulse;
      float crossRay = (exp(-abs(d.y)/(rad*0.09))*exp(-abs(d.x)/(rad*0.85))
                      + exp(-abs(d.x)/(rad*0.09))*exp(-abs(d.y)/(rad*0.85))) * 0.45 * pulse;
      return core + crossRay;
    }

    // Drifting golden stardust motes carried along the sky wind (Wallpaper Engine sparkle)
    float stardust(vec2 uv, float asp, float t) {
      float acc = 0.0;
      for (int i = 0; i < 16; i++) {
        float fi = float(i);
        float px = fract(sin(fi*127.1)*43758.5453 + t*(0.018 + mod(fi,5.0)*0.005));
        float py = fract(sin(fi*269.5)*18273.1234 + sin(px*6.283 + fi)*0.045);
        py *= 0.80;
        vec2 d = uv - vec2(px, py); d.x *= asp;
        float tw = 0.35 + 0.65 * pow(0.5 + 0.5*sin(t*(2.4 + mod(fi,4.0)*0.6) + fi*2.1), 2.0);
        acc += exp(-dot(d,d) / 0.000018) * tw;
      }
      return acc;
    }

    // Occasional delicate shooting star gliding across the upper night sky
    float shootingStar(vec2 uv, float asp, float t) {
      float cycle = mod(t, 9.5);
      if (cycle > 1.1) return 0.0;
      float p = cycle / 1.1;
      vec2 start = vec2(0.18, 0.07);
      vec2 dir = normalize(vec2(0.92, 0.24));
      vec2 head = start + dir * (p * 0.52);
      vec2 rel = uv - head;
      float along = dot(rel, dir);
      float perp = abs(rel.x * (-dir.y) + rel.y * dir.x) * asp;
      float tail = smoothstep(-0.14, 0.0, along) * (1.0 - smoothstep(0.0, 0.012, along));
      float fade = sin(p * 3.14159);
      return exp(-perp * 420.0) * tail * fade;
    }

    void main(){
      float vpAsp=uRes.x/max(1.0,uRes.y);
      vec3 col=vec3(0.0);
      if(uNight<0.995)
        col=paintedSky(uDayTex,uDaySize,vpAsp,vec2(0.473,0.416),vec2(0.687,0.587),vec2(0.275,0.150),0.0);
      if(uNight>0.005){
        vec3 night=paintedSky(uNightTex,uNightSize,vpAsp,vec2(0.484,0.500),vec2(0.681,0.690),vec2(0.328,0.163),1.0);
        col=uNight>=0.995?night:mix(col,night,uNight);
      }

      // Luminous golden star flares on key painting stars & crescent moon
      float nightAsp = uNightSize.x/max(1.0,uNightSize.y);
      vec2 uvN = coverUv(vUv, nightAsp, vpAsp);
      float flares = 0.0;
      flares += starFlare(uvN, vec2(0.90, 0.24), nightAsp, 0.085, 0.4) * 0.55;
      flares += starFlare(uvN, vec2(0.35, 0.74), nightAsp, 0.068, 1.7) * 0.70;
      flares += starFlare(uvN, vec2(0.61, 0.13), nightAsp, 0.052, 2.9) * 0.65;
      flares += starFlare(uvN, vec2(0.71, 0.33), nightAsp, 0.048, 4.1) * 0.60;
      flares += starFlare(uvN, vec2(0.24, 0.24), nightAsp, 0.050, 5.2) * 0.60;
      flares += starFlare(uvN, vec2(0.10, 0.08), nightAsp, 0.046, 3.5) * 0.55;

      // Flowing golden stardust + shooting star (richer in Dark Starry Night, warm sunlit motes in Day)
      float dust = stardust(vUv, vpAsp, uTime);
      float meteor = shootingStar(vUv, vpAsp, uTime) * uNight;

      // Warm Visual LED twinkle on bright painted stars & creamy wind highlights
      float luma=dot(col, vec3(0.299,0.587,0.114));
      float twinkle=0.5+0.5*sin(uTime*2.6 + vUv.x*14.0 - vUv.y*9.0);
      float starGlow=smoothstep(0.54, 0.90, luma)*(0.10 + 0.16*twinkle + uBeat*0.20);
      vec3 glowTint=mix(vec3(1.0,0.94,0.72), vec3(1.0,0.88,0.46), uNight);

      col += glowTint * starGlow;
      col += vec3(1.0, 0.90, 0.56) * flares * mix(0.28, 0.52, uNight) * (1.0 + uBeat*0.4);
      col += vec3(1.0, 0.95, 0.76) * dust * mix(0.32, 0.68, uNight);
      col += vec3(0.92, 0.97, 1.0) * meteor * 0.85;

      // Rich museum oil-paint contrast & vivid saturation
      col=pow(clamp(col, 0.0, 1.0), vec3(1.01));
      float g=dot(col, vec3(0.299,0.587,0.114));
      col=mix(vec3(g), col, mix(1.08, 1.15, uNight));

      gl_FragColor=vec4(col, 1.0);
    }`;

  function compile(type,src){
    const s=gl.createShader(type);
    gl.shaderSource(s,src);gl.compileShader(s);
    if(!gl.getShaderParameter(s,gl.COMPILE_STATUS)){console.warn(gl.getShaderInfoLog(s));return null}
    return s;
  }
  const vs=compile(gl.VERTEX_SHADER,vsSrc),fs=compile(gl.FRAGMENT_SHADER,fsSrc);
  if(!vs||!fs)return;
  const prog=gl.createProgram();
  gl.attachShader(prog,vs);gl.attachShader(prog,fs);gl.linkProgram(prog);
  if(!gl.getProgramParameter(prog,gl.LINK_STATUS))return;
  gl.useProgram(prog);

  const buf=gl.createBuffer();
  gl.bindBuffer(gl.ARRAY_BUFFER,buf);
  gl.bufferData(gl.ARRAY_BUFFER,new Float32Array([-1,-1,1,-1,-1,1,-1,1,1,-1,1,1]),gl.STATIC_DRAW);
  const aPos=gl.getAttribLocation(prog,"aPos");
  gl.enableVertexAttribArray(aPos);
  gl.vertexAttribPointer(aPos,2,gl.FLOAT,false,0,0);

  const uDayTex=gl.getUniformLocation(prog,"uDayTex");
  const uNightTex=gl.getUniformLocation(prog,"uNightTex");
  const uTime=gl.getUniformLocation(prog,"uTime");
  const uNight=gl.getUniformLocation(prog,"uNight");
  const uBeat=gl.getUniformLocation(prog,"uBeat");
  const uRes=gl.getUniformLocation(prog,"uRes");
  const uDaySize=gl.getUniformLocation(prog,"uDaySize");
  const uNightSize=gl.getUniformLocation(prog,"uNightSize");

  let readyCount=0,dayW=1600,dayH=900,nightW=1600,nightH=886;
  function loadTex(url,unit,onDim){
    const tex=gl.createTexture();
    gl.activeTexture(gl.TEXTURE0+unit);
    gl.bindTexture(gl.TEXTURE_2D,tex);
    gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_WRAP_S,gl.CLAMP_TO_EDGE);
    gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_WRAP_T,gl.CLAMP_TO_EDGE);
    gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_MIN_FILTER,gl.LINEAR);
    gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_MAG_FILTER,gl.LINEAR);
    gl.texImage2D(gl.TEXTURE_2D,0,gl.RGBA,1,1,0,gl.RGBA,gl.UNSIGNED_BYTE,new Uint8Array([220,96,24,255]));
    const img=new Image();
    img.crossOrigin="anonymous";
    img.onload=()=>{
      gl.activeTexture(gl.TEXTURE0+unit);
      gl.bindTexture(gl.TEXTURE_2D,tex);
      gl.texImage2D(gl.TEXTURE_2D,0,gl.RGBA,gl.RGBA,gl.UNSIGNED_BYTE,img);
      onDim(img.naturalWidth||1600,img.naturalHeight||900);
      readyCount++;
      if(readyCount>=2&&skyEl&&!motion.matches)skyEl.classList.add("vg-webgl-on");
      start();
    };
    img.src=url;
  }
  loadTex("assets/painted-day.png",0,(w,h)=>{dayW=w;dayH=h});
  loadTex("assets/sky_starry_night.webp?v=2",1,(w,h)=>{nightW=w;nightH=h});
  gl.uniform1i(uDayTex,0);
  gl.uniform1i(uNightTex,1);

  let raf=0,visible=true,running=!document.hidden;
  let nightMix=document.documentElement.dataset.theme==="dark"?1:0;

  function resize(){
    const dpr=Math.min(devicePixelRatio||1,1.6);
    const w=heroEl.clientWidth||innerWidth,h=heroEl.clientHeight||680;
    cv.width=Math.round(w*dpr);cv.height=Math.round(h*dpr);
    gl.viewport(0,0,cv.width,cv.height);
  }

  function frame(ts){
    if(!running||!visible||motion.matches||readyCount<2){raf=0;return}
    const targetNight=document.documentElement.dataset.theme==="dark"?1:0;
    nightMix+=(targetNight-nightMix)*.06;
    const beat=typeof beatEnergy==="number"&&bgmActive?beatEnergy:0;
    gl.uniform1f(uTime,ts*.001);
    gl.uniform1f(uNight,nightMix);
    gl.uniform1f(uBeat,beat);
    gl.uniform2f(uRes,cv.width,cv.height);
    gl.uniform2f(uDaySize,dayW,dayH);
    gl.uniform2f(uNightSize,nightW,nightH);
    gl.drawArrays(gl.TRIANGLES,0,6);
    raf=requestAnimationFrame(frame);
  }

  function start(){if(!raf&&running&&visible&&!motion.matches&&readyCount>=2)raf=requestAnimationFrame(frame)}
  new IntersectionObserver(es=>{visible=es[0].isIntersecting;if(visible)start()},{threshold:0}).observe(heroEl);
  document.addEventListener("visibilitychange",()=>{running=!document.hidden;if(running)start()});
  motion.addEventListener("change",()=>{if(skyEl)skyEl.classList.toggle("vg-webgl-on",!motion.matches&&readyCount>=2);start()});
  cv.addEventListener("webglcontextlost",()=>{running=false;skyEl.classList.remove("vg-webgl-on")});
  new ResizeObserver(resize).observe(heroEl);
  resize();
})();

