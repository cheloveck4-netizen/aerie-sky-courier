(() => {
  const { clamp, mix, smooth, walls, route, runway } = AerieFlight;
  const T = THREE;
  const sunDirection = new T.Vector3(-.25, .085, .965).normalize();
  const colors = {
    dusk: new T.Color('#c88873'), storm: new T.Color('#344f61'), coast: new T.Color('#a1bcb3'),
    sun: new T.Color('#ffd49c'), lightning: new T.Color('#c9e8ff'),
  };
  const shaderNoise = `
    float hash(vec2 p) { return fract(sin(dot(p, vec2(127.1,311.7))) * 43758.5453); }
    float noise(vec2 p) {
      vec2 i = floor(p), f = fract(p);
      vec2 u = f*f*(3.0-2.0*f);
      return mix(mix(hash(i),hash(i+vec2(1,0)),u.x),mix(hash(i+vec2(0,1)),hash(i+vec2(1,1)),u.x),u.y);
    }
    float fbm(vec2 p) {
      float v = 0.0, m = .53;
      for(int i=0;i<5;i++){ v+=noise(p)*m; p=mat2(1.63,-1.17,1.17,1.63)*p; m*=.49; }
      return v;
    }`;
  const skyMaterial = () => new T.ShaderMaterial({
    side: T.BackSide, depthWrite: false, fog: false,
    uniforms: { storm: { value: 0 }, coast: { value: 0 }, clock: { value: 0 }, flash: {value:0}, sun: { value: sunDirection } },
    vertexShader: `
      varying vec3 vDir;
      void main(){vDir=position;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}
    `,
    fragmentShader: `
      varying vec3 vDir;
      uniform float storm, coast, clock, flash;
      uniform vec3 sun;
      ${shaderNoise}
      void main(){
        vec3 d=normalize(vDir);
        float h=clamp(d.y,0.,1.);
        vec3 low=mix(vec3(.96,.53,.35),vec3(.76,.79,.63),coast);
        vec3 high=mix(vec3(.13,.185,.34),vec3(.17,.43,.48),coast);
        low=mix(low,vec3(.205,.31,.375),storm);
        high=mix(high,vec3(.04,.081,.13),storm);
        vec3 rgb=mix(low,high,pow(h,.51));
        float a=max(dot(d,sun),0.);
        rgb+=vec3(.48,.25,.07)*pow(a,35.)*(1.-storm)*(.66+coast*.28);
        rgb=mix(rgb,vec3(1.,.89,.57),smoothstep(.99835,.99885,a)*(1.-storm));
        vec2 p=d.xz/(max(d.y,.02)+.18);
        p=vec2(p.x*3.1,p.y*5.2)+vec2(clock*.013,6.);
        float pattern=fbm(p+fbm(p*.67)*2.1);
        float density=smoothstep(.43-storm*.15,.68-storm*.08,pattern)*smoothstep(.003,.12,d.y);
        vec3 warm=mix(vec3(.25,.153,.26),vec3(.83,.57,.45),smoothstep(.46,.69,pattern));
        warm=mix(warm,vec3(.54,.65,.64),coast);
        vec3 rain=mix(vec3(.048,.075,.12),vec3(.28,.39,.45),smoothstep(.41,.70,pattern));
        rgb=mix(rgb,mix(warm,rain,storm),density*mix(.68,.94,storm));
        rgb+=vec3(.59,.79,1.)*flash*.25;
        gl_FragColor=vec4(rgb,1.);
      }
    `,
  });
  const seaMaterial = () => new T.ShaderMaterial({
    uniforms: { clock:{value:0}, storm:{value:0}, coast:{value:0}, haze:{value:colors.dusk.clone()} },
    vertexShader: `
      varying vec3 vPoint;
      void main(){vPoint=(modelMatrix*vec4(position,1.)).xyz;gl_Position=projectionMatrix*viewMatrix*vec4(vPoint,1.);}
    `,
    fragmentShader: `
      varying vec3 vPoint;
      uniform float clock, storm, coast;
      uniform vec3 haze;
      ${shaderNoise}
      void main(){
        vec2 p=vPoint.xz;
        float dist=length(vPoint-cameraPosition);
        vec2 n=vec2(p.x*.095+p.y*.055,p.y*.19);
        float broad=fbm(n*.34+vec2(clock*.17,-clock*.073));
        float wave=sin(n.y*1.83 + broad*9. + clock*1.52)*.5+.5;
        float ripple=smoothstep(.52,.98,wave)*(.36+broad*.64);
        vec3 base=mix(vec3(.083,.174,.22),vec3(.075,.35,.37),coast);
        base=mix(base,vec3(.044,.127,.175),storm);
        vec3 shine=mix(vec3(.75,.35,.189),vec3(.52,.76,.62),coast);
        shine=mix(shine,vec3(.34,.50,.61),storm);
        float reflection=exp(-abs(p.x+88.+.145*(p.y-cameraPosition.z))/(46.+dist*.074));
        base+=shine*ripple*(.09+.59*reflection)*(1.-.6*storm);
        base+=vec3(.064,.12,.125)*smoothstep(.65,.86,broad);
        float fog=1.-exp(-dist*dist*(.00000065+storm*.000001));
        gl_FragColor=vec4(mix(base,haze,fog),1.);
      }
    `,
  });
  function randomFrom(seed) {
    return () => {
      seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0;
      return seed / 4294967296;
    };
  }
  function geometry(positions, shades) {
    const mesh = new T.BufferGeometry();
    mesh.setAttribute('position', new T.Float32BufferAttribute(positions, 3));
    if (shades) mesh.setAttribute('color', new T.Float32BufferAttribute(shades, 3));
    mesh.computeVertexNormals();
    return mesh;
  }
  const geoMat = new T.MeshStandardMaterial({ vertexColors: true, flatShading:true, roughness: .97, side:T.DoubleSide });

  function canyon(side) {
    const random = randomFrom(side > 0 ? 715 : 120);
    const rows = [];
    const strata = ['#553639','#aa6454','#704453','#ce8666','#a55c4f','#e19b75','#a7685b','#cc906d','#a66e60','#deaa7a'].map(c => new T.Color(c));
    for (let z = -430; z <= 1450; z += 13) {
      const wall = walls(z)[side > 0 ? 1 : 0];
      const edge = 1 - smooth(1120,1460,z);
      const h = (162 + 20*Math.cos(z*.035) + 31*Math.sin(z*.012+side) + 17*Math.sin(z*.072)) * edge;
      const river = Math.max(.35,(1-smooth(1000,1470,z))*2);
      const x = (spread) => -(wall + spread * side);
      rows.push([[-22,river],[-1,h*.13],[6,h*.21],[10,h*.36],[9,h*.41],[22,h*.64],[19,h*.68],[31,h*.91],[54,h],[86,h*.95],[126,h*.87],[188,h*.66],[277,h*.37],[460,1]].map(([span, y], i) => [
        x(span+(random()-.5)*(i===0?2:11)), Math.max(-1,y+(random()-.5)*8*edge), z+(random()-.5)*12,
      ]));
    }
    const p=[], c=[];
    for (let row=0; row<rows.length-1; row++) {
      for (let col=0; col<rows[row].length-1; col++) {
        const a=rows[row][col], b=rows[row+1][col], d=rows[row][col+1], e=rows[row+1][col+1];
        const shade=strata[col%strata.length].clone().multiplyScalar(.82+random()*.22);
        for (const point of [a,b,d,d,b,e]) {
          p.push(...point); c.push(shade.r,shade.g,shade.b);
        }
      }
    }
    return new T.Mesh(geometry(p,c),geoMat);
  }

  function rockIsland(x,z,rx,rz,top,seed,grass) {
    const n=28, random=randomFrom(seed), pos=[], shades=[], rings=[];
    const layers = grass ? ['#304b4d','#998470','#566c62','#7c9b6c'] : ['#304858','#586371','#827c72','#6f726e'];
    const r = Array.from({length:n},()=>.89+random()*.24);
    for (const [radius,height] of [[1.05,-2],[1,2],[.86,top*.38],[.73,top],[.035,top+1]]) {
      rings.push(r.map((factor,i)=>{
        const a=i/n*Math.PI*2;
        return [x+Math.cos(a)*rx*radius*factor,height+(radius>.8?(random()-.5)*3:0),z+Math.sin(a)*rz*radius*factor];
      }));
    }
    for (let j=0;j<rings.length-1;j++) {
      const color=new T.Color(layers[j]);
      for(let i=0;i<n;i++) {
        const next=(i+1)%n, tint=color.clone().multiplyScalar(.83+random()*.3);
        for(const v of [rings[j][i],rings[j][next],rings[j+1][i],rings[j+1][i],rings[j][next],rings[j+1][next]]) {
          pos.push(...v); shades.push(tint.r,tint.g,tint.b);
        }
      }
    }
    return new T.Mesh(geometry(pos,shades),geoMat);
  }
  const material = (color, emissive=0, strength=1) => new T.MeshStandardMaterial({color,emissive,emissiveIntensity:strength,roughness:.72});
  function box(group, mat, w,h,d, x,y,z) {
    const mesh=new T.Mesh(new T.BoxGeometry(w,h,d),mat);
    mesh.position.set(x,y,z);
    group.add(mesh);
    return mesh;
  }
  function airport(scene) {
    const group=new T.Group();
    scene.add(group);
    const z=(runway.start+runway.end)/2, len=runway.end-runway.start;
    const asphalt=material('#273441'), concrete=material('#657575'), white=material('#edf5da','#c9e9d1',.23);
    const green=material('#b5ffe1','#6fffc7',2.2), amber=material('#ffe0a2','#ffc26f',2.2), blue=material('#a4c6ff','#82aaff',2.4);
    group.add(rockIsland(0,2965,114,405,6.35,999,true));
    box(group,asphalt,runway.width,.55,len,0,runway.elevation,z);
    box(group,concrete,112,1.5,50,-35,7.4,3138);
    for (const edge of [-1,1]) {
      box(group,white,.42,.045,len-5,edge*20.8,8.35,z);
      for (let i=0;i<25;i++) box(group,i>21?amber:blue,1.05,.48,.92,edge*23,8.57,runway.start+8+i*19);
      for (let i=0;i<5;i++) box(group,white,1.45,.05,12,edge*(4+i*2.7),8.36,runway.start+11);
      for (let i=0;i<8;i++) box(group,green,1,.62,1,edge*(1.9+i*2.85),8.5,runway.start-1);
      for (let i=0;i<6;i++) box(group,amber,.85,.85,.85,edge*(i>3?5:12),7.4-i*.38,runway.start-16-i*11);
    }
    for(let i=0;i<24;i++) box(group,white,.66,.05,9,0,8.34,runway.start+32+i*18);
    for(const x of [-10.5,10.5]) box(group,white,3.8,.05,25,x,8.35,runway.start+74);
    const deck=material('#ccd1b2'), roof=material('#9a483e'), glass=material('#263d4a','#7fe5e0',.18);
    for(const [x,w,zp] of [[47,19,2980],[55,27,3032],[43,15,3070],[-51,25,3142]]) {
      box(group,deck,w,7,17,x,11,zp);
      box(group,roof,w+2,1.1,19,x,15,zp);
      box(group,glass,w-4,2.1,.2,x,11,zp-8.6);
    }
    box(group,deck,7,24,7,-51,18,3056);
    box(group,glass,11,4.4,11,-51,31,3056);
    box(group,amber,1,1,1,-51,35,3056);
    const treeGeo=new T.ConeGeometry(1,1,6), treeMat=material('#2b6356');
    const rng=randomFrom(431);
    const trees=new T.InstancedMesh(treeGeo,treeMat,95),dummy=new T.Object3D();
    for(let i=0;i<95;i++) {
      const h=7+rng()*12, x=(i%2===0?1:-1)*(29+rng()*55), zp=2818+rng()*320;
      dummy.position.set(x,7+h*.49,zp); dummy.scale.set(h*.26,h,h*.26); dummy.rotation.y=rng()*6.2;
      dummy.updateMatrix();
      trees.setMatrixAt(i,dummy.matrix);
    }
    group.add(trees);
  }

  function gateObjects(scene) {
    return route.map((g,i)=>{
      const group=new T.Group();
      group.position.set(-g.x,g.y,g.z);
      const isStorm=i>=4;
      const lit=material(isStorm?'#b8ffff':'#ffd590',isStorm?'#64fafa':'#ffaf50',1.25);
      const band=material(isStorm?'#267c85':'#a35a42');
      const ring=new T.Mesh(new T.TorusGeometry(g.radius,.54,8,72),lit);
      group.add(ring);
      const outer=new T.Mesh(new T.TorusGeometry(g.radius+1.6,.27,7,64),band);
      group.add(outer);
      for(let j=0;j<12;j++) {
        const theta=j*Math.PI/6, rr=g.radius+1.05;
        const pivot=new T.Group();
        pivot.rotation.z=theta;
        box(pivot,j%3===0?lit:band,3.8,j%3===0?1.34:.76,1,rr,0,0);
        group.add(pivot);
      }
      scene.add(group);
      return {group,lit};
    });
  }
  function lightning(scene) {
    const rng=randomFrom(127), l=new T.Group();
    function branch(origin, direction, steps) {
      const pts=[origin.clone()];
      for(let i=0;i<steps;i++) pts.push(pts.at(-1).clone().add(direction).add(new T.Vector3((rng()-.5)*21,0,(rng()-.5)*28)));
      l.add(new T.Line(new T.BufferGeometry().setFromPoints(pts),new T.LineBasicMaterial({color:'#d7f0ff',transparent:true,opacity:.8,depthWrite:false})));
      return pts;
    }
    const points=branch(new T.Vector3(-190,242,1960),new T.Vector3(-1,-14,5),16);
    branch(points[5],new T.Vector3(7,-8,-4),8);
    branch(points[9],new T.Vector3(-5,-12,6),6);
    l.visible=false; scene.add(l);
    return l;
  }

  function buildWorld(canvas) {
    const renderer=new T.WebGLRenderer({canvas,antialias:true,powerPreference:'high-performance'});
    renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1,1.4));
    renderer.setClearColor(0x263957);
    renderer.toneMapping=T.ACESFilmicToneMapping;
    renderer.toneMappingExposure=1.28;
    const scene=new T.Scene();
    scene.fog=new T.FogExp2(colors.dusk,.00095);
    const cam=new T.PerspectiveCamera(57,1,1,5500);
    const ambient=new T.HemisphereLight('#ffe3c3','#725057',2.05);
    const sun=new T.DirectionalLight('#ffc88e',2.55);
    sun.position.set(-140,85,-75);
    scene.add(sun,ambient);
    const sky=new T.Mesh(new T.SphereGeometry(4600,26,18),skyMaterial());
    sky.renderOrder=-10;
    scene.add(sky);
    const sea=new T.Mesh(new T.PlaneGeometry(10200,10500),seaMaterial());
    sea.rotation.x=-Math.PI/2;
    sea.position.set(0,0,1400);
    scene.add(sea,canyon(-1),canyon(1));
    for(const [x,z,rx,rz,h,seed] of [[-273,1500,67,81,104,75],[188,1585,38,53,55,33],[259,1760,82,87,90,62],[-199,1890,40,47,85,627],[-143,2350,34,46,54,981],[175,2480,95,96,98,737],[-232,2680,96,183,91,557],[284,3040,158,240,125,611],[-291,3400,111,182,89,293],[65,3760,110,115,74,991]]) {
      scene.add(rockIsland(x,z,rx,rz,h,seed,false));
    }
    airport(scene);
    const rings=gateObjects(scene);
    const bolt=lightning(scene);
    const plane=AerieAirframe.build(scene);
    const look=new T.Vector3();
    const weather=new T.Color();
    const drops=new Float32Array(2*3*135);
    const rainGeo=new T.BufferGeometry();
    rainGeo.setAttribute('position',new T.BufferAttribute(drops,3));
    const rain=new T.LineSegments(rainGeo,new T.LineBasicMaterial({color:'#afdcfa',transparent:true,opacity:.29,depthWrite:false}));
    rain.frustumCulled=false;
    scene.add(rain);
    const rand=randomFrom(216);
    const seed=Array.from({length:135},()=>[rand(),rand(),rand()]);
    let width=0,height=0;
    function draw(s, flash) {
      const w=canvas.clientWidth,h=canvas.clientHeight;
      if(w!==width||h!==height) {
        width=w;height=h;
        renderer.setSize(w,h,false);
        cam.aspect=w/h;
        cam.fov=w/h<.85?69:56;
        cam.updateProjectionMatrix();
      }
      const coast=smooth(2185,2575,s.z), camDistance=w/h<.85?41:31;
      cam.position.set(-s.x+s.dx*.14,s.y+8.8,s.z-camDistance);
      look.set(-s.x-s.dx*.39,s.y+4.4,s.z+104);
      cam.lookAt(look);
      sky.position.copy(cam.position);
      weather.copy(colors.dusk).lerp(colors.coast,coast).lerp(colors.storm,s.storm);
      scene.fog.color.copy(weather);
      scene.fog.density=.00092+s.storm*.0007;
      sun.color.copy(colors.sun).lerp(colors.lightning,s.storm*.77);
      sun.intensity=2.3-s.storm*1.55+flash*2.2;
      ambient.intensity=1.9-s.storm*.76+flash;
      for (const mat of [sky.material,sea.material]) {
        mat.uniforms.clock.value=s.t;
        mat.uniforms.storm.value=s.storm;
        mat.uniforms.coast.value=coast;
      }
      sky.material.uniforms.flash.value=flash;
      sea.material.uniforms.haze.value.setRGB(...weather.clone().convertLinearToSRGB().toArray());
      rings.forEach(({group,lit},i)=>{
        group.visible=i>=s.gate-1 && i<=s.gate+2;
        lit.emissiveIntensity=(i===s.gate?1.5:.53) + Math.sin(s.t*3-i)*.15;
      });
      bolt.visible=flash>.13 && s.z>1320 && s.z<1910;
      rain.visible=s.storm>.05;
      if(rain.visible) {
        for(let i=0;i<seed.length;i++){
          const [a,b,c]=seed[i], j=i*6;
          const x=-s.x+(a-.5)*140, y=s.y+((b+20-s.t*.68)%1-.5)*84, z=s.z+((c+80-s.t*.85)%1)*210-27;
          drops.set([x,y,z,x+.64,y+2.6,z+.23],j);
        }
        rain.material.opacity=s.storm*.30;
        rainGeo.attributes.position.needsUpdate=true;
      }
      plane.draw(s);
      renderer.render(scene,cam);
    }
    return {draw};
  }
  window.AerieScenery={buildWorld};
})();
