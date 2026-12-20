(() => {
  const { clamp, mix, smooth, walls, route, runway } = AerieFlight;
  const T = THREE;
  const sunDirection = new T.Vector3(-.075,.145,.987).normalize();
  const coastSun = new T.Vector3(-.25,.085,.965).normalize();
  const colors = {
    dusk: new T.Color('#80849e'), storm: new T.Color('#607e95'), coast: new T.Color('#a1bcb3'),
    sun: new T.Color('#ffd49c'), lightning: new T.Color('#c9e8ff'),
    warmFill:new T.Color('#ffe3c3'), duskFill:new T.Color('#b7caff'),
  };
  function weatherTexture() {
    const size=128, random=randomFrom(91331);
    const octaves=[3,7,13,25,47].map((period,i)=>({
      period, weight:.52*Math.pow(.48,i), values:Float32Array.from({length:period*period},random),
    }));
    const pixels=new Uint8Array(size*size*4);
    for(let y=0;y<size;y++) {
      for(let x=0;x<size;x++) {
        let grain=0;
        for(const {period,weight,values} of octaves) {
          const u=x*period/size,v=y*period/size;
          const i=Math.floor(u),j=Math.floor(v),a=u-i,b=v-j;
          const right=(i+1)%period,bottom=(j+1)%period;
          const sx=a*a*(3-2*a),sy=b*b*(3-2*b);
          const north=mix(values[j*period+i],values[j*period+right],sx);
          const south=mix(values[bottom*period+i],values[bottom*period+right],sx);
          grain+=mix(north,south,sy)*weight;
        }
        const index=(y*size+x)*4,value=Math.round(clamp(grain*1.065,0,1)*255);
        pixels[index]=value;
        pixels[index+1]=value;
        pixels[index+2]=value;
        pixels[index+3]=255;
      }
    }
    const texture=new T.DataTexture(pixels,size,size,T.RGBAFormat);
    texture.wrapS=T.RepeatWrapping;
    texture.wrapT=T.RepeatWrapping;
    texture.magFilter=T.LinearFilter;
    texture.minFilter=T.LinearMipmapLinearFilter;
    texture.generateMipmaps=true;
    texture.needsUpdate=true;
    return texture;
  }
  const skyMaterial = (patternMap) => new T.ShaderMaterial({
    side: T.BackSide, depthWrite: false, fog: false,
    uniforms: { patternMap:{value:patternMap}, storm: { value: 0 }, coast: { value: 0 }, clock: { value: 0 }, flash: {value:0}, sun: { value: sunDirection.clone() } },
    vertexShader: `
      varying vec3 vDir;
      void main(){vDir=position;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}
    `,
    fragmentShader: `
      varying vec3 vDir;
      uniform float storm, coast, clock, flash;
      uniform vec3 sun;
      uniform sampler2D patternMap;
      void main(){
        vec3 d=normalize(vDir);
        float h=clamp(d.y,0.,1.);
        vec3 low=mix(vec3(.38,.41,.49),vec3(.76,.79,.63),coast);
        vec3 high=mix(vec3(.10,.14,.25),vec3(.17,.43,.48),coast);
        low=mix(low,vec3(.27,.40,.48),storm);
        high=mix(high,vec3(.04,.081,.13),storm);
        vec3 rgb=mix(low,high,pow(h,.51));
        float a=max(dot(d,sun),0.);
        float sunset=pow(a,mix(52.,35.,coast))*(1.-storm);
        rgb+=vec3(.64,.29,.085)*sunset*(.68+.26*coast);
        float solarDisk=smoothstep(.99917,.99955,a)*(1.-storm);
        vec2 p=d.xz/(max(d.y,.02)+.18);
        p=vec2(p.x*3.1,p.y*5.2)+vec2(clock*.013,6.);
        vec2 uv=vec2(p.x*.095,p.y*.16);
        float drift=texture2D(patternMap,uv*.47+vec2(.13,.21)).r;
        float pattern=texture2D(patternMap,uv+vec2(.17,.13)*drift).r;
        float density=smoothstep(.43-storm*.15,.68-storm*.08,pattern)*smoothstep(.003,.12,d.y);
        vec3 warm=mix(vec3(.14,.155,.235),vec3(.43,.438,.51),smoothstep(.46,.69,pattern));
        warm+=vec3(.48,.24,.085)*sunset*smoothstep(.45,.69,pattern);
        warm=mix(warm,vec3(.54,.65,.64),coast);
        vec3 rain=mix(vec3(.048,.075,.12),vec3(.28,.39,.45),smoothstep(.41,.70,pattern));
        rgb=mix(rgb,mix(warm,rain,storm),density*mix(.68,.94,storm));
        float cloudCover=smoothstep(.53,.71,pattern)*density;
        rgb=mix(rgb,vec3(1.,.85,.56),solarDisk*(1.-cloudCover*.85));
        vec3 lightningDir=normalize(vec3(-.26,.27,1.));
        float scatter=pow(max(0.,dot(d,lightningDir)),7.);
        rgb+=vec3(.49,.69,1.)*flash*(.035+.16*scatter);
        gl_FragColor=vec4(rgb,1.);
      }
    `,
  });
  const seaMaterial = (patternMap) => new T.ShaderMaterial({
    uniforms: { patternMap:{value:patternMap}, clock:{value:0}, storm:{value:0}, coast:{value:0}, haze:{value:colors.dusk.clone()} },
    vertexShader: `
      varying vec3 vPoint;
      void main(){vPoint=(modelMatrix*vec4(position,1.)).xyz;gl_Position=projectionMatrix*viewMatrix*vec4(vPoint,1.);}
    `,
    fragmentShader: `
      varying vec3 vPoint;
      uniform float clock, storm, coast;
      uniform vec3 haze;
      uniform sampler2D patternMap;
      void main(){
        vec2 p=vPoint.xz;
        float dist=length(vPoint-cameraPosition);
        vec2 n=vec2(p.x*.095+p.y*.055,p.y*.19);
        float broad=texture2D(patternMap,n*.05+vec2(clock*.026,-clock*.011)).r;
        float wave=sin(n.y*1.83 + broad*9. + clock*1.52)*.5+.5;
        float ripple=smoothstep(.52,.98,wave)*(.36+broad*.64);
        vec3 base=mix(vec3(.063,.139,.19),vec3(.075,.35,.37),coast);
        base=mix(base,vec3(.044,.127,.175),storm);
        vec3 shine=mix(vec3(.75,.35,.189),vec3(.52,.76,.62),coast);
        shine=mix(shine,vec3(.34,.50,.61),storm);
        float reflection=exp(-abs(p.x+88.+.145*(p.y-cameraPosition.z))/(46.+dist*.074));
        base+=shine*ripple*(.085+mix(.44,.59,coast)*reflection)*(1.-.6*storm);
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

  function islandFoundation(x,z,rx,rz,top,seed) {
    const n=28, random=randomFrom(seed), pos=[], shades=[], rings=[];
    const layers=['#304b4d','#998470','#566c62','#7c9b6c'];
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
  function facetGrid(rows, colorAt) {
    const positions=[], shades=[];
    for (let j=0;j<rows.length-1;j++) {
      for (let i=0;i<rows[j].length-1;i++) {
        const a=rows[j][i], b=rows[j][i+1], c=rows[j+1][i], d=rows[j+1][i+1];
        const faces=(i+j)%2?[[a,c,d],[a,d,b]]:[[a,c,b],[b,c,d]];
        for (const face of faces) {
          const tint=colorAt(i,j,face);
          for (const point of face) {
            positions.push(...point);
            shades.push(tint.r,tint.g,tint.b);
          }
        }
      }
    }
    return geometry(positions,shades);
  }

  function fjordWall(side, seed) {
    const random=randomFrom(seed), sections=[];
    const peaks=side<0 ?
      [[1410,109,91],[1585,123,128],[1810,160,103],[2020,115,85],[2175,80,115]] :
      [[1460,128,97],[1680,135,122],[1940,163,91],[2110,76,108],[2250,65,112]];
    const shelves=[
      [0,-.7],[15,.085],[34,.23],[62,.44],[92,.69],[126,.89],
      [155,1],[190,.82],[229,.91],[276,.61],[346,.33],[430,.04],[478,-.03],
    ];
    const palette=['#3c5a67','#4f6873','#536876','#607784','#4c6575','#637985','#5c7383','#597584','#4a6779']
      .map(value=>new T.Color(value));
    for (let z=1180;z<=2520;z+=19+random()*11) {
      const fade=smooth(1190,1425,z)*(1-smooth(2185,2510,z));
      const crest=peaks.reduce((height,[center,peak,width])=>height+peak*Math.exp(-Math.pow((z-center)/width,2)),41);
      const rib=Math.sin(z*.038+side)*11+Math.cos(z*.092)*5;
      const coast=126+15*Math.sin(z*.009+side)+18*Math.cos(z*.004-side);
      const spine=side*(18*Math.sin(z*.012)+14*Math.sin(z*.021+side));
      const row=shelves.map(([distance,height],i)=>{
        const jitter=(random()-.5)*(i===0?8:28);
        const x=side*(coast+distance+jitter)+spine*Math.min(1,distance/160);
        const y=height<0 ? height : (crest*height+rib+(random()-.5)*18)*fade;
        return [x,Math.max(-2,y),z+(random()-.5)*16];
      });
      sections.push(row);
    }
    const highStone=new T.Color('#8196a4');
    const fjord=facetGrid(sections,(i,j,face)=>{
      const height=(face[0][1]+face[1][1]+face[2][1])/3;
      return palette[(i+Math.floor(j/13))%palette.length].clone()
        .lerp(highStone,smooth(65,205,height)*.28).multiplyScalar(.86+random()*.25);
    });
    return new T.Mesh(fjord,geoMat);
  }

  function coastalRidge(x,z,rx,rz,top,seed) {
    const random=randomFrom(seed), rows=[], count=24;
    const outlines=Array.from({length:count},(_,i)=>.86+.22*random()+.10*Math.sin(i*1.72));
    const radii=[[1.03,-.05],[.91,.08],[.75,.28],[.54,.56],[.34,.83],[.11,1],[0,.91]];
    for (const [radius,height] of radii) {
      const ring=outlines.map((point,i)=>{
        const angle=i/count*Math.PI*2;
        const face=.15*Math.sin(angle*3+1.5)+.07*Math.cos(angle*5);
        const elevation=height<0?-1.5:Math.max(-1,top*(height+face*radius+(random()-.5)*.11));
        return [x+Math.cos(angle)*rx*radius*point+rx*(1-radius)*.21,elevation,
          z+Math.sin(angle)*rz*radius*point+rz*(1-radius)*.18];
      });
      ring.push(ring[0]);
      rows.push(ring);
    }
    const foothill=new T.Color('#415b67'), crown=new T.Color('#798b89');
    return new T.Mesh(facetGrid(rows,(_,layer)=>foothill.clone().lerp(crown,layer/6)
      .multiplyScalar(.82+random()*.31)),geoMat);
  }

  function spruceGeometry() {
    const random=randomFrom(139), pieces=[];
    const rings=[
      [[.16,.19],[.48,.24],[.45,.32],[.27,.52],[.10,.68]],
      [[.12,.39],[.38,.43],[.34,.51],[.19,.67],[.06,.81]],
      [[.08,.61],[.26,.64],[.23,.71],[.11,.86],[0,1.01]],
    ];
    const color=new T.Color('#316453');
    for (const tier of rings) {
      const rows=tier.map(([radius,height],j)=>{
        const points=Array.from({length:9},(_,i)=>{
          const a=i/9*Math.PI*2, r=radius*(.77+random()*.44);
          return [Math.cos(a)*r+.04*height,height-.5+(random()-.5)*(j===1?.12:.045),Math.sin(a)*r];
        });
        points.push(points[0]);
        return points;
      });
      pieces.push(facetGrid(rows,(_,j)=>color.clone().multiplyScalar(.69+j*.09+random()*.24)));
    }
    const vertices=[], shades=[];
    for (const piece of pieces) {
      vertices.push(...piece.attributes.position.array);
      shades.push(...piece.attributes.color.array);
      piece.dispose();
    }
    return geometry(vertices,shades);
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
    const markings=new Map();
    function mark(mat,w,h,d,x,y,z) {
      const key=[mat.id,w,h,d].join('/');
      if(!markings.has(key)) markings.set(key,{mat,w,h,d,points:[]});
      markings.get(key).points.push([x,y,z]);
    }
    const asphalt=material('#273441'), concrete=material('#657575'), white=material('#edf5da','#c9e9d1',.23);
    const green=material('#b5ffe1','#6fffc7',2.2), amber=material('#ffe0a2','#ffc26f',2.2), blue=material('#a4c6ff','#82aaff',2.4);
    group.add(islandFoundation(0,2965,114,405,6.35,999));
    box(group,asphalt,runway.width,.55,len,0,runway.elevation,z);
    box(group,concrete,112,1.5,50,-35,7.4,3138);
    for (const edge of [-1,1]) {
      box(group,white,.42,.045,len-5,edge*20.8,8.35,z);
      for (let i=0;i<25;i++) mark(i>21?amber:blue,1.05,.48,.92,edge*23,8.57,runway.start+8+i*19);
      for (let i=0;i<5;i++) mark(white,1.45,.05,12,edge*(4+i*2.7),8.36,runway.start+11);
      for (let i=0;i<8;i++) mark(green,1,.62,1,edge*(1.9+i*2.85),8.5,runway.start-1);
      for (let i=0;i<6;i++) mark(amber,.85,.85,.85,edge*(i>3?5:12),7.4-i*.38,runway.start-16-i*11);
    }
    for(let i=0;i<24;i++) mark(white,.66,.05,9,0,8.34,runway.start+32+i*18);
    for(const x of [-10.5,10.5]) mark(white,3.8,.05,25,x,8.35,runway.start+74);
    const placement=new T.Matrix4();
    for(const {mat,w,h,d,points} of markings.values()) {
      const row=new T.InstancedMesh(new T.BoxGeometry(w,h,d),mat,points.length);
      points.forEach(([x,y,z],i)=>row.setMatrixAt(i,placement.makeTranslation(x,y,z)));
      group.add(row);
    }
    const deck=material('#ccd1b2'), roof=material('#9a483e'), glass=material('#263d4a','#7fe5e0',.18);
    roof.side=T.DoubleSide;
    function slopedRoof(x,w,zp) {
      const left=x-w/2-1.1,right=x+w/2+1.1;
      const front=zp-9.85,back=zp+9.85,edge=14.75,ridge=18.65;
      const panels=[
        left,edge,front, x,ridge,front, left,edge,back,
        left,edge,back, x,ridge,front, x,ridge,back,
        x,ridge,front, right,edge,front, x,ridge,back,
        x,ridge,back, right,edge,front, right,edge,back,
        left,edge,front, right,edge,front, x,ridge,front,
        right,edge,back, left,edge,back, x,ridge,back,
      ];
      group.add(new T.Mesh(geometry(panels),roof));
    }
    for(const [x,w,zp] of [[47,19,2980],[55,27,3032],[43,15,3070],[-51,25,3142]]) {
      box(group,deck,w,7,17,x,11,zp);
      slopedRoof(x,w,zp);
      box(group,glass,w-4,2.1,.2,x,11,zp-8.6);
    }
    box(group,deck,7,24,7,-51,18,3056);
    box(group,glass,11,4.4,11,-51,31,3056);
    box(group,amber,1,1,1,-51,35,3056);
    const treeGeo=spruceGeometry(), treeMat=new T.MeshStandardMaterial({vertexColors:true,roughness:.96,flatShading:true,side:T.DoubleSide});
    const rng=randomFrom(431);
    const needles=['#bdd1b7','#91ac97','#a7b49b','#8cb2a5'].map(tint=>new T.Color(tint));
    const trees=new T.InstancedMesh(treeGeo,treeMat,95),dummy=new T.Object3D();
    for(let i=0;i<95;i++) {
      const h=7+rng()*12, x=(i%2===0?1:-1)*(29+rng()*55), zp=2818+rng()*320;
      dummy.position.set(x,7+h*.31,zp);
      dummy.scale.set(h*.61,h,h*.61);
      dummy.rotation.y=rng()*Math.PI*2;
      trees.setColorAt(i,needles[Math.floor(rng()*needles.length)]);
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
      const lit=material('#ffd57e','#ffab21',1.15);
      const band=material(isStorm?'#267c85':'#a35a42');
      const ring=new T.Mesh(new T.TorusGeometry(g.radius,isStorm?.80:.54,8,72),lit);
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
      return {group,lit,isStorm};
    });
  }
  function lightning(scene) {
    const rng=randomFrom(127), l=new T.Group();
    function branch(origin, direction, steps) {
      const pts=[origin.clone()];
      for(let i=0;i<steps;i++) pts.push(pts.at(-1).clone().add(direction).add(new T.Vector3((rng()-.5)*21,0,(rng()-.5)*28)));
      l.add(new T.Line(new T.BufferGeometry().setFromPoints(pts),new T.LineBasicMaterial({color:'#b8d5fa',transparent:true,opacity:.40,depthWrite:false})));
      return pts;
    }
    const points=branch(new T.Vector3(-107,300,2085),new T.Vector3(-1.9,-12,1.8),18);
    branch(points[5],new T.Vector3(7,-8,-4),8);
    branch(points[9],new T.Vector3(-5,-12,6),6);
    l.visible=false; scene.add(l);
    return l;
  }

  function buildWorld(canvas) {
    const renderer=new T.WebGLRenderer({canvas,antialias:true,powerPreference:'high-performance'});
    const nativeRatio=Math.min(window.devicePixelRatio || 1,1.4);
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
    const patternMap=weatherTexture();
    const sky=new T.Mesh(new T.SphereGeometry(4600,26,18),skyMaterial(patternMap));
    sky.renderOrder=20;
    scene.add(sky);
    const sea=new T.Mesh(new T.PlaneGeometry(10200,10500),seaMaterial(patternMap));
    sea.rotation.x=-Math.PI/2;
    sea.position.set(0,0,1400);
    sea.renderOrder=10;
    scene.add(sea,canyon(-1),canyon(1),fjordWall(-1,1803),fjordWall(1,771));
    const offshore=[
      [-252,2530,64,78,59,991],[264,2530,88,133,109,731],
      [-257,2790,158,242,145,557],[281,3100,167,296,151,611],
      [-283,3430,134,193,111,293],[58,3740,164,154,114,991],
    ];
    for (const [x,z,rx,rz,h,seed] of offshore) scene.add(coastalRidge(x,z,rx,rz,h,seed));
    airport(scene);
    const rings=gateObjects(scene);
    const bolt=lightning(scene);
    const plane=AerieAirframe.build(scene);
    const look=new T.Vector3(), lookTarget=new T.Vector3(), chaseTarget=new T.Vector3();
    const weather=new T.Color(), seaHaze=new T.Color();
    const rand=randomFrom(216);
    const rainSeeds=Array.from({length:190},()=>[rand(),rand(),rand(),rand()]);
    const drops=new Float32Array(rainSeeds.length*6);
    const streakTints=new Float32Array(drops.length);
    const low=new T.Color('#96bbd5'), high=new T.Color('#def3ff');
    rainSeeds.forEach(([a,b,c,gleam],i)=>{
      const strength=(1-c*.61)*(.48+gleam*.52);
      const tail=low.clone().multiplyScalar(strength*.36);
      const tip=low.clone().lerp(high,gleam).multiplyScalar(strength);
      streakTints.set([...tip.toArray(),...tail.toArray()],i*6);
    });
    const rainGeo=new T.BufferGeometry();
    rainGeo.setAttribute('position',new T.BufferAttribute(drops,3).setUsage(T.DynamicDrawUsage));
    rainGeo.setAttribute('color',new T.BufferAttribute(streakTints,3));
    const rainfall=new T.LineBasicMaterial({vertexColors:true,transparent:true,opacity:0,depthWrite:false});
    const rain=new T.LineSegments(rainGeo,rainfall);
    rain.frustumCulled=false;
    scene.add(rain);
    const gold=new T.Color('#ffd374'), amber=new T.Color('#ff9d20'), distant=new T.Color('#65868d');
    const cycle=(value)=>value-Math.floor(value);
    const renderRatios=[1,.82,.68];
    const rainCounts=[190,135,88];
    let width=0,height=0,quality=0,averageMs=16.7,levelAge=0,fastMs=0,lastTime=-1;
    function adapt(frameMs, flying) {
      if(!flying||frameMs<0||frameMs>250) return false;
      const duration=Math.min(100,frameMs);
      averageMs+=(frameMs-averageMs)*(1-Math.exp(-duration/440));
      levelAge+=duration;
      fastMs=averageMs<18.4?fastMs+duration:0;
      const limit=quality===0?24:32;
      const previous=quality;
      if(levelAge>720 && averageMs>limit && quality<renderRatios.length-1) quality++;
      else if(fastMs>3200 && quality>0) quality--;
      if(quality===previous) return false;
      levelAge=0;
      fastMs=0;
      return true;
    }
    function draw(s, flash, frameMs, flying, touchView) {
      const w=canvas.clientWidth,h=canvas.clientHeight,portrait=w/h<.85;
      const scaleChanged=adapt(frameMs,flying);
      const resized=w!==width||h!==height;
      if(resized||scaleChanged) {
        width=w;height=h;
        renderer.setPixelRatio(nativeRatio*renderRatios[quality]);
        renderer.setSize(w,h,false);
        cam.aspect=w/h;
      }
      const cameraSeconds=clamp(s.t-lastTime,0,.085);
      const reset=lastTime<0||s.t<lastTime;
      lastTime=s.t;
      const immediate=reset||touchView;
      const response=immediate?1:1-Math.exp(-8.5*cameraSeconds);
      const aimResponse=immediate?1:1-Math.exp(-6.3*cameraSeconds);
      const coast=smooth(2185,2575,s.z), camDistance=portrait?41:31;
      chaseTarget.set(-s.x+s.dx*.14,s.y+8.8,s.z-camDistance);
      lookTarget.set(-s.x-s.dx*.39,s.y+4.4,s.z+104);
      cam.position.lerp(chaseTarget,response);
      look.lerp(lookTarget,aimResponse);
      const baseFov=portrait?69:56;
      const desiredFov=baseFov+(touchView?0:clamp((s.speed-45)*.13,-1.7,1.7));
      const fov=resized||immediate?desiredFov:mix(cam.fov,desiredFov,aimResponse);
      if(resized||Math.abs(cam.fov-fov)>.045) {
        cam.fov=fov;
        cam.updateProjectionMatrix();
      }
      cam.lookAt(look);
      sky.position.copy(cam.position);
      weather.copy(colors.dusk).lerp(colors.coast,coast).lerp(colors.storm,s.storm);
      scene.fog.color.copy(weather);
      const twilight=(1-coast)*(1-s.storm);
      scene.fog.density=.00092+s.storm*.00108+twilight*.00012;
      sky.material.uniforms.sun.value.copy(sunDirection).lerp(coastSun,coast).normalize();
      sun.position.set(-140+116*twilight,85-38*twilight,-75+320*twilight);
      ambient.color.copy(colors.warmFill).lerp(colors.duskFill,twilight);
      sun.color.copy(colors.sun).lerp(colors.lightning,s.storm*.77);
      sun.intensity=2.3-s.storm*1.62+twilight*.47+flash*.84;
      ambient.intensity=1.9-s.storm*.81-twilight*.62+flash*.45;
      for (const mat of [sky.material,sea.material]) {
        mat.uniforms.clock.value=s.t;
        mat.uniforms.storm.value=s.storm;
        mat.uniforms.coast.value=coast;
      }
      sky.material.uniforms.flash.value=flash;
      sea.material.uniforms.haze.value.copy(seaHaze.copy(weather).convertLinearToSRGB());
      rings.forEach(({group,lit,isStorm},i)=>{
        group.visible=i>=s.gate-1 && i<=s.gate+2;
        const active=i===s.gate;
        lit.color.copy(active||!isStorm?gold:distant);
        lit.emissive.copy(active||!isStorm?amber:distant);
        lit.emissiveIntensity=(active?1.38:isStorm?.115:.45)+(active?Math.sin(s.t*3-i)*.12:0);
      });
      bolt.visible=flash>.14 && s.z>1480 && s.z<1790;
      if (bolt.visible) {
        const opacity=Math.min(.57,flash*.73);
        for (const branch of bolt.children) branch.material.opacity=opacity;
      }
      rain.visible=s.storm>.06;
      if(rain.visible) {
        const population=rainCounts[quality];
        rainGeo.setDrawRange(0,population*2);
        for(let i=0;i<population;i++) {
          const [a,b,c,gleam]=rainSeeds[i], j=i*6;
          const depth=12+c*170;
          const gust=.54+s.wind*.041;
          const span=2.45*depth;
          const x=cam.position.x+(cycle(a-s.t*(.12+gust*.15))-.5)*span;
          const y=cam.position.y+(cycle(b-s.t*(.61+gleam*.29))-.5)*depth*1.64;
          const z=cam.position.z+depth;
          const length=(2.65+c*6.0+gleam*3.0)*(.8+s.storm*.2);
          drops[j]=x;
          drops[j+1]=y;
          drops[j+2]=z;
          drops[j+3]=x+length*gust;
          drops[j+4]=y+length;
          drops[j+5]=z+length*.31;
        }
        rainfall.opacity=s.storm*[.68,.74,.80][quality];
        rainGeo.attributes.position.needsUpdate=true;
      }
      plane.draw(s,cameraSeconds,immediate);
      renderer.render(scene,cam);
    }
    return {draw};
  }
  window.AerieScenery={buildWorld};
})();
