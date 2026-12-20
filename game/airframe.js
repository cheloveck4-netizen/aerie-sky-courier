(() => {
  const T=THREE;
  const enamel=(color,metalness=.1,roughness=.49)=>new T.MeshStandardMaterial({color,metalness,roughness,side:T.DoubleSide});
  const ivory=enamel('#efddbc'), light=enamel('#fff1d2'), vermilion=enamel('#dc5b33'), dark=enamel('#20343b'),
    trim=enamel('#978b74',.37), glass=enamel('#183f4e',.28,.25), rubber=enamel('#25252b',0,.97);
  const lamp=(color)=>new T.MeshStandardMaterial({color,emissive:color,emissiveIntensity:2});
  const red=lamp('#ff5141'), mint=lamp('#88ffdc'), amber=lamp('#ffd092'), white=lamp('#f7edce');
  const mesh=(parent,geometry,mat,x=0,y=0,z=0)=>{
    const part=new T.Mesh(geometry,mat);
    part.position.set(x,y,z);
    parent.add(part);
    return part;
  };
  const box=(parent,mat,w,h,d,x=0,y=0,z=0)=>mesh(parent,new T.BoxGeometry(w,h,d),mat,x,y,z);
  function skin(parent, rings, mat, axis='z') {
    const points=[];
    for (let i=0;i<rings.length-1;i++) {
      const a=rings[i],b=rings[i+1];
      for(let j=0;j<a.length;j++){
        const next=(j+1)%a.length;
        for(const v of [a[j],a[next],b[j],a[next],b[next],b[j]]) points.push(...(axis==='x'?[v[2],v[1],v[0]]:v));
      }
    }
    const geo=new T.BufferGeometry();
    geo.setAttribute('position',new T.Float32BufferAttribute(points,3));
    geo.computeVertexNormals();
    return mesh(parent,geo,mat);
  }
  function round(parent, sections, mat) {
    return skin(parent,sections.map(([z,w,h,cy])=>Array.from({length:14},(_,j)=>{
      const a=j/14*Math.PI*2;
      return [w*Math.cos(a),cy+h*Math.sin(a),z];
    })),mat);
  }

  function wing(parent, sections, side, color, axisY=0) {
    return skin(parent,sections.map(([x,front,back,width,taper])=>[
      [front,axisY+taper,x*side],[front*.82+back*.18,axisY+width+taper,x*side],
      [back+.22,axisY+taper+.045,x*side],[back,axisY+taper-width*.27,x*side],
      [front*.73+back*.27,axisY+taper-width*.62,x*side],
    ]),color,'x');
  }
  function tail(parent) {
    skin(parent,[
      [[-.22,.48,-4.1],[.22,.48,-4.1],[.20,.50,-7.2],[-.20,.50,-7.2]],
      [[-.16,2.38,-5.9],[.16,2.38,-5.9],[.12,2.38,-7.35],[-.12,2.38,-7.35]],
      [[-.03,2.64,-6.15],[.03,2.64,-6.15],[.05,2.64,-7.22],[-.05,2.64,-7.22]],
    ],vermilion);
    for(const dir of [-1,1]) {
      wing(parent,[[.15,-4.7,-6.7,.16,0],[2.65,-5.6,-7.25,.10,.08],[3.1,-5.95,-7.05,.04,.16]],dir,light,.57);
      box(parent,white,.16,.13,.18,dir*2.9,.75,-6.66);
    }
    box(parent,dark,1,.42,.50,0,.24,-6.63);
    box(parent,white,.23,.17,.24,0,.44,-7.21);
  }
  function nacelle(parent,x) {
    const g=new T.Group();
    g.position.set(x,.31,.52);
    parent.add(g);
    round(g,[[-2.25,.08,.08,0],[-1.95,.36,.33,0],[-.7,.73,.60,0],[1,.69,.66,0],[1.68,.64,.59,0],[1.87,.46,.43,0]],ivory);
    round(g,[[1.27,.71,.64,0],[1.68,.66,.61,0],[1.90,.46,.44,0]],vermilion);
    round(g,[[1.86,.32,.32,0],[2.14,.28,.28,0],[2.34,.04,.04,0]],trim);
    const prop=new T.Group();
    prop.position.z=2.1;
    g.add(prop);
    for(let i=0;i<3;i++){
      const blade=new T.Group();
      blade.rotation.z=i*2*Math.PI/3;
      box(blade,dark,.19,1.52,.07,0,.81,.04);
      box(blade,ivory,.18,.22,.076,0,1.55,.04);
      prop.add(blade);
    }
    const blur=new T.MeshBasicMaterial({color:'#b9cabf',opacity:.14,transparent:true,side:T.DoubleSide,depthWrite:false});
    mesh(g,new T.RingGeometry(1.25,1.71,32),blur,0,0,2.13);
    return prop;
  }

  function batchAirframe(group, animated) {
    group.updateMatrixWorld(true);
    const local=group.matrixWorld.clone().invert();
    const batches=new Map();
    function collect(parent) {
      for (const part of parent.children) {
        if(animated.has(part)) continue;
        if(!part.isMesh) {
          collect(part);
          continue;
        }
        if(part.material.transparent||part.renderOrder!==0) continue;
        if(!batches.has(part.material)) batches.set(part.material,[]);
        batches.get(part.material).push(part);
      }
    }
    collect(group);
    const point=new T.Vector3(),normal=new T.Vector3(),transform=new T.Matrix4(),normalTransform=new T.Matrix3();
    for(const [material,parts] of batches) {
      if(parts.length<2) continue;
      const positions=[],normals=[];
      for(const part of parts) {
        transform.multiplyMatrices(local,part.matrixWorld);
        normalTransform.getNormalMatrix(transform);
        const {index,attributes:{position,normal:direction}}=part.geometry;
        const count=index?.count??position.count;
        for(let i=0;i<count;i++) {
          const vertex=index?index.getX(i):i;
          point.fromBufferAttribute(position,vertex).applyMatrix4(transform);
          normal.fromBufferAttribute(direction,vertex).applyNormalMatrix(normalTransform);
          positions.push(point.x,point.y,point.z);
          normals.push(normal.x,normal.y,normal.z);
        }
        part.removeFromParent();
        part.geometry.dispose();
      }
      const geometry=new T.BufferGeometry();
      geometry.setAttribute('position',new T.Float32BufferAttribute(positions,3));
      geometry.setAttribute('normal',new T.Float32BufferAttribute(normals,3));
      mesh(group,geometry,material);
    }
  }

  function build(scene) {
    const root=new T.Group();
    root.rotation.order='YXZ';
    scene.add(root);
    const z=[[-7.12,.10,.11,.08],[-6.35,.54,.50,.02],[-4.8,1.01,.90,.04],[-2.95,1.42,1.16,.06],
      [1.9,1.50,1.28,.02],[3.2,1.31,1.16,-.02],[4.15,1.11,.86,-.14],[5.16,.69,.56,-.27],[5.61,.12,.17,-.28]];
    round(root,z,ivory);
    round(root,[[-6.52,.43,.33,-.14],[-4.72,1.02,.52,-.30],[-2.85,1.38,.55,-.55],[1.93,1.48,.57,-.62],[3.36,1.26,.52,-.50],[4.4,1.02,.38,-.50],[5.46,.38,.28,-.35]],vermilion);
    const cap=round(root,[[1.59,1.12,.11,.98],[2.19,1.05,.35,1.02],[3.13,.97,.35,.93],[4.28,.68,.10,.61]],glass);
    cap.renderOrder=1;
    box(root,ivory,.09,.16,1.45,0,1.35,2.62);
    box(root,ivory,1.47,.10,.09,0,1.27,3.37);
    for(const side of [-1,1]){
      wing(root,[[0,1.95,-1.98,.31,0],[4.9,1.61,-2.16,.24,0],[8.65,.87,-2.38,.14,.18],[10.45,.38,-2.25,.07,.35]],side,light,.0);
      wing(root,[[8.67,.88,-2.40,.146,.182],[10.5,.4,-2.26,.088,.358],[10.76,.04,-2.02,.053,.404]],side,vermilion);
      wing(root,[[2.1,-1.08,-1.99,.052,.23],[5.6,-1.26,-2.2,.033,.25],[7.98,-1.71,-2.35,.02,.28]],side,trim);
      const runner=box(root,trim,.17,.18,3.5,side*4.65,-.19,-.12);
      runner.rotation.y=side*.035;
      mesh(root,new T.SphereGeometry(.18,8,6),side>0?red:mint,side*10.54,.46,-.96);
      mesh(root,new T.SphereGeometry(.12,8,6),white,side*7.75,.28,-1.57);
      box(root,dark,.18,.15,1.35,side*1.52,.27,-2.2);
    }
    tail(root);
    const props=[nacelle(root,-4.39),nacelle(root,4.39)];
    const gear=new T.Group();
    gear.position.y=-.48;
    root.add(gear);
    for(const [x,zp,y] of [[-2.95,-.85,-1.55],[2.95,-.85,-1.55],[0,3.35,-1.65]]){
      const strut=box(gear,trim,.17,1.52,.18,x,y+.55,zp);
      strut.rotation.z=x*.06;
      const wheel=mesh(gear,new T.CylinderGeometry(.56,.56,.34,15),rubber,x,y-.34,zp);
      wheel.rotation.z=Math.PI/2;
      const hub=mesh(gear,new T.CylinderGeometry(.23,.23,.36,12),trim,x,y-.34,zp);
      hub.rotation.z=Math.PI/2;
    }
    box(root,amber,.31,.22,.26,0,1.36,-1.77);
    batchAirframe(root,new Set([...props,gear]));
    batchAirframe(gear,new Set());
    let shownRoll=0;
    return {
      draw(s,seconds,reset) {
        root.position.set(-s.x,s.y,s.z);
        const targetRoll=s.roll*.39;
        const rollResponse=reset?1:1-Math.exp(-(Math.abs(s.roll)<.19?5.8:12)*seconds);
        shownRoll+=(targetRoll-shownRoll)*rollResponse;
        root.rotation.set(-s.pitch*.16,-s.heading*Math.PI/180,shownRoll);
        if(s.mode==='roll'||s.mode==='landed') root.rotation.x*=.18;
        gear.visible=s.z>2260;
        props.forEach((prop,i)=>{prop.rotation.z=(i%2===0?1:-1)*s.t*(22+35*s.power);});
      },
    };
  }
  window.AerieAirframe={build};
})();
