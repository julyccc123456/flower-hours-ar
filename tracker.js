/*
 * 十二花时 · 桂花笺 — local marker detector
 * The digital flower uses four petals and local colour contrast.
 * The original paper card uses its printed border, four diamonds and five asymmetric dots.
 * On paper the corners describe the blue frame. Digital cards use a
 * virtual square centred on the flower for the same animation anchor.
 * Input and output use the same image pixels. No network or persistent state.
 */
(function (scope) {
  'use strict';
  let dark,W=0,H=0,S=0, gray, integral, mask, queue, left, right, neighbors;
  const side=928, pos=[184,324,464,514,664].map(v=>v/side);
  // Slots run clockwise, starting on the physical top edge.
  const pattern=[0b00101,0b00010,0b10000,0b01000];
  const clamp=v=>v<0?0:v>1?1:v;
  const cross=(a,b,c)=>(b.x-a.x)*(c.y-a.y)-(b.y-a.y)*(c.x-a.x);
  const length=(a,b)=>Math.hypot(a.x-b.x,a.y-b.y);

  function resize(w,h){
    W=w; H=h; S=w+2;
    const cap=S*(h+2);
    gray=new Uint8Array(cap);
    integral=new Uint32Array(cap);
    mask=new Uint8Array(cap);dark=new Uint8Array(cap);
    queue=new Int32Array(cap);
    left=new Int32Array(h+2); right=new Int32Array(h+2);
    neighbors=[-1,1,-S,S,-S-1,1-S,S-1,S+1];
  }
  function threshold(rgba){
    // A padded integral image supplies local illumination, including shadows.
    let b=0;
    for(let y=1;y<=H;y++){
      let sum=0;
      for(let x=1,i=S*y+1;x<=W;x++,i++,b+=4){
        const l=(rgba[b]*77+rgba[b+1]*150+rgba[b+2]*29)>>8;
        gray[i]=l;
        integral[i]=integral[i-S]+(sum+=l);
      }
    }
    const r=Math.max(7,Math.round(Math.min(W,H)*0.024));
    for(let y=1;y<=H;y++){
      const lo=Math.max(0,y-r-1)*S, hi=Math.min(H,y+r)*S, rows=(hi-lo)/S;
      for(let x=1,i=y*S+1;x<=W;x++,i++){
        const a=x>r?x-r-1:0, b=x+r<W?x+r:W;
        const sum=integral[hi+b]-integral[hi+a]-integral[lo+b]+integral[lo+a];
        const px=(gray[i]+4)*(b-a)*rows;
        mask[i]=px<sum*.92?1:0;
        dark[i]=px<sum*.81?1:0;
      }
    }
  }
  function sample(x,y){
    x=Math.min(W-.5001,Math.max(.5,x))+.5;
    y=Math.min(H-.5001,Math.max(.5,y))+.5;
    const a=x|0,b=y|0,i=b*S+a,u=x-a,v=y-b;
    return (gray[i]*(1-u)+gray[i+1]*u)*(1-v)+(gray[i+S]*(1-u)+gray[i+S+1]*u)*v;
  }
  function hull(y0,y1){
    // Each raster row contributes at most two points to the convex hull.
    const half=(first,last,inc,edge1,edge2)=>{
      const v=[];
      function put(p){
        while(v.length>1 && cross(v[v.length-2],v[v.length-1],p)<=0) v.pop();
        v.push(p);
      }
      for(let y=first;y!==last+inc;y+=inc){
        if(left[y]>right[y])continue;
        put({x:edge1[y]-.5,y:y-.5});
        if(edge1[y]!==edge2[y]) put({x:edge2[y]-.5,y:y-.5});
      }
      v.pop(); return v;
    };
    const v=half(y0,y1,1,left,right).concat(half(y1,y0,-1,right,left));
    // Choose the maximum-area inscribed quadrilateral. For a fixed diagonal
    // its two other corners independently maximize the signed triangle areas.
    const n=v.length;
    if(n<4 || n>85)return null;
    let p=null, best=0;
    for(let i=0;i<n-2;i++)for(let j=i+2;j<n;j++){
      let min=0,max=0,l=0,r=0;
      for(let k=0;k<n;k++){
        const d=cross(v[i],v[j],v[k]);
        if(d<min){min=d;l=k;}
        if(d>max){max=d;r=k;}
      }
      if(max>0 && min<0 && max-min>best){
        best=max-min;p=[v[i],v[l],v[j],v[r]];
      }
    }
    if(!p)return null;
    let min=Infinity,max=0;
    for(let i=0;i<4;i++){
      const a=p[i],b=p[(i+1)&3],c=p[(i+2)&3],l=length(a,b);
      if(cross(a,b,c)<.27*l*length(b,c))return null;
      min=Math.min(l,min);max=Math.max(l,max);
    }
    if(min<20 || max>min*5.8) return null;
    p.boundary=v;return p;
  }
  // When glare clips a corner, use long, nearly straight hull runs to
  // extrapolate the true adjacent edges, rather than linking the cut ends.
  function extrapolate(p){
    const v=p.boundary, lines=[];
    if(!v || v.length>60)return null;
    for(let i=0;i<4;i++){
      const q=p[i],r=p[(i+1)&3],n=v.length,first=v.indexOf(q),last=(v.indexOf(r)+n-first)%n;
      const ref=length(q,r);
      let best=ref*.36,line=null;
      for(let a=0;a<last;a++)for(let b=a+1;b<=last;b++){
        const l=v[(first+a)%n],m=v[(first+b)%n],w=length(l,m);
        if(w<=best)continue;
        let ok=true;
        for(let c=a+1;c<b;c++){
          if(Math.abs(cross(l,m,v[(first+c)%n]))>1.5*w){ok=false;break;}
        }
        if(ok){
          const A=(l.y-m.y)/w,B=(m.x-l.x)/w;
          line={a:A,b:B,c:A*l.x+B*l.y};best=w;
        }
      }
      if(!line)return null;
      lines.push(line);
    }
    const out=[];
    for(let i=0;i<4;i++){
      const a=lines[(i+3)&3],b=lines[i], det=a.a*b.b-b.a*a.b;
      if(det<.24)return null;
      const c={x:(a.c*b.b-b.c*a.b)/det,y:(a.a*b.c-b.a*a.c)/det};
      if(length(c,p[i])>length(p[i],p[(i+2)&3])*.28 || c.x<0 || c.y<0 || c.x>W || c.y>H)return null;
      out.push(c);
    }
    return out;
  }
  function edgeFit(a,b){
    // Locate transitions from paper to ink, then regress a subpixel line.
    const size=length(a,b), tx=(b.x-a.x)/size, ty=(b.y-a.y)/size;
    const span=Math.min(6,Math.max(2.5,size*.018));
    const gap=Math.min(1.35,Math.max(.65,size*.0065));
    const hits=[];
    for(let i=1;i<18;i++){
      const u=i/18, x=a.x+(b.x-a.x)*u,y=a.y+(b.y-a.y)*u;
      let max=7, d=0;
      for(let k=-span;k<=span;k+=.5){
        const diff=sample(x-ty*(k-gap),y+tx*(k-gap))-sample(x-ty*(k+gap),y+tx*(k+gap));
        const score=diff*(1-.035*Math.abs(k));
        if(score>max){max=score;d=k;}
      }
      if(max>7) hits.push([u-.5,d,Math.min(max,120)]);
    }
    if(hits.length<9)return null;
    let shift=0, tilt=0;
    for(let pass=0;pass<2;pass++){
      let w=0,s=0,t=0,ss=0,st=0;
      for(const [u,d,k] of hits){
        if(pass && Math.abs(d-shift-tilt*u)>1.4)continue;
        w+=k;s+=u*k;t+=d*k;ss+=u*u*k;st+=u*d*k;
      }
      const den=w*ss-s*s;
      if(den<.01)return null;
      tilt=(w*st-s*t)/den;shift=(t-tilt*s)/w;
    }
    const A=-ty-tx*tilt/size, B=tx-ty*tilt/size;
    return {a:A,b:B,c:A*(a.x+b.x)/2+B*(a.y+b.y)/2+shift};
  }
  function refine(p){
    const lines=p.map((a,i)=>edgeFit(a,p[(i+1)&3]));
    if(lines.includes(null))return null;
    const out=[];
    for(let i=0;i<4;i++){
      const a=lines[(i+3)&3],b=lines[i], det=a.a*b.b-b.a*a.b;
      if(det<.18)return null;
      const c={x:(a.c*b.b-b.c*a.b)/det,y:(a.a*b.c-b.a*a.c)/det};
      if(length(c,p[i])>14 || c.x<1 || c.y<1 || c.x>W-1 || c.y>H-1)return null;
      out.push(c);
    }
    return out;
  }
  function decode(p){
    // Project every sample through a homography, including strong foreshortening.
    const [a,b,c,d]=p;
    const dx=b.x-c.x,ex=d.x-c.x,dy=b.y-c.y,ey=d.y-c.y;
    const sx=a.x-b.x+c.x-d.x,sy=a.y-b.y+c.y-d.y,det=dx*ey-ex*dy;
    const g=(sx*ey-ex*sy)/det,h=(dx*sy-sx*dy)/det;
    const ax=b.x*(1+g)-a.x,bx=d.x*(1+h)-a.x;
    const ay=b.y*(1+g)-a.y,by=d.y*(1+h)-a.y;
    function at(i,t,k){
      const u=i===0?t:i===1?1-k:i===2?1-t:k;
      const v=i===0?k:i===1?t:i===2?1-k:1-t;
      const s=1/(1+g*u+h*v);
      return sample((a.x+ax*u+bx*v)*s,(a.y+ay*u+by*v)*s);
    }
    function mark(i,t){
      const k=68/side, r=8/side;
      return (at(i,t,k)*2+at(i,t-r,k)+at(i,t+r,k)+at(i,t,k-r)+at(i,t,k+r))/6;
    }
    const dots=[];
    let contrast=0, diamonds=0, filled=0;
    for(let i=0;i<4;i++){
      let paper=0,ink=0,n=0;
      for(let j=0;j<9;j++){
        const t=(j+1)/10;
        const dark=at(i,t,14/side), fore=at(i,t,-16/side), back=at(i,t,37/side);
        const value=(fore+back)*.5-dark;
        if(value>9 && fore>dark+4 && back>dark+1){n++;paper+=fore;ink+=dark;}
      }
      if(n<5)return null;
      filled+=n;
      ink/=n; paper/=n;
      const diff=paper-ink;
      if(diff<13)return null;
      contrast+=diff;
      const norm=t=>clamp((paper-mark(i,t))/diff);
      diamonds+=norm(68/side);
      dots.push(pos.map(norm));
    }
    if(filled<29 || diamonds<2.5)return null;
    let best=-1, second=-1, code=0;
    for(let rot=0;rot<4;rot++){
      let on=0,off=0, wrong=0;
      for(let i=0;i<4;i++){
        const m=pattern[i],row=dots[(i+rot)&3];
        for(let j=0;j<5;j++){
          if(m&(1<<j)){on+=row[j];if(row[j]<.44)wrong++;}
          else{off+=row[j];if(row[j]>.54)wrong++;}
        }
      }
      const score=on/5-off/15-(wrong>2?.35:0);
      if(score>best){second=best;best=score;code=rot;} else if(score>second)second=score;
    }
    if(best<.53 || best-second<.28)return null;
    return {corners:[0,1,2,3].map(i=>p[(i+code)&3]),
      confidence:clamp(best*.51+diamonds*.055+filled/180+.07*clamp(contrast/320))};
  }
  // A second detector for partial borders, reflections and small screens.
  // Grayscale means of a 12x12 grid over [140..860]² on the actual artwork.
  const art=[240,246,251,234,214,188,229,211,234,251,246,240,
    247,243,204,155,165,152,166,173,159,211,243,247,
    251,204,149,174,164,156,183,168,188,238,231,251,
    233,171,153,136,206,186,165,200,221,223,250,235,
    214,188,180,198,199,184,167,192,207,226,254,233,
    215,135,167,219,184,230,229,243,229,219,253,234,
    233,181,160,241,238,229,229,241,219,234,251,234,
    227,211,219,194,240,241,236,155,210,240,252,232,
    234,163,164,153,163,210,221,193,207,210,217,234,
    251,210,156,152,148,138,130,154,185,181,221,251,
    246,243,208,146,111,97,99,104,123,199,243,246,
    240,246,251,233,197,168,165,195,233,251,246,240];
  const mean=art.reduce((a,b)=>a+b,0)/art.length;
  const norm=Math.sqrt(art.reduce((s,v)=>s+(v-mean)**2,0));
  const template=art.map(v=>(v-mean)/norm);

  function mapCard(p){
    const [a,b,c,d]=p;
    const dx=b.x-c.x,ex=d.x-c.x,dy=b.y-c.y,ey=d.y-c.y;
    const sx=a.x-b.x+c.x-d.x,sy=a.y-b.y+c.y-d.y,det=dx*ey-ex*dy;
    const g=(sx*ey-ex*sy)/det,h=(dx*sy-sx*dy)/det;
    const ax=b.x*(1+g)-a.x,bx=d.x*(1+h)-a.x;
    const ay=b.y*(1+g)-a.y,by=d.y*(1+h)-a.y;
    return (u,v,pixel=true)=>{
      const s=1/(1+g*u+h*v),x=(a.x+ax*u+bx*v)*s,y=(a.y+ay*u+by*v)*s;
      return pixel?sample(x,y):{x,y};
    };
  }
  function inset(p,k){
    const xy=mapCard(p);
    return [xy(k,k,false),xy(1-k,k,false),xy(1-k,1-k,false),xy(k,1-k,false)];
  }
  function artwork(p){
    const at=mapCard(p);
    function edge(i,t,k){
      const u=i===0?t:i===1?1-k:i===2?1-t:k;
      const v=i===0?k:i===1?t:i===2?1-k:1-t;
      return at(u,v);
    }
    // Count the local white/dark/white transitions, ignoring any missing side.
    let edgeCount=0,diamonds=0;
    const dots=[];
    for(let i=0;i<4;i++){
      let white=0,black=0;
      for(let j=0;j<10;j++){
        const t=.109+.087*j;
        const outer=edge(i,t,-.017),inner=edge(i,t,.05),line=edge(i,t,.015);
        const dif=(outer+inner)/2-line;
        if(dif>6 && inner>line-3 && outer>line-4)edgeCount++;
        white+=Math.max(inner,outer);black+=line;
      }
      white/=10;black/=10;
      const diff=Math.max(12,white-black);
      const marker=t=>clamp((white-edge(i,t,68/side))/diff);
      diamonds+=marker(68/side);
      dots.push(pos.map(marker));
    }
    if(edgeCount<11 && (edgeCount<7 || diamonds<1.2))return null;
    // Normalized cross-correlation suppresses ambient luminance changes.
    // Scattering samples per tile also attenuates moiré on a second display.
    const patch=new Float32Array(144);
    let avg=0,ss=0;
    for(let y=0;y<12;y++)for(let x=0;x<12;x++){
      const u=(134+x*60)/side, v=(134+y*60)/side;
      let value=0;
      for(let dy=-1;dy<=1;dy++)for(let dx=-1;dx<=1;dx++){
        value+=at(u+(dx*20-dy*3)/side,v+(dy*20+dx*3)/side);
      }
      value/=9;patch[y*12+x]=value;avg+=value;ss+=value*value;
    }
    const sd=Math.sqrt(Math.max(0,ss-avg*avg/144));
    if(sd<38)return null;
    let best=-2,next=-2,dir=0,match=0,cue=0;
    for(let r=0;r<4;r++){
      let sum=0,code=0;
      for(let y=0;y<12;y++)for(let x=0;x<12;x++){
        const j=r===0?y*12+x:r===1?x*12+11-y:r===2?143-y*12-x:(11-x)*12+y;
        sum+=patch[j]*template[y*12+x];
      }
      for(let i=0;i<4;i++)for(let j=0;j<5;j++)
        code+=dots[(r+i)&3][j]*((pattern[i]&(1<<j)) ? .2 : -1/15);
      const cor=sum/sd,total=cor+.25*code;
      if(total>best){next=best;best=total;dir=r;match=cor;cue=code;}
      else if(total>next)next=total;
    }
    // A generic dark rectangle is never sufficient on its own.
    if(best-next<.08 || (match<.52 && !(match>.30 && cue>.32 && diamonds>1.1)))return null;
    if(edgeCount<17 && match<.62 && cue<.31)return null;
    const confidence=clamp(.28+.38*match+.12*cue+.16*edgeCount/40+.06*diamonds/4);
    // Weak matches on narrow streaks of ink have no plausible paper shape.
    if(confidence<.60){
      const edges=p.map((a,i)=>length(a,p[(i+1)&3]));
      if(Math.max(...edges)>2.50*Math.min(...edges))return null;
    }
    return {corners:[0,1,2,3].map(i=>p[(i+dir)&3]),soft:true,confidence};
  }
  function brightMask(){
    // A second connected-component pass recovers the paper silhouette when
    // the ink ring disintegrates into multiple bands or merges with a bezel.
    const histogram=new Uint32Array(256);
    for(let y=1;y<=H;y+=3)for(let x=1;x<=W;x+=3)histogram[gray[y*S+x]]++;
    let k=255, left=W*H/1800;
    while(k>0 && left>0)left-=histogram[k--];
    // Place the cutoff between the display and its background. Preserve a
    // low threshold for a dark surround or when most of the frame is paper.
    let median=0,count=W*H/18;
    while(median<255 && count>0)count-=histogram[median++];
    const ratio=median<.83*k && median>.32*k ? .45*k+.55*median : k*.48;
    const limit=Math.max(30,Math.min(220,ratio));
    for(let y=1;y<=H;y++)for(let x=1,i=y*S+1;x<=W;x++,i++)mask[i]=gray[i]>limit?1:0;
  }
  function brokenFrame(){
    // Cluster nearby high-contrast ink pixels on a coarse grid. Unlike a
    // closure or a bounding-box fill, retain precise positions for the hull.
    const g=10,cols=Math.ceil(W/g),rows=Math.ceil(H/g);
    const bins=new Array(cols*rows);
    let busy=0;
    for(let y=1;y<=H;y+=2){
      const row=Math.floor((y-1)/g)*cols;
      for(let x=1,i=y*S+1;x<=W;x++,i++){
        if(!dark[i])continue;
        const id=row+Math.floor((x-1)/g);
        if(!bins[id]){bins[id]=[];busy++;}
        bins[id].push(i);
      }
    }
    if(busy<10 || busy>.61*bins.length)return null;
    let best=null;
    const active=[];
    for(let i=0;i<bins.length;i++){
      if(!bins[i])continue;
      active.length=0;active.push(i);
      const seed=bins[i]; bins[i]=null;
      const group=[seed];
      let lo=H+1,hi=0,n=0;
      left.fill(W+1);right.fill(0);
      for(let k=0;k<active.length;k++){
        const tile=active[k],r=Math.floor(tile/cols),c=tile-r*cols;
        const pts=group[k];n+=pts.length;
        for(const q of pts){
          const y=(q/S)|0,x=q-y*S;
          if(y<lo)lo=y;if(y>hi)hi=y;
          if(x<left[y])left[y]=x;if(x>right[y])right[y]=x;
        }
        for(let v=Math.max(0,r-3);v<=Math.min(rows-1,r+3);v++){
          for(let u=Math.max(0,c-3);u<=Math.min(cols-1,c+3);u++){
            const j=v*cols+u;
            if(bins[j]){active.push(j);group.push(bins[j]);bins[j]=null;}
          }
        }
      }
      if(n<70 || hi-lo<30)continue;
      const quad=hull(lo,hi);
      if(!quad)continue;
      const ext=extrapolate(quad);
      for(const q of [quad,refine(quad),ext,ext && refine(ext)])if(q){
        const hit=artwork(q);
        if(hit && (!best || best.confidence<hit.confidence))best=hit;
      }
    }
    return best;
  }
  // The desktop note needs no printed frame. Look for the single large gold
  // flower, independent of the surrounding paper, rabbit and wallpaper.
  const rays=Array.from({length:32},(_,i)=>{
    const a=i*Math.PI/16;
    return [Math.cos(a),Math.sin(a),Math.cos(4*a),Math.sin(4*a)];
  });
  // A sparse bright-pixel estimate compensates for warm monitor settings
  // and camera white balance. Limit gains on scenes with no visible paper.
  function balance(pixels){
    const sums=new Float32Array(64*4);
    let total=0;
    for(let y=0;y<H;y+=7)for(let x=0,i=y*W*4;x<W;x+=7,i+=28){
      const r=pixels[i],g=pixels[i+1],b=pixels[i+2];
      if(g<48||r<.78*g||b<.62*g||r>1.34*g||b>1.24*g)continue;
      const bin=(g>>2)*4;
      sums[bin]+=r;sums[bin+1]+=g;sums[bin+2]+=b;sums[bin+3]++;
      total++;
    }
    let r=0,g=0,b=0,n=0;
    const num=Math.max(20,total*.018);
    for(let j=252;j>=0&&n<num;j-=4){
      r+=sums[j];g+=sums[j+1];b+=sums[j+2];n+=sums[j+3];
    }
    if(n<20)return [1,1];
    return [Math.max(.83,Math.min(1.20,1.018*g/r)),Math.max(.83,Math.min(1.24,.96*g/b))];
  }
  function blossom(pixels){
    const [kr,kb]=balance(pixels);
    // Reuse the old paper detector's workspace. At phone scan resolution
    // use a 2-pixel grid, keeping the original frame for the detail tests.
    const step=Math.min(W,H)>=300?2:1, cols=Math.ceil(W/step),rows=Math.ceil(H/step);
    const pitch=cols+2;
    mask.fill(0,0,(rows+2)*pitch);
    let active=0;
    for(let y=0;y<rows;y++){
      for(let x=0,i=y*step*W*4,k=(y+1)*pitch+1;x<cols;x++,i+=step*4,k++){
        const r=pixels[i]*kr,g=pixels[i+1],b=pixels[i+2]*kb;
        if(r>=58&&g>r*.45&&g-b>g*.145&&r-b>r*.255&&
           (r-g>r*.074||(pixels[i]>=238&&b<184))){mask[k]=1;active++}
      }
    }
    if(active<40||active>.72*cols*rows){mask.fill(0);return null}
    const around=[-1,1,-pitch,pitch,-pitch-1,-pitch+1,pitch-1,pitch+1];
    const minArea=Math.max(40,.00029*cols*rows);
    let best=null,bestRank=0;
    for(let yy=1;yy<=rows;yy++)for(let xx=1,k=yy*pitch+1;xx<=cols;xx++,k++){
      if(!mask[k])continue;
      mask[k]=0; queue[0]=k;
      let n=1;
      for(let j=0;j<n;j++){
        const v=queue[j];
        for(let d=0;d<8;d++){
          const q=v+around[d];
          if(mask[q]){mask[q]=0;queue[n++]=q}
        }
      }
      if(n<minArea || n>cols*rows*.62)continue;
      let ax=0,ay=0,xx2=0,yy2=0,xy=0;
      for(let i=0;i<n;i++){
        const v=queue[i],y=(v/pitch)|0,x=v-y*pitch;
        ax+=x;ay+=y;xx2+=x*x;yy2+=y*y;xy+=x*y;
      }
      ax/=n;ay/=n;
      const cx=(ax-1)*step+.5,cy=(ay-1)*step+.5;
      // Normalize camera tilt with the symmetric square root of the
      // 2x2 covariance. In this coordinate system each lobe reaches r≈1.
      const a=xx2/n-ax*ax,b=yy2/n-ay*ay,c=xy/n-ax*ay;
      const det=Math.sqrt(Math.max(0,a*b-c*c));
      if(!det||a+b>3.38*det || n<9.60*det)continue;
      const scale=2.20*step/Math.sqrt(a+b+2*det);
      const ux=(a+det)*scale, uy=c*scale, vy=(b+det)*scale;
      const radius=2.20*step*Math.sqrt(det);
      function index(x,y){
        const u=Math.floor(cx+x*ux+y*uy),v=Math.floor(cy+x*uy+y*vy);
        return u<0||u>=W||v<0||v>=H?-1:(v*W+u)*4;
      }
      const lum=i=>pixels[i]*.30+pixels[i+1]*.59+pixels[i+2]*.11;
      let middle=0,petals=0,paper=0,foliage=0,outer=0,flower=0,warm=0;
      let harmonicX=0,harmonicY=0,extent=0;
      for(const [x,y,hx,hy] of rays){
        const center=index(x*.091,y*.091),lobe=index(x*.465,y*.465);
        if(center<0||lobe<0)continue;
        middle+=lum(center);petals+=lum(lobe);flower++;
        const r=pixels[lobe]*kr,g=pixels[lobe+1],b=pixels[lobe+2]*kb;
        if(r-b>r*.215 && g-b>g*.10 && r>=g*.94)warm++;
        // Count only the light, nearly neutral paper surrounding the
        // flower. A distant view may show very little of either leaf.
        for(const t of [1.16,1.36]){
          const i=index(t*x,t*y);
          if(i<0)continue;
          outer++;
          const r=pixels[i]*kr,g=pixels[i+1],b=pixels[i+2]*kb;
          if(r-b<r*.24 && g-b<g*.24 && b>r*.65 && r>b*.75)paper++;
          else if(g>r*.94 && g-b>g*.13 && g>=34)foliage++;
        }
        // The fourth angular harmonic measures the four rounded petals
        // regardless of the rotation. A plain yellow disk has none.
        let fill=0;
        for(const t of [.69,.78,.87,.96,1.05]){
          const i=index(t*x,t*y);
          if(i<0)continue;
          const r=pixels[i]*kr,g=pixels[i+1],b=pixels[i+2]*kb;
          if(r-g>r*.055||pixels[i]>=238)fill+=clamp(((r-b)/Math.max(36,r)-.15)*3.95)*.2;
        }
        extent+=fill;harmonicX+=fill*hx;harmonicY+=fill*hy;
      }
      if(flower<29 || outer<35 || petals<1)continue;
      const shape=Math.hypot(harmonicX,harmonicY)/flower, contrast=1-middle/petals;
      const white=paper/outer,green=foliage/outer;
      // The small corner blossoms have light centres. The target keeps a
      // dark centre even when only a few leaf pixels survive defocus.
      const minShape=extent<=flower*.345 ? .123 :
                     green<.030 ? .173 : (green<.045||contrast<.14) ? .143 : .123;
      if(warm<flower*.79||white<.60||extent<flower*.19||extent>flower*.89||
          contrast<.052||shape<minShape)continue;
      const confidence=clamp(.36+.88*shape+.49*contrast+green*.49+white*.18);
      const rank=confidence*Math.sqrt(radius);
      if(rank<=bestRank)continue;
      bestRank=rank;
      // Existing renderers expect an axis-aligned area around the anchor.
      // Keep it stable as the four petals move through quarter turns.
      const d=Math.min(1.67*radius,.305*Math.min(W,H));
      best={corners:[{x:cx-d,y:cy-d},{x:cx+d,y:cy-d},
                     {x:cx+d,y:cy+d},{x:cx-d,y:cy+d}],
            confidence,soft:true,kind:'osmanthus'};
    }
    return best;
  }
  function detect(input){
    if(!input || !input.data || input.width<64 || input.height<64)return null;
    if(input.width!==W || input.height!==H)resize(input.width,input.height);
    const gold=blossom(input.data);
    if(gold)return gold;
    threshold(input.data);
    let found=null;
    for(let pass=0;pass<2;pass++){
      if(pass){if(found && found.confidence>.70)break;brightMask();}
      for(let yy=1;yy<=H;yy++)for(let xx=1,k=yy*S+1;xx<=W;xx++,k++){
        if(!mask[k])continue;
        mask[k]=0; queue[0]=k;
        let n=1,y1=yy,x0=xx,x1=xx;
        for(let j=0;j<n;j++){
          const v=queue[j],y=(v/S)|0,x=v-y*S;
          if(y>y1)y1=y;if(x<x0)x0=x;if(x>x1)x1=x;
          for(let d=0;d<8;d++){
            const q=v+neighbors[d];
            if(mask[q]){mask[q]=0;queue[n++]=q;}
          }
        }
        if(n<74 || x1-x0<28 || y1-yy<28 || (!pass && n>0.6*(x1-x0)*(y1-yy)) ||
            xx<2 || x0<2 || yy<2 || y1>=H || x1>=W)continue;
        left.fill(W+1,yy,y1+1); right.fill(0,yy,y1+1);
        for(let j=0;j<n;j++){
          const v=queue[j],y=(v/S)|0,x=v-y*S;
          if(x<left[y])left[y]=x;
          if(x>right[y])right[y]=x;
        }
        const quad=hull(yy,y1);
        if(!quad)continue;
        const area=.5*(cross(quad[0],quad[1],quad[2])+cross(quad[0],quad[2],quad[3]));
        if(area<1150 || n<area*.016 || (!pass && n>area*.60))continue;
        const consider=result=>{
          if(result && (!found || result.confidence>found.confidence))found=result;
        };
        if(!pass){
          const p=refine(quad);
          if(p){
            const hard=decode(p);
            if(hard)return hard;
            consider(artwork(p));
          }
          consider(artwork(quad));
        }else{
          const ext=extrapolate(quad);
          if(ext)consider(artwork(inset(ext,.036)));
          for(const pad of [.036,-28/872]){
            const frame=inset(quad,pad);
            consider(artwork(frame));
            const q=refine(frame);
            if(q)consider(artwork(q));
          }
        }
      }
    }
    if(!found)return brokenFrame();
    return found;
  }
  scope.FlowerTracker={detect};
  if(typeof module!=='undefined' && module.exports)module.exports=scope.FlowerTracker;
})(typeof window!=='undefined'?window:globalThis);
