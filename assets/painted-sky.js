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

    // Shared 1889 Starry Night Vortex & Wind Field (exact match for both Orange Day & Cobalt 1889 Night)
    vec2 flowField(vec2 p, float asp, float protectCypress){
      vec2 f=vec2(0.58, sin(p.x*6.2831*1.10 + p.y*2.0)*0.24);

      // 1. Great Central Double Swirl (0.49, 0.47, CCW)
      vec2 d1=p-vec2(0.49,0.47); d1.x*=asp;
      float r1=length(d1)+0.001;
      vec2 t1=vec2(-d1.y, d1.x)/r1; t1.x/=asp;
      f+=t1*(exp(-(r1*r1)/0.044)*2.35);

      // 2. Interlocking Right Counter-Swirl (0.68, 0.68, CW)
      vec2 d2=p-vec2(0.68,0.68); d2.x*=asp;
      float r2=length(d2)+0.001;
      vec2 t2=vec2(d2.y, -d2.x)/r2; t2.x/=asp;
      f+=t2*(exp(-(r2*r2)/0.022)*2.05);

      // 3. Golden Crescent Sun / Moon Halo (0.90, 0.24, CCW)
      vec2 d3=p-vec2(0.90,0.24); d3.x*=asp;
      float r3=length(d3)+0.001;
      vec2 t3=vec2(-d3.y, d3.x)/r3; t3.x/=asp;
      f+=t3*(exp(-(r3*r3)/0.030)*1.95);

      // 4. Radiant Venus Star Halo (0.35, 0.77, CCW)
      vec2 d4=p-vec2(0.35,0.77); d4.x*=asp;
      float r4=length(d4)+0.001;
      vec2 t4=vec2(-d4.y, d4.x)/r4; t4.x/=asp;
      f+=t4*(exp(-(r4*r4)/0.015)*1.85);

      // 5. Upper-Right & Mid-Right Stars (0.61, 0.13) & (0.71, 0.33)
      vec2 d5=p-vec2(0.61,0.13); d5.x*=asp;
      float r5=length(d5)+0.001;
      vec2 t5=vec2(d5.y, -d5.x)/r5; t5.x/=asp;
      f+=t5*(exp(-(r5*r5)/0.010)*1.65);

      vec2 d6=p-vec2(0.71,0.33); d6.x*=asp;
      float r6=length(d6)+0.001;
      vec2 t6=vec2(-d6.y, d6.x)/r6; t6.x/=asp;
      f+=t6*(exp(-(r6*r6)/0.009)*1.55);

      // 6. Upper-Left Star (0.24, 0.24)
      vec2 d7=p-vec2(0.24,0.24); d7.x*=asp;
      float r7=length(d7)+0.001;
      vec2 t7=vec2(-d7.y, d7.x)/r7; t7.x/=asp;
      f+=t7*(exp(-(r7*r7)/0.008)*1.50);

      // Protect dark cypress tree in 1889 Night painting so it sways gently instead of smearing
      float cxMask=smoothstep(0.11,0.17,p.x)*(1.0-smoothstep(0.24,0.31,p.x))*smoothstep(0.16,0.34,p.y);
      float skyFactor=1.0 - cxMask*0.86*protectCypress;
      return f*skyFactor;
    }

    vec2 advectRK2(vec2 uv, float amt, float asp, float protectCypress){
      vec2 k1=flowField(uv, asp, protectCypress);
      vec2 mid=clamp(uv - k1*(amt*0.5), 0.002, 0.998);
      vec2 k2=flowField(mid, asp, protectCypress);
      return clamp(uv - k2*amt, 0.002, 0.998);
    }

    vec3 sampleCrisp(sampler2D tex, vec2 imgSize, vec2 uv, float t, float strength, float asp, float protectCypress){
      float p0=fract(t);
      float p1=fract(t+0.5);
      float rawW=abs(2.0*p0-1.0);
      float w=smoothstep(0.08, 0.92, rawW);
      vec2 uv0=advectRK2(uv, (p0-0.5)*strength, asp, protectCypress);
      vec2 uv1=advectRK2(uv, (p1-0.5)*strength, asp, protectCypress);
      vec3 c=mix(texture2D(tex, uv0).rgb, texture2D(tex, uv1).rgb, w);

      // Subtle impasto unsharp clarity so thick oil brushstrokes remain razor-sharp
      vec2 px=1.0/imgSize;
      vec3 blur=(
        texture2D(tex, clamp(uv0+vec2(px.x,0.0),0.002,0.998)).rgb +
        texture2D(tex, clamp(uv0-vec2(px.x,0.0),0.002,0.998)).rgb +
        texture2D(tex, clamp(uv0+vec2(0.0,px.y),0.002,0.998)).rgb +
        texture2D(tex, clamp(uv0-vec2(0.0,px.y),0.002,0.998)).rgb
      )*0.25;
      return clamp(c + (c - blur)*0.34, 0.0, 1.0);
    }

    void main(){
      float vpAsp=uRes.x/max(1.0,uRes.y);
      vec2 uvD=coverUv(vUv, uDaySize.x/max(1.0,uDaySize.y), vpAsp);
      vec2 uvN=coverUv(vUv, uNightSize.x/max(1.0,uNightSize.y), vpAsp);

      float speed=0.13 + uBeat*0.03;
      float t=uTime*speed;
      float strength=0.048 + uBeat*0.012;

      vec3 col=vec3(0.0);
      if(uNight<0.995){
        col=sampleCrisp(uDayTex, uDaySize, uvD, t, strength, uDaySize.x/uDaySize.y, 0.0);
      }
      if(uNight>0.005){
        vec3 colN=sampleCrisp(uNightTex, uNightSize, uvN, t, strength, uNightSize.x/uNightSize.y, 1.0);
        col=uNight>0.995?colN:mix(col, colN, uNight);
      }

      // Warm Visual LED twinkle on golden stars, crescent orb & creamy wind highlights
      float luma=dot(col, vec3(0.299,0.587,0.114));
      float twinkle=0.5+0.5*sin(uTime*2.4 + vUv.x*14.0 - vUv.y*9.0);
      float starGlow=smoothstep(0.56, 0.92, luma)*(0.09 + 0.14*twinkle + uBeat*0.18);
      vec3 glowTint=mix(vec3(1.0,0.94,0.72), vec3(1.0,0.86,0.42), uNight);
      col+=glowTint*starGlow;

      // Rich museum oil-paint contrast & vivid saturation
      col=pow(clamp(col, 0.0, 1.0), vec3(1.01));
      float g=dot(col, vec3(0.299,0.587,0.114));
      col=mix(vec3(g), col, mix(1.08, 1.14, uNight));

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
      if(readyCount>=2&&skyEl)skyEl.classList.add("vg-webgl-on");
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
  motion.addEventListener("change",start);
  cv.addEventListener("webglcontextlost",()=>{running=false;skyEl.classList.remove("vg-webgl-on")});
  new ResizeObserver(resize).observe(heroEl);
  resize();
})();

