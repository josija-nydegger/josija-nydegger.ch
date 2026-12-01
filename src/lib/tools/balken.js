// Balken-Tool: Rechenkern, reine Funktion ohne DOM. Einheiten m, kN, kN/m; Biegesteifigkeit EI in kNm².
// Verwendet von src/scripts/tools/balken.js, getestet in _tests/balken-momente.test.js und balken-querkraft-durchbiegung.test.js.
// Träger: Kragarm links a, Felder spans[{L,q,q2}], Kragarm rechts b, Linienlasten qa/qb (qa2/qb2) auf den Kragarmen.
// Linienlasten sind trapezförmig: q am linken, q2 am rechten Ende des Abschnitts (q2 fehlt = Gleichlast q).
// Punktlasten points[{x,P,H}]: P senkrechter Anteil (nach unten positiv), H waagrechter Anteil (nach rechts positiv, optional).
// Stützmomente über die Dreimomentengleichung (EI konstant), danach Auflagerkräfte und M(x).
// Normalkraft N(x) aus H: Auflager A ist fest und nimmt H_A = −ΣH auf, die übrigen Auflager sind verschieblich.
function solve(m){
  const n=m.spans.length, s=[m.a];
  for(let i=0;i<n;i++) s.push(s[i]+m.spans[i].L);
  const tot=s[n]+m.b, E=1e-12;
  const tq=(q1,q2)=>({q1,q2:q2==null?q1:q2}), on=l=>l.q1>0||l.q2>0;
  const LA=tq(m.qa,m.qa2), LB=tq(m.qb,m.qb2), LS=m.spans.map(sp=>tq(sp.q,sp.q2));
  const lines=[];
  if(on(LA)&&m.a>0) lines.push({s:0,e:m.a,q1:LA.q1,q2:LA.q2});
  for(let i=0;i<n;i++) if(on(LS[i])) lines.push({s:s[i],e:s[i+1],q1:LS[i].q1,q2:LS[i].q2});
  if(on(LB)&&m.b>0) lines.push({s:s[n],e:tot,q1:LB.q1,q2:LB.q2});
  // Linienlast von l.s bis zum Schnitt x: Resultierende und Moment um x (q linear, Steigung k)
  const lineF=(l,x)=>{ const c=Math.max(0,Math.min(x,l.e)-l.s), k=(l.q2-l.q1)/(l.e-l.s); return l.q1*c+k*c*c/2; };
  const lineM=(l,x)=>{ const c=Math.max(0,Math.min(x,l.e)-l.s); if(!(c>0)) return 0; const k=(l.q2-l.q1)/(l.e-l.s), d=x-l.s; return l.q1*(d*c-c*c/2)+k*(d*c*c/2-c*c*c/3); };
  const pts=m.points.filter(p=>(p.P>0||Math.abs(p.H||0)>1e-12)&&p.x>=-E&&p.x<=tot+E);
  const R=new Array(n+1).fill(0), TL=new Array(n+1).fill(0), TR=new Array(n+1).fill(0);
  let M0=0, Mn=0, F=0;
  const cantL=[], cantR=[], contrib=[];
  for(let i=0;i<=n;i++) contrib.push([]);
  for(const p of pts){
    if(!(p.P>0)) continue;   // nur waagrecht (α = ±90°): kein Beitrag zu Querkraft und Moment
    F+=p.P;
    if(p.x<=s[0]+E){ R[0]+=p.P; M0-=p.P*(s[0]-p.x); cantL.push({P:p.P,e:s[0]-p.x}); }
    else if(p.x>=s[n]-E){ R[n]+=p.P; Mn-=p.P*(p.x-s[n]); cantR.push({P:p.P,e:p.x-s[n]}); }
    else{
      let i=1; while(p.x>=s[i]) i++;
      const L=s[i]-s[i-1], u=p.x-s[i-1], v=L-u;
      R[i-1]+=p.P*v/L; R[i]+=p.P*u/L;
      const tr=p.P*u*v*(L+u)/L, tl=p.P*u*v*(L+v)/L;
      TR[i]+=tr; TL[i]+=tl;
      contrib[i].push({P:p.P,u,v,TL:tl,TR:tr});
    }
  }
  // Trapezlast auf dem Kragarm: links a²·(2q_l + q_r)/6, rechts b²·(q_l + 2q_r)/6 (q_l, q_r: Wert am linken und rechten Ende)
  if(on(LA)&&m.a>0){ const a=m.a, q1=LA.q1, q2=LA.q2; R[0]+=a*(q1+q2)/2; M0-=a*a*(2*q1+q2)/6; F+=a*(q1+q2)/2; cantL.unshift({q:q1,q2,e:a}); }
  if(on(LB)&&m.b>0){ const b=m.b, q1=LB.q1, q2=LB.q2; R[n]+=b*(q1+q2)/2; Mn-=b*b*(q1+2*q2)/6; F+=b*(q1+q2)/2; cantR.unshift({q:q1,q2,e:b}); }
  // Trapezlast im Feld: R⁰ = L·(2q_l+q_r)/6 bzw. L·(q_l+2q_r)/6, T_l = L³·(8q_l+7q_r)/60, T_r = L³·(7q_l+8q_r)/60 (Gleichlast: qL³/4)
  for(let i=1;i<=n;i++){
    const L=m.spans[i-1].L, q1=LS[i-1].q1, q2=LS[i-1].q2;
    if(on(LS[i-1])){
      const tl=L*L*L*(8*q1+7*q2)/60, tr=L*L*L*(7*q1+8*q2)/60;
      R[i-1]+=L*(2*q1+q2)/6; R[i]+=L*(q1+2*q2)/6; TL[i]+=tl; TR[i]+=tr; F+=L*(q1+q2)/2;
      contrib[i].unshift({q:q1,q2,L,TL:tl,TR:tr});
    }
  }
  const Ms=new Array(n+1).fill(0); Ms[0]=M0; Ms[n]=Mn;
  const k=n-1;
  if(k>0){
    const lo=[],di=[],up=[],rh=[];
    for(let j=1;j<=k;j++){
      const L1=m.spans[j-1].L, L2=m.spans[j].L;
      lo.push(L1); di.push(2*(L1+L2)); up.push(L2);
      let r=-(TR[j]+TL[j+1]);
      if(j===1) r-=M0*L1;
      if(j===k) r-=Mn*L2;
      rh.push(r);
    }
    for(let j=1;j<k;j++){ const w=lo[j]/di[j-1]; di[j]-=w*up[j-1]; rh[j]-=w*rh[j-1]; }
    const x=new Array(k);
    x[k-1]=rh[k-1]/di[k-1];
    for(let j=k-2;j>=0;j--) x[j]=(rh[j]-up[j]*x[j+1])/di[j];
    for(let j=1;j<=k;j++) Ms[j]=x[j-1];
  }
  const R0=R.slice(), dd=[0];
  for(let i=1;i<=n;i++){
    const d=(Ms[i]-Ms[i-1])/m.spans[i-1].L;
    dd.push(d); R[i-1]+=d; R[i]-=d;
  }
  function V(x){
    let v=0;
    for(let j=0;j<=n;j++) if(s[j]<=x) v+=R[j];
    for(const p of pts) if(p.x<=x) v-=p.P;
    for(const l of lines) v-=lineF(l,x);
    return v;
  }
  function M(x){
    let mm=0;
    for(let j=0;j<=n;j++) mm+=R[j]*Math.max(0,x-s[j]);
    for(const p of pts) mm-=p.P*Math.max(0,x-p.x);
    for(const l of lines) mm-=lineM(l,x);
    return Math.abs(mm)<1e-9?0:mm;
  }
  let bp=[0,tot].concat(s);
  for(const p of pts) bp.push(p.x);
  for(const l of lines) bp.push(l.s,l.e);
  bp=bp.map(x=>Math.min(Math.max(x,0),tot)).sort((u,v)=>u-v);
  const bps=[];
  for(const x of bp) if(!bps.length||x-bps[bps.length-1]>1e-9) bps.push(x);
  const cand=[], eps=Math.max(tot,1)*1e-9;
  for(let i=0;i<bps.length-1;i++){
    const u=bps[i], v=bps[i+1];
    if(v-u<1e-9) continue;
    const V1=V(u+eps), V2=V(v-eps);
    // V ist im Abschnitt monoton (Lasten nur nach unten), bei Dreieckslast quadratisch: Nullstelle durch Halbieren
    if(V1*V2<0){
      let lo=u+eps, hi=v-eps;
      for(let k=0;k<80;k++){ const c=(lo+hi)/2; if(V(c)*V1>0) lo=c; else hi=c; }
      cand.push((lo+hi)/2);
    }
  }
  const crit=bps.concat(cand).sort((u,v)=>u-v);
  let mx={v:-Infinity,x:0}, mn={v:Infinity,x:0};
  for(const x of crit){ const v=M(x); if(v>mx.v+1e-12) mx={v,x}; if(v<mn.v-1e-12) mn={v,x}; }
  const spanMax=[];
  for(let i=1;i<=n;i++){
    let b={v:-Infinity,x:(s[i-1]+s[i])/2};
    for(const x of crit) if(x>=s[i-1]-1e-9&&x<=s[i]+1e-9){ const v=M(x); if(v>b.v+1e-12) b={v,x}; }
    spanMax.push(b);
  }
  const N=360, xs=[];
  for(let i=0;i<=N;i++) xs.push(tot*i/N);
  for(const x of crit) xs.push(x);
  xs.sort((u,v)=>u-v);

  // Querkraft: springt an Auflagern und Punktlasten. V(x) ist der Wert rechts der Stelle x, VL(x) der Wert links davon.
  function VL(x){
    let v=0;
    for(let j=0;j<=n;j++) if(s[j]<x) v+=R[j];
    for(const p of pts) if(p.x<x) v-=p.P;
    for(const l of lines) v-=lineF(l,x);
    return v;
  }
  const clean=v=>Math.abs(v)<1e-9?0:v;
  const QL=s.map(x=>clean(VL(x))), QR=s.map(x=>clean(V(x)));
  let qmx={v:-Infinity,x:0,side:'r'}, qmn={v:Infinity,x:0,side:'r'};
  for(const x of bps){
    for(const [v,side] of [[VL(x),'l'],[V(x),'r']]){
      if((side==='l'&&x<=0)||(side==='r'&&x>=tot)) continue;
      if(v>qmx.v+1e-9) qmx={v:clean(v),x,side};
      if(v<qmn.v-1e-9) qmn={v:clean(v),x,side};
    }
  }
  // Punkte für die Zeichnung: an jeder Sprungstelle zuerst der Wert links, dann rechts
  const qpts=[];
  for(const x of xs) if(!bps.some(b=>Math.abs(b-x)<1e-9)) qpts.push([x,V(x)]);
  for(const x of bps){ qpts.push([x,x<=0?0:VL(x)]); qpts.push([x,x>=tot?0:V(x)]); }
  qpts.sort((u,v)=>u[0]-v[0]);
  const qx=qpts.map(p=>p[0]), Qv=qpts.map(p=>clean(p[1]));

  // Normalkraft (Zug positiv): N(x) = −(H_A + Σ H links vom Schnitt), abschnittsweise konstant.
  // NS(x,true) ist der Wert rechts der Stelle x, NS(x,false) der Wert links davon.
  const hp=pts.filter(p=>Math.abs(p.H||0)>1e-12);
  let HA=0; for(const p of hp) HA-=p.H;
  HA=clean(HA);
  function NS(x,right){
    let h=0;
    if(right?s[0]<=x:s[0]<x) h+=HA;
    for(const p of hp) if(right?p.x<=x:p.x<x) h+=p.H;
    return clean(-h);
  }
  const Nx=[], Nv=[];
  let nmx={v:0,x:0,side:'r'}, nmn={v:0,x:0,side:'r'};
  for(const x of bps){
    const l=x<=0?0:NS(x,false), r=x>=tot?0:NS(x,true);
    Nx.push(x,x); Nv.push(l,r);
    if(x>0){ if(l>nmx.v+1e-9) nmx={v:l,x,side:'l'}; if(l<nmn.v-1e-9) nmn={v:l,x,side:'l'}; }
    if(x<tot){ if(r>nmx.v+1e-9) nmx={v:r,x,side:'r'}; if(r<nmn.v-1e-9) nmn={v:r,x,side:'r'}; }
  }

  // Durchbiegung: EI·w'' = −M. Zwischen den Knickstellen ist M höchstens kubisch (Dreieckslast) und wird exakt zweimal integriert.
  // phi(x) = Doppelintegral von −M/EI ab x = 0; w(x) = phi(x) + C1·x + C2 mit w = 0 am ersten und letzten Auflager.
  let defl=null;
  if(m.EI>0){
    const EI=m.EI, seg=[];
    let th=0, ph=0;
    for(let i=0;i<bps.length-1;i++){
      const u=bps[i], v=bps[i+1], h=v-u;
      if(h<1e-12) continue;
      // kubisches Polynom durch vier Punkte (Newton, Schrittweite h/3): M(u+t) = c0 + c1·t + c2·t² + c3·t³
      const m0=M(u), m1=M(u+h/3), m2=M(u+2*h/3), m3=M(v);
      const d1=m1-m0, d2=m2-2*m1+m0, d3=m3-3*m2+3*m1-m0, g=h/3;
      const c0=m0, c1=(d1-d2/2+d3/3)/g, c2=(d2/2-d3/2)/(g*g), c3=d3/6/(g*g*g);
      seg.push({u,v,c0,c1,c2,c3,th,ph});
      ph+=th*h-(c0*h*h/2+c1*h**3/6+c2*h**4/12+c3*h**5/20)/EI;
      th+=-(c0*h+c1*h*h/2+c2*h**3/3+c3*h**4/4)/EI;
    }
    const phi=x=>{
      let g=seg[0];
      for(const q of seg){ if(x>=q.u-1e-12) g=q; else break; }
      const t=Math.min(Math.max(x-g.u,0),g.v-g.u);
      return g.ph+g.th*t-(g.c0*t*t/2+g.c1*t**3/6+g.c2*t**4/12+g.c3*t**5/20)/EI;
    };
    const C1=-(phi(s[n])-phi(s[0]))/(s[n]-s[0]), C2=-phi(s[0])-C1*s[0];
    const W=x=>clean(phi(x)+C1*x+C2);
    // Extremwerte: dichte Abtastung, danach Goldener Schnitt im Nachbarbereich
    function extreme(lo,hi,sign){
      const K=600; let bx=lo, bv=-Infinity;
      for(let i=0;i<=K;i++){ const x=lo+(hi-lo)*i/K, v=sign*W(x); if(v>bv){bv=v;bx=x;} }
      let a=Math.max(lo,bx-(hi-lo)/K), b=Math.min(hi,bx+(hi-lo)/K);
      const gr=(Math.sqrt(5)-1)/2;
      for(let k=0;k<60;k++){ const c=b-gr*(b-a), d=a+gr*(b-a); if(sign*W(c)>sign*W(d)) b=d; else a=c; }
      const xg=(a+b)/2;
      return sign*W(xg)>=bv ? {x:xg,v:W(xg)} : {x:bx,v:W(bx)};
    }
    const down=extreme(0,tot,1), up=extreme(0,tot,-1);
    const wSpan=[];
    for(let i=1;i<=n;i++) wSpan.push(extreme(s[i-1],s[i],1));
    let res=0;
    for(let j=1;j<n;j++) res=Math.max(res,Math.abs(W(s[j])));
    defl={EI,W,vals:xs.map(W),max:down,min:up,span:wSpan,tipL:m.a>0?W(0):null,tipR:m.b>0?W(tot):null,res,C1,C2};
  }

  return {n,s,R,R0,dd,Ms,F,tot,xs,Mv:xs.map(M),M,V,Mpos:mx,Mneg:mn,spanMax,pts,lines,TL,TR,contrib,cantL,cantR,spans:m.spans,a:m.a,b:m.b,
    QL,QR,Qmax:qmx,Qmin:qmn,qx,Qv,defl,
    hasH:hp.length>0,HA,hp,N:NS,Nx,Nv,Nmax:nmx,Nmin:nmn};
}

export { solve };
