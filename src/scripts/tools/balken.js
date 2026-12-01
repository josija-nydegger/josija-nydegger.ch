// Balken-Tool: Oberfläche (Tabs Einfeld-/Durchlaufträger, Eingaben, Zustand in der Adresszeile, Diagramme, Rechenweg).
// Rechenkern: src/lib/tools/balken.js. Farbschema, "URL kopieren" und App: src/scripts/tool-page.ts.
import { solve } from '../../lib/tools/balken.js';

(function(){
  const MINUS='−';
  const f2=v=>(v<-0.0049?MINUS:'')+Math.abs(v).toFixed(2);
  const fS=v=>(v>0.0049?'+':(v<-0.0049?MINUS:''))+Math.abs(v).toFixed(2);
  const fN=v=>String(Number(v.toFixed(3)));
  const letter=i=>String.fromCharCode(65+i);
  const pf=(v,d)=>{ const x=parseFloat(v); return isFinite(x)?x:d; };
  const fT=v=>Math.round(v).toLocaleString('de-CH');
  // E-Modul-Vorlagen in N/mm² (aus den genannten Normen). Holz: Mittelwerte E_m,mean für die Durchbiegung (Gebrauchstauglichkeit).
  // Beton bewusst ohne Vorlage: E_cm hängt von der Betonsorte ab.
  const MATS=[
    ['s263','Baustahl (SIA 263:2013)',210000],
    ['s262','Betonstahl (SIA 262:2025)',200000],
    ['c24','Vollholz C24, Eₘ,mean (SIA 265:2021)',11000],
    ['gl24h','Brettschichtholz GL24h, Eₘ,mean (SIA 265:2021)',11500],
    ['alu','Aluminium (SN EN 1999-1-1)',70000],
    ['free','Frei wählbar',null]
  ];
  const WMIN=5e-6;   // Durchbiegungen unter 0.005 mm gelten als 0 (Anzeige mit 2 Nachkommastellen)
  const VIEW={Q:true,M:true,w:true};   // Auswahl oben (Querkraft, Moment, Durchbiegung), gilt für beide Tabs

  function createTool(root,cfg){
    const K=cfg.key, id=x=>K+'-'+x, $=x=>document.getElementById(id(x));
    let st=JSON.parse(JSON.stringify(cfg.init));
    let uid=0; st.loads.forEach(l=>l.id=++uid);

    root.innerHTML=
      '<div class="app">'+
        '<div class="col">'+
          '<div class="sec"><h2>Geometrie und Linienlasten</h2>'+
            '<div class="radios opt"><label><input type="checkbox" id="'+id('tri')+'"> Dreiecks- und Trapezlasten</label></div>'+
            '<div class="segs" id="'+id('segs')+'"></div>'+
            (cfg.multi?'<button type="button" class="btn" id="'+id('addS')+'">+ Feld hinzufügen</button>':'')+
            '<div class="total">Gesamtlänge <b id="'+id('tot')+'">–</b> · x = 0 am linken Ende</div>'+
            '<p class="hint">Kragarm mit Länge 0 entfällt. Linienlast 0 bedeutet keine Last im Abschnitt.<span id="'+id('hintT')+'" hidden> q links und q rechts sind die Werte am linken und rechten Ende des Abschnitts, dazwischen linear. Dreieck: eine Seite 0.</span></p>'+
          '</div>'+
          '<div class="sec"><h2>Punktlasten</h2>'+
            '<div class="radios opt"><label><input type="checkbox" id="'+id('ang')+'"> Geneigte Punktlasten (Winkel α)</label></div>'+
            '<div class="plist" id="'+id('plist')+'"></div>'+
            '<button type="button" class="btn" id="'+id('addP')+'">+ Punktlast hinzufügen</button>'+
            '<p class="hint">Wähle eine Stelle oder «Frei» und gib x ein. Feste Stellen wandern mit, wenn sich die Geometrie ändert. <span id="'+id('hintV')+'">Alle Lasten wirken senkrecht nach unten. </span>Die Startwerte sind Beispiele.</p>'+
            '<p class="hint" id="'+id('hintA')+'" hidden>Winkel α von der Senkrechten aus: 0° = senkrecht nach unten, positiv = Last zeigt nach rechts, negativ = nach links, ±90° = waagrecht. Die Last greift in der Trägerachse an. Den waagrechten Anteil nimmt das feste Auflager A auf.</p>'+
          '</div>'+
          '<div class="sec" id="'+id('ei')+'"><h2>Biegesteifigkeit EI</h2>'+
            '<div class="eigrid">'+
              '<div><label class="cap" for="'+id('mat')+'">Material</label><select id="'+id('mat')+'">'+
                MATS.map(m=>'<option value="'+m[0]+'">'+m[1]+'</option>').join('')+'</select></div>'+
              '<div><label class="cap" for="'+id('E')+'">E-Modul E</label><div class="inp"><input type="number" id="'+id('E')+'" min="0" step="any" inputmode="decimal"><span>N/mm²</span></div></div>'+
              '<div class="full radios" role="radiogroup" aria-label="Trägheitsmoment I">'+
                '<label><input type="radio" name="'+id('im')+'" value="rect"> Rechteckquerschnitt b × h</label>'+
                '<label><input type="radio" name="'+id('im')+'" value="val"> I eingeben</label>'+
              '</div>'+
              '<div data-im="rect"><label class="cap" for="'+id('bq')+'">Breite b</label><div class="inp"><input type="number" id="'+id('bq')+'" min="0" step="any" inputmode="decimal"><span>mm</span></div></div>'+
              '<div data-im="rect"><label class="cap" for="'+id('hq')+'">Höhe h</label><div class="inp"><input type="number" id="'+id('hq')+'" min="0" step="any" inputmode="decimal"><span>mm</span></div></div>'+
              '<div data-im="val"><label class="cap" for="'+id('I6')+'">Trägheitsmoment I</label><div class="inp"><input type="number" id="'+id('I6')+'" min="0" step="any" inputmode="decimal"><span>10⁶ mm⁴</span></div></div>'+
              '<div data-im="val" style="align-self:end;font-size:13.5px;padding-bottom:6px"><a href="/tools/querschnittswerte/" target="_blank" rel="noopener">I mit Querschnittswerte berechnen ↗</a></div>'+
            '</div>'+
            '<div class="eires" id="'+id('eires')+'"></div>'+
            '<p class="hint">Nur für die Durchbiegung nötig. Holz-Vorlagen sind Mittelwerte E<sub>m,mean</sub> (Gebrauchstauglichkeit). Beton: E<sub>cm</sub> je nach Betonsorte frei eingeben (SIA 262); die Rechnung gilt für den ungerissenen Zustand ohne Kriechen.</p>'+
          '</div>'+
        '</div>'+
        '<div class="col">'+
          '<div class="chart"><div class="wrap" id="'+id('wrap')+'"></div>'+
            '<div class="legend" id="'+id('legend')+'"></div></div>'+
          '<div class="stats" aria-live="polite" id="'+id('stats')+'"></div>'+
          '<p class="warn" id="'+id('warn')+'" hidden></p>'+
          '<div class="tables">'+
            '<div class="tbl"><table><caption>Auflager</caption><thead id="'+id('hSup')+'"></thead><tbody id="'+id('tSup')+'"></tbody></table></div>'+
            '<div class="tbl"><table><caption>Felder</caption><thead id="'+id('hSpan')+'"></thead><tbody id="'+id('tSpan')+'"></tbody></table></div>'+
          '</div>'+
        '</div>'+
      '</div>'+
      '<details class="rw" id="'+id('rwd')+'"><summary>Rechenweg</summary><div id="'+id('rw')+'"></div></details>';

    const wrap=$('wrap');

    // ---------- Biegesteifigkeit ----------
    function normEI(o){
      // fehlende oder ungültige Werte (z. B. aus alten Links) durch die Startwerte ersetzen
      const d=cfg.init, pos=v=>typeof v==='number'&&isFinite(v)&&v>0;
      if(!pos(o.E)){ o.E=d.E; o.mat=d.mat; }
      if(!MATS.some(m=>m[0]===o.mat)) o.mat='free';
      const pre=MATS.find(m=>m[0]===o.mat);
      if(pre&&pre[2]!==null&&pre[2]!==o.E) o.mat='free';
      o.im=(o.im==='val'||o.im==='rect')?o.im:d.im;
      o.bq=pos(o.bq)?o.bq:d.bq; o.hq=pos(o.hq)?o.hq:d.hq; o.I6=pos(o.I6)?o.I6:d.I6;
    }
    function inertia(){ return st.im==='rect' ? st.bq*Math.pow(st.hq,3)/12 : st.I6*1e6; }   // mm⁴
    function stiffness(){ const I=inertia(); return (st.E>0&&I>0) ? st.E*I/1e9 : 0; }      // kNm²
    function syncEI(){
      $('mat').value=st.mat; $('E').value=fN(st.E);
      root.querySelectorAll('input[name="'+id('im')+'"]').forEach(r=>{ r.checked=r.value===st.im; });
      root.querySelectorAll('[data-im]').forEach(el=>{ el.hidden=el.dataset.im!==st.im; });
      $('bq').value=fN(st.bq); $('hq').value=fN(st.hq); $('I6').value=fN(st.I6);
    }
    function showEI(){
      const I=inertia(), EI=stiffness();
      $('eires').innerHTML=EI>0
        ? 'I = <b>'+(I/1e6).toLocaleString('de-CH',{maximumSignificantDigits:4})+'</b> · 10⁶ mm⁴ · EI = <b>'+fT(EI)+'</b> kNm²'
        : '<span style="color:var(--warn)">E und I müssen grösser als 0 sein.</span>';
    }
    $('mat').addEventListener('change',e=>{
      st.mat=e.target.value; const pre=MATS.find(m=>m[0]===st.mat);
      if(pre&&pre[2]!==null){ st.E=pre[2]; $('E').value=fN(st.E); }
      render();
    });
    $('E').addEventListener('input',e=>{ st.E=Math.max(0,pf(e.target.value,0)); st.mat='free'; $('mat').value='free'; render(); });
    root.querySelectorAll('input[name="'+id('im')+'"]').forEach(r=>r.addEventListener('change',()=>{ st.im=r.value; syncEI(); render(); }));
    ['bq','hq','I6'].forEach(k=>$(k).addEventListener('input',e=>{ st[k]=Math.max(0,pf(e.target.value,0)); render(); }));
    normEI(st); syncEI();

    function segRow(key,name,sub,L,q,q2,canDel){
      const qIn=(k,v,lbl)=>'<div class="inp"><input type="number" id="'+id(k+'-'+key)+'" min="0" step="0.5" value="'+fN(v)+'" inputmode="decimal" aria-label="'+lbl+' '+name+' in kN/m">'+(st.tri?'':'<span>kN/m</span>')+'</div>';
      return '<div class="segrow"><div class="nm">'+name+(sub?'<small>'+sub+'</small>':'')+'</div>'+
        '<div class="inp"><input type="number" id="'+id('L-'+key)+'" min="0" step="0.1" value="'+fN(L)+'" inputmode="decimal" aria-label="Länge '+name+' in m"><span>m</span></div>'+
        (st.tri?qIn('q',q,'Linienlast links')+qIn('q2',q2,'Linienlast rechts'):qIn('q',q,'Linienlast'))+
        '<button type="button" class="del" id="'+id('d-'+key)+'" aria-label="'+name+' entfernen" title="Entfernen"'+(canDel?'':' disabled')+'>×</button></div>';
    }
    function buildSegs(){
      const n=st.spans.length;
      let h='<div class="seghead"><span>Abschnitt</span><span>Länge</span>'+(st.tri?'<span>q links<br>kN/m</span><span>q rechts<br>kN/m</span>':'<span>Linienlast q</span>')+'<span></span></div>';
      h+=segRow('a','Kragarm links','',st.a,st.qa,st.qa2,false);
      st.spans.forEach((sp,i)=>{
        const nm=cfg.multi?'Feld '+(i+1):'Feld';
        h+=segRow('s'+i,nm,letter(i)+' – '+letter(i+1),sp.L,sp.q,sp.q2,cfg.multi&&n>2);
      });
      h+=segRow('b','Kragarm rechts','',st.b,st.qb,st.qb2,false);
      $('segs').innerHTML=h;
      $('segs').classList.toggle('tri',st.tri);
      // ohne Trapezlasten ist q rechts immer gleich q links
      const bind=(key,set)=>{
        $('L-'+key).addEventListener('input',e=>{ set('L',Math.max(0,pf(e.target.value,0))); render(); });
        $('q-'+key).addEventListener('input',e=>{ const v=Math.max(0,pf(e.target.value,0)); set('q',v); if(!st.tri) set('q2',v); render(); });
        if(st.tri) $('q2-'+key).addEventListener('input',e=>{ set('q2',Math.max(0,pf(e.target.value,0))); render(); });
      };
      bind('a',(k,v)=>{ if(k==='L') st.a=v; else if(k==='q') st.qa=v; else st.qa2=v; });
      bind('b',(k,v)=>{ if(k==='L') st.b=v; else if(k==='q') st.qb=v; else st.qb2=v; });
      st.spans.forEach((sp,i)=>{
        bind('s'+i,(k,v)=>{ sp[k]=v; });
        const d=$('d-s'+i);
        if(!d.disabled) d.addEventListener('click',()=>{
          st.spans.splice(i,1);
          for(const l of st.loads){
            const mm=/^(mid|sup):(\d+)$/.exec(l.mode);
            if(!mm) continue;
            const j=+mm[2];
            if(mm[1]==='mid'){ if(j===i){ l.mode='free'; } else if(j>i) l.mode='mid:'+(j-1); }
            else { if(j>st.spans.length){ l.mode='sup:'+st.spans.length; } else if(j>i) l.mode='sup:'+(j-1); }
          }
          buildSegs(); buildList(); render();
          $('addS')&&$('addS').focus();
        });
      });
      if($('addS')) $('addS').disabled=n>=8;
    }
    if(cfg.multi) $('addS').addEventListener('click',()=>{
      if(st.spans.length>=8) return;
      const last=st.spans[st.spans.length-1];
      st.spans.push({L:last.L,q:last.q,q2:last.q2});
      buildSegs(); buildList(); render();
      $('L-s'+(st.spans.length-1)).focus();
    });

    // Dreiecks- und Trapezlasten ein/aus. Beim Ausschalten wird jede Linienlast wieder zur Gleichlast mit q links.
    function syncTri(){ $('tri').checked=st.tri; $('hintT').hidden=!st.tri; }
    $('tri').addEventListener('change',e=>{
      st.tri=e.target.checked;
      if(!st.tri){ st.qa2=st.qa; st.qb2=st.qb; st.spans.forEach(sp=>{ sp.q2=sp.q; }); }
      syncTri(); buildSegs(); render();
    });
    // q rechts ergänzen (Startwerte, alte Links, Übergabe aus Lastkombinationen); fehlt es, gilt Gleichlast
    function normTri(o){
      const ok=v=>typeof v==='number'&&isFinite(v);
      o.qa2=ok(o.qa2)?Math.max(0,o.qa2):o.qa; o.qb2=ok(o.qb2)?Math.max(0,o.qb2):o.qb;
      o.spans.forEach(sp=>{ sp.q2=ok(sp.q2)?Math.max(0,sp.q2):sp.q; });
      o.tri=o.tri===true||o.qa2!==o.qa||o.qb2!==o.qb||o.spans.some(sp=>sp.q2!==sp.q);
    }
    normTri(st); syncTri();

    function geo(){
      const s=[st.a]; st.spans.forEach((sp,i)=>s.push(s[i]+sp.L));
      return {s,tot:s[s.length-1]+st.b};
    }
    function options(){
      const n=st.spans.length, o=[['free','Frei'],['tipL','Ende links']];
      for(let j=0;j<=n;j++){
        o.push(['sup:'+j,'Auflager '+letter(j)]);
        if(j<n) o.push(['mid:'+j,cfg.multi?'Mitte Feld '+(j+1):'Feldmitte']);
      }
      o.push(['tipR','Ende rechts']);
      return o;
    }
    function presetX(mode,g){
      if(mode==='tipL') return 0;
      if(mode==='tipR') return g.tot;
      const mm=/^(mid|sup):(\d+)$/.exec(mode);
      if(!mm) return null;
      const j=+mm[2], n=g.s.length-1;
      // Stelle existiert nicht (z. B. veralteter oder veränderter Link): null, die Last wird dann «Frei»
      if(mm[1]==='sup') return j<=n ? g.s[j] : null;
      return j<n ? (g.s[j]+g.s[j+1])/2 : null;
    }

    function buildList(){
      const el=$('plist');
      if(!st.loads.length){ el.innerHTML='<p class="empty">Keine Punktlast.</p>'; return; }
      const opts=options(), g=geo();
      el.innerHTML=st.loads.map((p,i)=>{
        if(p.mode!=='free'){ const x=presetX(p.mode,g); if(x==null) p.mode='free'; else p.x=x; }
        const o=opts.map(q=>'<option value="'+q[0]+'"'+(q[0]===p.mode?' selected':'')+'>'+q[1]+'</option>').join('');
        const angF=st.ang?'<div><label class="cap" for="'+id('pa-'+p.id)+'">Winkel α</label><div class="inp"><input type="number" id="'+id('pa-'+p.id)+'" min="-90" max="90" step="5" value="'+fN(p.al)+'"><span>°</span></div></div>':'';
        return '<div class="prow'+(st.ang?' ang':'')+'" data-id="'+p.id+'">'+
          '<div class="fsel"><label class="cap" for="'+id('ps-'+p.id)+'"><b>F'+(i+1)+'</b>Stelle</label><select id="'+id('ps-'+p.id)+'">'+o+'</select></div>'+
          '<div><label class="cap" for="'+id('px-'+p.id)+'">x</label><div class="inp"><input type="number" id="'+id('px-'+p.id)+'" min="0" step="0.1" value="'+fN(p.x)+'" inputmode="decimal"><span>m</span></div></div>'+
          '<div><label class="cap" for="'+id('pp-'+p.id)+'">Last</label><div class="inp"><input type="number" id="'+id('pp-'+p.id)+'" min="0" step="1" value="'+fN(p.P)+'" inputmode="decimal"><span>kN</span></div></div>'+
          angF+
          '<button type="button" class="del" id="'+id('pd-'+p.id)+'" aria-label="Punktlast F'+(i+1)+' entfernen" title="Entfernen">×</button>'+
          (st.ang?'<div class="comp" id="'+id('pc-'+p.id)+'"></div>':'')+
        '</div>';
      }).join('');
      for(const p of st.loads){
        $('ps-'+p.id).addEventListener('change',e=>{
          p.mode=e.target.value;
          if(p.mode!=='free'){ p.x=presetX(p.mode,geo()); $('px-'+p.id).value=fN(p.x); }
          render();
        });
        $('px-'+p.id).addEventListener('input',e=>{
          const v=parseFloat(e.target.value); if(isFinite(v)) p.x=v;
          p.mode='free'; $('ps-'+p.id).value='free'; render();
        });
        $('pp-'+p.id).addEventListener('input',e=>{ p.P=Math.max(0,pf(e.target.value,0)); render(); });
        if(st.ang) $('pa-'+p.id).addEventListener('input',e=>{ p.al=pf(e.target.value,0); render(); });
        $('pd-'+p.id).addEventListener('click',()=>{
          const i=st.loads.indexOf(p); st.loads.splice(i,1); buildList(); render();
          const nx=st.loads[Math.min(i,st.loads.length-1)];
          (nx?$('pd-'+nx.id):$('addP')).focus();
        });
      }
    }
    $('addP').addEventListener('click',()=>{
      const p={id:++uid,mode:'mid:0',x:0,P:10,al:0};
      st.loads.push(p); buildList(); render(); $('pp-'+p.id).focus();
    });
    // Geneigte Punktlasten ein/aus. Beim Ausschalten wirken wieder alle Lasten senkrecht (α = 0).
    function syncAng(){ $('ang').checked=st.ang; $('hintA').hidden=!st.ang; $('hintV').hidden=st.ang; }
    $('ang').addEventListener('change',e=>{
      st.ang=e.target.checked;
      if(!st.ang) st.loads.forEach(l=>{ l.al=0; });
      syncAng(); buildList(); render();
    });
    // Winkel ergänzen (Startwerte, alte Links, Übergabe aus Lastkombinationen) und auf −90° bis 90° begrenzen
    function normLoads(o){
      o.loads.forEach(l=>{ l.al=(typeof l.al==='number'&&isFinite(l.al))?Math.min(90,Math.max(-90,l.al)):0; });
      o.ang=o.ang===true||o.loads.some(l=>l.al!==0);
    }
    normLoads(st); syncAng();

    // Pfeil von (x1,y1) nach (x2,y2), Spitze bei (x2,y2); arrow() ist der senkrechte Sonderfall
    function arrowTo(x1,y1,x2,y2,hs,sw){
      const L=Math.hypot(x2-x1,y2-y1)||1, ux=(x2-x1)/L, uy=(y2-y1)/L, r=v=>v.toFixed(2);
      const bx=x2-ux*hs*1.8, by=y2-uy*hs*1.8;
      return '<line class="ln" style="stroke-width:'+sw+'" x1="'+r(x1)+'" y1="'+r(y1)+'" x2="'+r(x2-ux*hs*1.6)+'" y2="'+r(y2-uy*hs*1.6)+'"/>'+
        '<polygon class="fi" points="'+r(x2)+','+r(y2)+' '+r(bx-uy*hs*0.7)+','+r(by+ux*hs*0.7)+' '+r(bx+uy*hs*0.7)+','+r(by-ux*hs*0.7)+'"/>';
    }
    function arrow(x,y1,y2,hs,sw){ return arrowTo(x,y1,x,y2,hs,sw); }

    function draw(R){
      const W=Math.floor(wrap.clientWidth);
      if(W<50) return false;
      const tot=R.tot;
      // Punktlasten gleicher Stelle und gleicher Neigung zusammenfassen; Pfeillänge proportional zur Last
      const groups=[];
      for(const p of R.pts){
        const x=Math.min(Math.max(p.x,0),tot), F=p.F!=null?p.F:p.P, al=p.al||0;
        const f=groups.find(q=>Math.abs(q.x-x)<1e-9&&q.al===al); if(f) f.F+=F; else groups.push({x,F,al});
      }
      groups.sort((u,v)=>u.x-v.x);
      const pMax=Math.max(0,...groups.map(p=>p.F));
      groups.forEach(p=>{ p.len=22+66*p.F/pMax; p.dx=p.len*Math.sin(p.al*Math.PI/180); p.dy=p.len*Math.cos(p.al*Math.PI/180); });
      // geneigte Pfeile am Trägerende brauchen seitlich Platz
      let padL=22,padR=22; const sx0=(W-44)/tot;
      for(const p of groups){
        if(p.dx>0) padL=Math.max(padL,Math.min(p.dx+8-p.x*sx0,W/4));
        if(p.dx<0) padR=Math.max(padR,Math.min(-p.dx+8-(tot-p.x)*sx0,W/4));
      }
      const sx=(W-padL-padR)/tot,X=x=>padL+x*sx;
      const plots=plotSpecs(R), Hp=plots.length>1?140:180, GAP=34;
      const beamY=120,dimY=beamY+66,plotsTop=dimY+28,plotBot=plotsTop+plots.length*(34+Hp+GAP)-GAP,H=plotBot+30;
      const o=[], placed=[];
      function lab(px,y,text,cls,bg){
        const hw=text.length*3.65+2;
        let ax='middle',tx=px;
        if(px-hw<2){ax='start';tx=2;} else if(px+hw>W-2){ax='end';tx=W-2;}
        let s='';
        if(bg){
          const rx=ax==='middle'?tx-hw-3:(ax==='start'?tx-3:tx-2*hw-3);
          s+='<rect class="fp" x="'+rx+'" y="'+(y-12)+'" width="'+(2*hw+6)+'" height="16" rx="3"/>';
        }
        return s+'<text class="'+cls+'" x="'+tx+'" y="'+y+'" text-anchor="'+ax+'">'+text+'</text>';
      }
      function place(px,y0,txt){
        const hw=txt.length*3.65+4; let ly=y0;
        for(let k=0;k<8;k++){ if(!placed.some(q=>Math.abs(q.x-px)<q.hw+hw&&Math.abs(q.y-ly)<15)) break; ly-=15; }
        placed.push({x:px,y:ly,hw}); return ly;
      }
      // Linienlasten
      // Linienlasten: Höhe proportional zu q (Gleichlast mindestens 10 px), Trapez/Dreieck mit schräger Oberkante
      const qMax=Math.max(0,...R.lines.map(l=>Math.max(l.q1,l.q2))), tops=[];
      const hq=(q,uni)=>q>0?(uni?10+30*q/qMax:4+36*q/qMax):0;
      for(const l of R.lines){
        const uni=l.q1===l.q2, x1=X(l.s),x2=X(l.e),w=x2-x1,h1=hq(l.q1,uni),h2=hq(l.q2,uni);
        tops.push({x1,x2,yt:beamY-Math.max(h1,h2),txt:uni?fN(l.q1)+' kN/m':fN(l.q1)+'–'+fN(l.q2)+' kN/m'});
        o.push('<polygon class="fl" points="'+x1+','+beamY+' '+x1+','+(beamY-h1)+' '+x2+','+(beamY-h2)+' '+x2+','+beamY+'"/>');
        o.push('<line class="ln" style="stroke-width:1.2" x1="'+x1+'" y1="'+(beamY-h1)+'" x2="'+x2+'" y2="'+(beamY-h2)+'"/>');
        const n=Math.max(1,Math.round(w/16));
        for(let i=0;i<=n;i++){
          const ax=x1+w*i/n, h=h1+(h2-h1)*i/n, yt=beamY-h;
          if(h<3) continue;
          if(h>=12) o.push(arrow(ax,yt,beamY-1,Math.min(3.2,h/6),1.1));
          else o.push('<line class="ln" style="stroke-width:1.1" x1="'+ax+'" y1="'+yt+'" x2="'+ax+'" y2="'+(beamY-1)+'"/>');
        }
      }
      // Punktlasten (geneigt: Spitze an der Trägeroberkante, Ende in Richtung der Last versetzt)
      for(const p of groups){
        const r=p.F/pMax, px=X(p.x), tx=px-p.dx, ty=beamY-1-p.dy;
        o.push(arrowTo(tx,ty,px,beamY-1,3.5+2*r,1.3+0.8*r));
        const txt=fN(p.F)+' kN'+(p.al?', '+fN(p.al)+'°':'');
        o.push(lab(tx,place(tx,ty-7,txt),txt,'tb',true));
      }
      for(const t of tops){
        const txt=t.txt;
        if(t.x2-t.x1>txt.length*7.2+8){ const px=(t.x1+t.x2)/2; o.push(lab(px,place(px,t.yt-6,txt),txt,'t',true)); }
      }
      // Balken, Auflager
      o.push('<rect class="fi" x="'+X(0)+'" y="'+beamY+'" width="'+(tot*sx)+'" height="7" rx="1"/>');
      R.s.forEach((x0,j)=>{
        const x=X(x0), y1=beamY+7, y2=beamY+25, roller=j>0;
        o.push('<polygon class="fp ln" points="'+x+','+y1+' '+(x-10)+','+y2+' '+(x+10)+','+y2+'" stroke-linejoin="round"/>');
        let gy=y2;
        if(roller){ o.push('<circle class="fp ln" cx="'+(x-5)+'" cy="'+(y2+4)+'" r="3"/><circle class="fp ln" cx="'+(x+5)+'" cy="'+(y2+4)+'" r="3"/>'); gy=y2+8; }
        o.push('<line class="ln" x1="'+(x-15)+'" y1="'+gy+'" x2="'+(x+15)+'" y2="'+gy+'"/>');
        for(let i=0;i<5;i++){ const hx=x-15+i*6; o.push('<line class="ln2" x1="'+(hx+6)+'" y1="'+gy+'" x2="'+hx+'" y2="'+(gy+6)+'"/>'); }
        o.push('<text class="t2" x="'+(x+14)+'" y="'+(beamY+22)+'">'+letter(j)+'</text>');
      });
      // Bemassung
      o.push('<line class="ln2" x1="'+X(0)+'" y1="'+dimY+'" x2="'+X(tot)+'" y2="'+dimY+'"/>');
      const marks=[0].concat(R.s,[tot]), seen=[];
      for(const x of marks){
        if(seen.some(q=>Math.abs(q-x)<1e-9)) continue; seen.push(x);
        const px=X(x);
        o.push('<line class="ln2" x1="'+(px-4)+'" y1="'+(dimY+4)+'" x2="'+(px+4)+'" y2="'+(dimY-4)+'"/>');
        o.push('<line class="ln2" x1="'+px+'" y1="'+(dimY-6)+'" x2="'+px+'" y2="'+(dimY+6)+'"/>');
      }
      for(let i=0;i<marks.length-1;i++){
        const len=marks[i+1]-marks[i]; if(len<1e-9) continue;
        const txt=len.toFixed(2)+' m';
        if(len*sx>txt.length*7.2+6) o.push('<text class="t2" x="'+((X(marks[i])+X(marks[i+1]))/2)+'" y="'+(dimY-8)+'" text-anchor="middle">'+txt+'</text>');
      }
      if(plots.length) for(const x of R.s) o.push('<line class="guide" x1="'+X(x)+'" y1="'+(dimY+8)+'" x2="'+X(x)+'" y2="'+plotBot+'"/>');
      // Verläufe untereinander (Reihenfolge Q, M, w). "down": positive Werte nach unten zeichnen (M, w), sonst nach oben (Q).
      const desc=[];
      plots.forEach((P,k)=>{
        const top=plotsTop+k*(34+Hp+GAP), pTop=top+34, dir=v=>P.down?v:-v;
        o.push('<text class="t2" x="'+padL+'" y="'+(top+8)+'">'+P.title+'</text>');
        const dn=P.vals.map(dir), above=Math.max(0,...dn.map(v=>-v)), below=Math.max(0,...dn), span=above+below;
        if(span<1e-12){
          const y0=pTop+Hp/2;
          o.push('<line class="ln2" x1="'+X(0)+'" y1="'+y0+'" x2="'+X(tot)+'" y2="'+y0+'"/>');
          o.push('<text class="t2" x="'+(W/2)+'" y="'+(y0-12)+'" text-anchor="middle">'+P.empty+'</text>');
          desc.push(P.title.replace(/<[^>]+>/g,'')+': '+P.empty+'.');
          return;
        }
        const sc=Hp/span, y0=pTop+above*sc, Y=v=>y0+dir(v)*sc;
        let pp=X(0)+','+y0, np=pp; const cp=[];
        for(let i=0;i<P.xs.length;i++){
          const px=X(P.xs[i]).toFixed(2), v=P.vals[i];
          pp+=' '+px+','+Y(Math.max(v,0)).toFixed(2);
          np+=' '+px+','+Y(Math.min(v,0)).toFixed(2);
          cp.push(px+','+Y(v).toFixed(2));
        }
        pp+=' '+X(tot)+','+y0; np+=' '+X(tot)+','+y0;
        o.push('<polygon class="'+P.posFill+'" points="'+pp+'"/><polygon class="'+P.negFill+'" points="'+np+'"/>');
        o.push('<line class="ln2" x1="'+X(0)+'" y1="'+y0+'" x2="'+X(tot)+'" y2="'+y0+'"/>');
        o.push('<polyline class="curve" points="'+cp.join(' ')+'"/>');
        const kept=[];
        for(const m of P.marks){ if(!(Math.abs(m.v)>=0.005)) continue; if(kept.some(q=>(q.v>0)===(m.v>0)&&Math.abs(X(q.x)-X(m.x))<78)) continue; kept.push(m); }
        for(const m of kept){
          const px=X(m.x), py=Y(m.v), goesDown=dir(m.v)>0;
          o.push('<circle class="'+P.dot(m.v)+'" cx="'+px+'" cy="'+py+'" r="4"/>');
          o.push(lab(px,goesDown?py+19:py-9,P.fmt(m.v),'tb'));
        }
        desc.push(P.desc);
      });
      const minY=Math.min(0,...placed.map(p=>p.y-14));
      const d='Träger mit Lasten'+(desc.length?'. '+desc.join(' '):'.');
      wrap.innerHTML='<svg role="img" aria-label="'+d+'" width="'+W+'" height="'+(H-minY)+'" viewBox="0 '+minY+' '+W+' '+(H-minY)+'" xmlns="http://www.w3.org/2000/svg">'+o.join('')+'</svg>';
      return true;
    }

    // Was gezeichnet wird, je nach Auswahl oben
    function plotSpecs(R){
      const ps=[];
      if(R.hasH){
        ps.push({title:'Normalkraft N [kN], Zug positiv',xs:R.Nx,vals:R.Nv,down:false,posFill:'axial-f',negFill:'axial-f',dot:()=>'axial-d',
          marks:[{x:R.Nmax.x,v:R.Nmax.v},{x:R.Nmin.x,v:R.Nmin.v}],
          fmt:v=>fS(v)+' kN',empty:'Keine Normalkraft',desc:'Normalkraft zwischen '+f2(R.Nmin.v)+' und '+f2(R.Nmax.v)+' kN.'});
      }
      if(VIEW.Q){
        const m=[{x:R.Qmax.x,v:R.Qmax.v},{x:R.Qmin.x,v:R.Qmin.v}];
        R.s.forEach((x,j)=>{ m.push({x,v:R.QL[j]}); m.push({x,v:R.QR[j]}); });
        ps.push({title:'Querkraft V [kN]',xs:R.qx,vals:R.Qv,down:false,posFill:'shear-f',negFill:'shear-f',dot:()=>'shear-d',marks:m,
          fmt:v=>fS(v)+' kN',empty:'Keine Last aktiv',desc:'Querkraft zwischen '+f2(Math.min(0,R.Qmin.v))+' und '+f2(Math.max(0,R.Qmax.v))+' kN.'});
      }
      if(VIEW.M){
        const m=[{x:R.Mpos.x,v:R.Mpos.v},{x:R.Mneg.x,v:R.Mneg.v}];
        R.spanMax.forEach(b=>{ if(b.v>1e-9) m.push(b); });
        R.s.forEach((x,j)=>m.push({x,v:R.Ms[j]}));
        ps.push({title:'Biegemoment M [kNm]',xs:R.xs,vals:R.Mv,down:true,posFill:'sag-f',negFill:'hog-f',dot:v=>v>0?'sag-d':'hog-d',marks:m,
          fmt:v=>fS(v)+' kNm',empty:'Keine Last aktiv',desc:'Maximales Feldmoment '+f2(Math.max(0,R.Mpos.v))+' kNm, maximales Stützmoment '+f2(Math.min(0,R.Mneg.v))+' kNm.'});
      }
      if(VIEW.w){
        const D=R.defl, mm=v=>v*1000;
        if(!D){
          ps.push({title:'Durchbiegung w [mm]',xs:[0,R.tot],vals:[0,0],down:true,marks:[],empty:'E und I angeben',desc:''});
        } else {
          const m=[{x:D.max.x,v:mm(D.max.v)},{x:D.min.x,v:mm(D.min.v)}];
          D.span.forEach(b=>m.push({x:b.x,v:mm(b.v)}));
          if(D.tipL!==null) m.push({x:0,v:mm(D.tipL)});
          if(D.tipR!==null) m.push({x:R.tot,v:mm(D.tipR)});
          ps.push({title:'Durchbiegung w [mm], positiv nach unten',xs:R.xs,vals:D.vals.map(mm),down:true,posFill:'defl-f',negFill:'defl-f',dot:()=>'defl-d',marks:m,
            fmt:v=>fS(v)+' mm',empty:'Keine Last aktiv',desc:'Grösste Durchbiegung '+f2(mm(Math.max(0,D.max.v)))+' mm nach unten.'});
        }
      }
      return ps;
    }

    function where(R,x){
      for(let j=0;j<R.s.length;j++) if(Math.abs(x-R.s[j])<1e-6) return 'über Auflager '+letter(j)+', x = '+x.toFixed(2)+' m';
      for(let i=0;i<R.n;i++) if(x>R.s[i]&&x<R.s[i+1]) return (cfg.multi?'in Feld '+(i+1)+', ':'')+'x = '+x.toFixed(2)+' m';
      return x<R.s[0]?'im Kragarm links, x = '+x.toFixed(2)+' m':'im Kragarm rechts, x = '+x.toFixed(2)+' m';
    }

    // Querkraft-Stelle beschreiben: Querkraft springt, darum "links/rechts von"
    function whereQ(R,x,side){
      const lr=side==='l'?'links':'rechts';
      for(let j=0;j<R.s.length;j++) if(Math.abs(x-R.s[j])<1e-6) return lr+' von Auflager '+letter(j)+', x = '+x.toFixed(2)+' m';
      if(R.pts.some(p=>Math.abs(p.x-x)<1e-6)) return lr+' der Punktlast bei x = '+x.toFixed(2)+' m';
      return 'x = '+x.toFixed(2)+' m';
    }
    function whereN(R,x,side){
      const lr=side==='l'?'links':'rechts';
      if(Math.abs(x-R.s[0])<1e-6) return lr+' von Auflager A, x = '+x.toFixed(2)+' m';
      return lr+' der Punktlast bei x = '+x.toFixed(2)+' m';
    }
    function stat(color,label,val,unit,at){
      return '<div class="stat"><div class="k"><i class="sw" style="background:'+color+'"></i>'+label+'</div>'+
        '<div class="v">'+val+'<small>'+unit+'</small></div><div class="w">'+at+'</div></div>';
    }
    let hasH=false;
    function legend(){
      const it=[];
      if(hasH) it.push('<span><i class="sw" style="background:var(--axial-fill);border:1px solid var(--axial)"></i>Normalkraft N, Zug positiv</span>');
      if(VIEW.Q) it.push('<span><i class="sw" style="background:var(--shear-fill);border:1px solid var(--shear)"></i>Querkraft V, positiv oben</span>');
      if(VIEW.M){
        it.push('<span><i class="sw" style="background:var(--sag-fill);border:1px solid var(--sag)"></i>Feldmoment (+), Zug unten</span>');
        it.push('<span><i class="sw" style="background:var(--hog-fill);border:1px solid var(--hog)"></i>Stützmoment (−), Zug oben</span>');
      }
      if(VIEW.w) it.push('<span><i class="sw" style="background:var(--defl-fill);border:1px solid var(--defl)"></i>Durchbiegung w, positiv nach unten</span>');
      it.push('<span>Pfeillänge proportional zur Last</span>');
      $('legend').innerHTML=it.join('');
    }
    const row=cells=>'<tr>'+cells.map(c=>'<td>'+c+'</td>').join('')+'</tr>';
    const head=cells=>'<tr>'+cells.map(c=>'<th scope="col">'+c+'</th>').join('')+'</tr>';

    let lastW=0;
    function render(){
      const g=geo(), tooShort=st.spans.some(sp=>!(sp.L>=0.05));
      $('tot').textContent=g.tot.toFixed(2)+' m';
      $('ei').hidden=!VIEW.w;
      showEI();
      if(tooShort){
        // Ergebnisse, Tabellen und Rechenweg leeren, damit nichts Veraltetes stehen bleibt; Adresszeile trotzdem nachführen
        hasH=false; legend();
        wrap.innerHTML='<div class="err">Jedes Feld muss mindestens 0.05 m lang sein.</div>';
        ['stats','hSup','tSup','hSpan','tSpan'].forEach(k=>$(k).innerHTML='');
        $('warn').hidden=true;
        $('rw').innerHTML='<p>Kein Rechenweg: Jedes Feld muss mindestens 0.05 m lang sein.</p>';
        if(cfg.onChange) cfg.onChange();
        return;
      }
      let oor=0, badA=0; const points=[];
      st.loads.forEach((p,i)=>{
        if(p.mode!=='free'){
          const x=presetX(p.mode,g), sel=$('ps-'+p.id);
          if(x===null){ p.mode='free'; if(sel) sel.value='free'; }
          else { p.x=x; const inp=$('px-'+p.id); if(inp&&document.activeElement!==inp) inp.value=fN(p.x); }
        }
        const out=!isFinite(p.x)||p.x<-1e-9||p.x>g.tot+1e-9, badAl=!(Math.abs(p.al)<=90);
        const r=root.querySelector('.prow[data-id="'+p.id+'"]'); if(r) r.classList.toggle('oor',out||badAl);
        const comp=$('pc-'+p.id);
        if(badAl){ badA++; if(comp) comp.textContent='Winkel zwischen −90° und 90° eingeben'; return; }
        // Zerlegung: senkrechter Anteil P·cos α (nach unten), waagrechter Anteil P·sin α (nach rechts positiv)
        const a=p.al*Math.PI/180, cl=v=>Math.abs(v)<1e-9?0:v;
        const Pv=cl(p.P*Math.cos(a)), H=cl(p.P*Math.sin(a));
        if(comp) comp.textContent='↓ '+Pv.toFixed(2)+' kN · '+(H<0?'← ':'→ ')+Math.abs(H).toFixed(2)+' kN';
        if(out){ oor++; return; }
        points.push({x:p.x,P:Pv,H,F:p.P,al:p.al,nm:'F'+(i+1)});
      });
      const EI=stiffness();
      const R=solve({a:st.a,b:st.b,qa:st.qa,qb:st.qb,qa2:st.qa2,qb2:st.qb2,spans:st.spans,points,EI});
      hasH=R.hasH; legend();
      const D=R.defl, mm=v=>v*1000;
      lastW=Math.floor(wrap.clientWidth);
      draw(R);

      // Kennwerte
      let sh='';
      if(R.hasH){
        const nv=Math.abs(R.Nmax.v)>=Math.abs(R.Nmin.v)?R.Nmax:R.Nmin;
        sh+=stat('var(--axial)','Max. Normalkraft',Math.abs(nv.v)>1e-9?fS(nv.v):'0.00','kN',Math.abs(nv.v)>1e-9?(nv.v>0?'Zug, ':'Druck, ')+whereN(R,nv.x,nv.side):'keine Normalkraft');
      }
      if(VIEW.Q){
        const q=Math.abs(R.Qmax.v)>=Math.abs(R.Qmin.v)?R.Qmax:R.Qmin;
        sh+=stat('var(--shear)','Max. Querkraft',Math.abs(q.v)>1e-9?fS(q.v):'0.00','kN',Math.abs(q.v)>1e-9?whereQ(R,q.x,q.side):'keine Querkraft');
      }
      if(VIEW.M){
        sh+=stat('var(--sag)','Max. Feldmoment',R.Mpos.v>1e-9?fS(R.Mpos.v):'0.00','kNm',R.Mpos.v>1e-9?where(R,R.Mpos.x):'kein Feldmoment');
        sh+=stat('var(--hog)','Max. Stützmoment',R.Mneg.v<-1e-9?fS(R.Mneg.v):'0.00','kNm',R.Mneg.v<-1e-9?where(R,R.Mneg.x):'kein Stützmoment');
      }
      if(VIEW.w){
        if(!D) sh+=stat('var(--defl)','Max. Durchbiegung','–','mm','E und I angeben');
        else {
          sh+=stat('var(--defl)','Max. Durchbiegung',D.max.v>=WMIN?fS(mm(D.max.v)):'0.00','mm',D.max.v>=WMIN?'nach unten, '+where(R,D.max.x):'keine Durchbiegung nach unten');
          if(D.min.v<=-WMIN) sh+=stat('var(--defl)','Max. Durchbiegung nach oben',fS(mm(D.min.v)),'mm',where(R,D.min.x));
        }
      }
      $('stats').innerHTML=sh;

      // Tabellen
      $('hSup').innerHTML=head(['Auflager','x [m]'].concat(VIEW.M?['M [kNm]']:[],[R.hasH?'R senkrecht [kN]':'R [kN]'],R.hasH?['H [kN]']:[],VIEW.Q?['V links [kN]','V rechts [kN]']:[]));
      $('tSup').innerHTML=R.s.map((x,j)=>row([letter(j),x.toFixed(2)].concat(VIEW.M?[fS(R.Ms[j])]:[],[f2(R.R[j])],R.hasH?[j===0?fS(R.HA):'–']:[],VIEW.Q?[fS(R.QL[j]),fS(R.QR[j])]:[]))).join('')+
        row(['Summe Lasten',''].concat(VIEW.M?['']:[],[R.F.toFixed(2)],R.hasH?['']:[],VIEW.Q?['','']:[]));
      const showW=VIEW.w&&D;
      $('hSpan').innerHTML=head(['Feld','l [m]'].concat(VIEW.M?['max M [kNm]','bei x [m]']:[],showW?['max w [mm]','bei x [m]','l/w']:[]));
      let ts=R.spanMax.map((b,i)=>{
        const L=st.spans[i].L, c=[cfg.multi?'Feld '+(i+1):'Feld',L.toFixed(2)];
        if(VIEW.M) c.push(b.v>1e-9?fS(b.v):'–',b.v>1e-9?b.x.toFixed(2):'–');
        if(showW){ const w=D.span[i]; c.push(w.v>=WMIN?fS(mm(w.v)):'–',w.v>=WMIN?w.x.toFixed(2):'–',w.v>=WMIN?'l/'+fT(L/w.v):'–'); }
        return row(c);
      }).join('');
      if(showW){
        const tip=(name,len,v,x)=>{ const c=[name,len.toFixed(2)]; if(VIEW.M) c.push('–','–'); c.push(fS(mm(v)),x.toFixed(2),'–'); return row(c); };
        if(D.tipL!==null) ts=tip('Kragarm links, Ende',st.a,D.tipL,0)+ts;
        if(D.tipR!==null) ts+=tip('Kragarm rechts, Ende',st.b,D.tipR,R.tot);
      }
      $('tSpan').innerHTML=ts;

      // Hinweise
      const msgs=[], negR=[];
      R.R.forEach((r,j)=>{ if(r<-1e-9) negR.push(letter(j)); });
      if(negR.length) msgs.push('Auflagerkraft '+negR.join(', ')+' ist negativ. Der Träger hebt dort ab und müsste verankert werden.');
      if(oor) msgs.push((oor===1?'Eine Punktlast liegt':oor+' Punktlasten liegen')+' ausserhalb des Trägers (0 bis '+g.tot.toFixed(2)+' m) und '+(oor===1?'wird':'werden')+' nicht berücksichtigt.');
      if(badA) msgs.push((badA===1?'Eine Punktlast hat':badA+' Punktlasten haben')+' einen Winkel ausserhalb von −90° bis 90° und '+(badA===1?'wird':'werden')+' nicht berücksichtigt.');
      if(VIEW.w&&!D) msgs.push('Für die Durchbiegung E und I grösser als 0 angeben.');
      $('warn').hidden=!msgs.length; $('warn').textContent=msgs.join(' ');
      $('rw').innerHTML=rechenweg(R);
      if(cfg.onChange) cfg.onChange();
    }

    // ---------- Rechenweg ----------
    function rechenweg(R){
      const n2=v=>(v<-0.00499?MINUS:'')+Math.abs(v).toFixed(2);
      const pa=v=>v<-0.00499?'('+n2(v)+')':n2(v);
      const Mj=j=>'M<sub>'+letter(j)+'</sub>';
      const n=R.n, last=letter(n);
      let h='', step=1;
      // Zerlegung geneigter Punktlasten
      const incl=R.pts.filter(p=>p.al);
      if(incl.length){
        h+='<h3>'+(step++)+'. Zerlegung der geneigten Punktlasten</h3><p>Eine Last F unter dem Winkel α zur Senkrechten wird in einen senkrechten Anteil F<sub>v</sub> = F·cos α (nach unten) und einen waagrechten Anteil F<sub>h</sub> = F·sin α (nach rechts positiv) zerlegt. F<sub>v</sub> erzeugt Querkraft, Moment und Durchbiegung wie eine senkrechte Last, F<sub>h</sub> nur Normalkraft. Alle folgenden Schritte rechnen mit F<sub>v</sub>.</p>';
        h+='<div class="formula">'+incl.map(p=>p.nm+' (x = '+p.x.toFixed(2)+' m): F = '+n2(p.F)+' kN, α = '+fN(p.al)+'° → F<sub>v</sub> = '+n2(p.F)+'·cos('+fN(p.al)+'°) = '+n2(p.P)+' kN, F<sub>h</sub> = '+n2(p.F)+'·sin('+fN(p.al)+'°) = '+n2(p.H)+' kN').join('<br>')+'</div>';
      }
      // Kragarme
      h+='<h3>'+(step++)+'. Momente an den Kragarmen</h3><p>Ein Kragarm ist statisch bestimmt: Das Moment am Auflager ist die Summe aller Lasten auf dem Kragarm mal ihrem Hebelarm e zum Auflager. Gleichlast q über die Länge a: q·a²/2.'+(st.tri?' Trapezlast mit q<sub>l</sub> am linken und q<sub>r</sub> am rechten Ende: a²·(2q<sub>l</sub> + q<sub>r</sub>)/6 (Kragarm links) bzw. b²·(q<sub>l</sub> + 2q<sub>r</sub>)/6 (Kragarm rechts).':'')+'</p>';
      function cant(list,j,len,side){
        if(!(len>0)) return 'Kein Kragarm '+side+': '+Mj(j)+' = 0';
        if(!list.length) return 'Kragarm '+side+' ohne Last: '+Mj(j)+' = 0';
        const L=j?'b':'a', uni=c=>c.q2==null||c.q2===c.q;
        const sym=list.map(c=>c.q==null?'F·e':uni(c)?'q·'+L+'²/2':L+'²·('+(j?'q<sub>l</sub> + 2q<sub>r</sub>':'2q<sub>l</sub> + q<sub>r</sub>')+')/6').join(' + ');
        const num=list.map(c=>c.q==null?n2(c.P)+'·'+n2(c.e):uni(c)?n2(c.q)+'·'+n2(c.e)+'²/2':n2(c.e)+'²·('+(j?n2(c.q)+' + 2·'+n2(c.q2):'2·'+n2(c.q)+' + '+n2(c.q2))+')/6').join(' + ');
        return Mj(j)+' = −('+sym+') = −('+num+') = '+n2(R.Ms[j])+' kNm';
      }
      h+='<div class="formula">'+cant(R.cantL,0,R.a,'links')+'<br>'+cant(R.cantR,n,R.b,'rechts')+'</div>';
      // 2. Stützmomente
      h+='<h3>'+(step++)+'. Stützmomente</h3>';
      if(n===1){
        h+='<p>Einfeldträger: statisch bestimmt. Die Stützmomente sind die Kragarmmomente aus Schritt 1, eine Gleichung ist nicht nötig.</p>';
      } else {
        h+='<p>Jedes Feld wird als gelenkig gelagerter Einfeldträger betrachtet. Die Belastungsglieder T<sub>l</sub> (linkes Feldende) und T<sub>r</sub> (rechtes Feldende) fassen die Last im Feld zusammen. Gleichlast: T<sub>l</sub> = T<sub>r</sub> = q·l³/4.'+(st.tri?' Trapezlast mit q<sub>l</sub> links und q<sub>r</sub> rechts: T<sub>l</sub> = l³·(8q<sub>l</sub> + 7q<sub>r</sub>)/60, T<sub>r</sub> = l³·(7q<sub>l</sub> + 8q<sub>r</sub>)/60.':'')+' Einzellast F im Abstand u vom linken und v vom rechten Auflager: T<sub>l</sub> = F·u·v·(l+v)/l, T<sub>r</sub> = F·u·v·(l+u)/l.</p>';
        let t='<div class="tbl"><table><thead><tr><th scope="col">Feld</th><th scope="col">Last</th><th scope="col">T<sub>l</sub> [kNm²]</th><th scope="col">T<sub>r</sub> [kNm²]</th></tr></thead><tbody>';
        for(let i=1;i<=n;i++){
          const L=R.spans[i-1].L;
          if(!R.contrib[i].length) t+='<tr><td>Feld '+i+'</td><td>keine Last</td><td>0.00</td><td>0.00</td></tr>';
          R.contrib[i].forEach((c,k)=>{
            const desc=c.q!=null?(c.q2!=null&&c.q2!==c.q?'q = '+n2(c.q)+' … '+n2(c.q2):'q = '+n2(c.q))+' kN/m, l = '+n2(L)+' m':'F = '+n2(c.P)+' kN, u = '+n2(c.u)+', v = '+n2(c.v)+' m';
            t+='<tr><td>'+(k===0?'Feld '+i:'')+'</td><td>'+desc+'</td><td>'+n2(c.TL)+'</td><td>'+n2(c.TR)+'</td></tr>';
          });
          if(R.contrib[i].length>1) t+='<tr class="sum"><td></td><td>Summe Feld '+i+'</td><td>'+n2(R.TL[i])+'</td><td>'+n2(R.TR[i])+'</td></tr>';
        }
        t+='</tbody></table></div>';
        h+=t;
        h+='<p>Dreimomentengleichung für jedes innere Auflager j zwischen Feld j und Feld j+1 (EI konstant):</p>';
        let f='l<sub>j</sub>·M<sub>j−1</sub> + 2·(l<sub>j</sub> + l<sub>j+1</sub>)·M<sub>j</sub> + l<sub>j+1</sub>·M<sub>j+1</sub> = −(T<sub>r,j</sub> + T<sub>l,j+1</sub>)<br>';
        f+='Bekannt aus Schritt 1: '+Mj(0)+' = '+n2(R.Ms[0])+' kNm, '+Mj(n)+' = '+n2(R.Ms[n])+' kNm<br>';
        for(let j=1;j<n;j++){
          const L1=R.spans[j-1].L, L2=R.spans[j].L;
          f+='Auflager '+letter(j)+': '+n2(L1)+'·'+Mj(j-1)+' + '+n2(2*(L1+L2))+'·'+Mj(j)+' + '+n2(L2)+'·'+Mj(j+1)+' = −('+n2(R.TR[j])+' + '+n2(R.TL[j+1])+') = '+n2(-(R.TR[j]+R.TL[j+1]))+' kNm²<br>';
        }
        f+='Lösung: '+R.Ms.slice(1,n).map((v,k)=>Mj(k+1)+' = '+n2(v)+' kNm').join(', ');
        h+='<div class="formula">'+f+'</div>';
      }
      // 3. Auflagerkräfte
      h+='<h3>'+(step++)+'. Auflagerkräfte'+(R.hasH?' (senkrecht)':'')+'</h3><p>R⁰: Auflagerkraft, wenn jedes Feld ein gelenkig gelagerter Einfeldträger wäre; Kragarmlasten gehen ganz auf das Endauflager. ΔR: Anteil der Stützmomente, ΔR<sub>j</sub> = (M<sub>j+1</sub> − M<sub>j</sub>)/l<sub>j+1</sub> − (M<sub>j</sub> − M<sub>j−1</sub>)/l<sub>j</sub>.</p>';
      let t2='<div class="tbl"><table><thead><tr><th scope="col">Auflager</th><th scope="col">R⁰ [kN]</th><th scope="col">ΔR [kN]</th><th scope="col">R [kN]</th></tr></thead><tbody>';
      let s0=0,s1=0,s2=0;
      for(let j=0;j<=n;j++){
        const d=(j<n?R.dd[j+1]:0)-(j>0?R.dd[j]:0);
        s0+=R.R0[j]; s1+=d; s2+=R.R[j];
        t2+='<tr><td>'+letter(j)+'</td><td>'+n2(R.R0[j])+'</td><td>'+(Math.abs(d)<0.005?'0.00':(d>0?'+':'')+n2(d))+'</td><td>'+n2(R.R[j])+'</td></tr>';
      }
      t2+='<tr class="sum"><td>Summe</td><td>'+n2(s0)+'</td><td>'+n2(s1)+'</td><td>'+n2(s2)+'</td></tr></tbody></table></div>';
      h+=t2+'<div class="formula">Kontrolle: Σ R = '+n2(s2)+' kN = Σ Lasten = '+n2(R.F)+' kN</div>';
      if(R.hasH){
        h+='<h3>'+(step++)+'. Normalkraft</h3><p>Auflager A ist fest, die übrigen Auflager sind verschieblich. A nimmt darum die ganze waagrechte Last auf: H<sub>A</sub> = −Σ F<sub>h</sub> (nach rechts positiv). N(x) ist die Summe der waagrechten Kräfte links vom Schnitt mit umgekehrtem Vorzeichen, Zug positiv: N(x) = −(H<sub>A</sub> + Σ F<sub>h</sub> links von x). N ist abschnittsweise konstant und springt an A und an jeder geneigten Last.</p>';
        h+='<div class="formula">H<sub>A</sub> = −('+R.hp.map(p=>n2(p.H)).join(' + ').replace(/\+ −/g,'− ')+') = '+n2(R.HA)+' kN<br>'+
          'Grösster Zug: '+(R.Nmax.v>0.00499?'+'+R.Nmax.v.toFixed(2)+' kN, '+whereN(R,R.Nmax.x,R.Nmax.side):'kein Zug')+'<br>'+
          'Grösster Druck: '+(R.Nmin.v<-0.00499?n2(R.Nmin.v)+' kN, '+whereN(R,R.Nmin.x,R.Nmin.side):'kein Druck')+'</div>';
      }
      // weitere Schritte je nach Auswahl oben, fortlaufend nummeriert
      const fieldName=i=>(cfg.multi?'Feld '+i:'Feld')+' ('+letter(i-1)+'–'+letter(i)+')';
      if(VIEW.Q){
        h+='<h3>'+(step++)+'. Querkraft</h3><p>V(x) ist die Summe aller Kräfte links vom Schnitt: Auflagerkräfte nach oben positiv, Lasten nach unten negativ. An einem Auflager springt V um die Auflagerkraft R, an einer Punktlast um −F. Unter einer Gleichlast q ändert sich V linear mit der Steigung −q, unter einer Dreiecks- oder Trapezlast quadratisch.</p>';
        let tq='<div class="tbl"><table><thead><tr><th scope="col">Auflager</th><th scope="col">V links [kN]</th><th scope="col">+ R [kN]</th><th scope="col">− F am Auflager [kN]</th><th scope="col">= V rechts [kN]</th></tr></thead><tbody>';
        R.s.forEach((x,j)=>{
          const P=R.pts.filter(p=>Math.abs(p.x-x)<1e-9).reduce((a,p)=>a+p.P,0);
          tq+='<tr><td>'+letter(j)+'</td><td>'+n2(R.QL[j])+'</td><td>'+n2(R.R[j])+'</td><td>'+(P>0?n2(P):'0.00')+'</td><td>'+n2(R.QR[j])+'</td></tr>';
        });
        tq+='</tbody></table></div>';
        h+=tq+'<div class="formula">Grösste Querkraft: '+(R.Qmax.v>0.00499?'+'+R.Qmax.v.toFixed(2)+' kN, '+whereQ(R,R.Qmax.x,R.Qmax.side):'0.00 kN')+'<br>'+
          'Kleinste Querkraft: '+(R.Qmin.v<-0.00499?n2(R.Qmin.v)+' kN, '+whereQ(R,R.Qmin.x,R.Qmin.side):'0.00 kN')+'</div>';
      }
      if(VIEW.M){
        h+='<h3>'+(step++)+'. Feldmomente</h3><p>Im Feld zwischen den Auflagern j−1 und j gilt M(x) = M⁰(x) + M<sub>j−1</sub>·(1 − ξ) + M<sub>j</sub>·ξ mit ξ = x′/l. M⁰(x) ist das Moment des gelenkig gelagerten Einfeldträgers. Das grösste Feldmoment liegt dort, wo die Querkraft V(x) das Vorzeichen wechselt.</p>';
        let f4='';
        for(let i=1;i<=n;i++){
          const b=R.spanMax[i-1];
          f4+=fieldName(i)+': '+(b.v>0.00499?'max M = +'+Math.abs(b.v).toFixed(2)+' kNm bei x = '+b.x.toFixed(2)+' m':'kein positives Feldmoment')+'<br>';
        }
        f4+='Grösstes Stützmoment: '+n2(Math.min(0,R.Mneg.v))+' kNm'+(R.Mneg.v<-0.00499?' bei x = '+R.Mneg.x.toFixed(2)+' m':'');
        h+='<div class="formula">'+f4+'</div>';
      }
      if(VIEW.w){
        h+='<h3>'+(step++)+'. Durchbiegung</h3>';
        const D=R.defl;
        if(!D){ h+='<p>Für die Durchbiegung E und I grösser als 0 angeben.</p>'; return h; }
        const I=inertia(), mm=v=>v*1000;
        h+='<p>Differentialgleichung der Biegelinie: EI·w″(x) = −M(x). M(x) wird zweimal integriert; zwischen zwei Knickstellen ist M höchstens kubisch (bei Dreiecks- und Trapezlasten), die Integration ist dort exakt. Die beiden Integrationskonstanten folgen aus w = 0 an den Endauflagern '+letter(0)+' und '+last+'. '+(n>1?'An den Innenauflagern ist w = 0 dann automatisch erfüllt, weil die Stützmomente aus der Dreimomentengleichung stammen (Kontrolle unten).':'')+'</p>';
        const mat=MATS.find(m=>m[0]===st.mat);
        let f6=(st.im==='rect'
          ? 'I = b·h³/12 = '+fN(st.bq)+'·'+fN(st.hq)+'³/12 = '+(I/1e6).toLocaleString('de-CH',{maximumSignificantDigits:4})+' · 10⁶ mm⁴'
          : 'I = '+(I/1e6).toLocaleString('de-CH',{maximumSignificantDigits:4})+' · 10⁶ mm⁴ (eingegeben)')+'<br>'+
          'E = '+fT(st.E)+' N/mm²'+(mat&&mat[2]!==null?' ('+mat[1]+')':'')+'<br>'+
          'EI = E·I = '+fT(st.E)+' N/mm² · '+(I/1e6).toLocaleString('de-CH',{maximumSignificantDigits:4})+' · 10⁶ mm⁴ = '+fT(D.EI)+' kNm²<br>';
        for(let i=1;i<=n;i++){
          const b=D.span[i-1], L=st.spans[i-1].L;
          f6+=fieldName(i)+': '+(b.v>=WMIN?'max w = '+mm(b.v).toFixed(2)+' mm bei x = '+b.x.toFixed(2)+' m, l/w = '+fT(L/b.v):'keine Durchbiegung nach unten')+'<br>';
        }
        if(D.tipL!==null) f6+='Kragarm links, Ende (x = 0): w = '+n2(mm(D.tipL))+' mm<br>';
        if(D.tipR!==null) f6+='Kragarm rechts, Ende (x = '+R.tot.toFixed(2)+' m): w = '+n2(mm(D.tipR))+' mm<br>';
        if(n>1) f6+='Kontrolle Innenauflager: grösstes |w| = '+mm(D.res).toFixed(4)+' mm (soll 0)<br>';
        f6+='Grösste Durchbiegung: '+(D.max.v>=WMIN?mm(D.max.v).toFixed(2)+' mm nach unten bei x = '+D.max.x.toFixed(2)+' m':'keine nach unten')+
          (D.min.v<=-WMIN?', grösste nach oben: '+n2(mm(D.min.v))+' mm bei x = '+D.min.x.toFixed(2)+' m':'');
        h+='<div class="formula">'+f6+'</div>';
      }
      return h;
    }

    function getState(){
      // Winkel nur, wenn eingeschaltet bzw. ungleich 0 (kurze Links, alte Links bleiben gültig)
      const o={a:st.a,qa:st.qa,b:st.b,qb:st.qb,spans:st.spans.map(s=>Object.assign({L:s.L,q:s.q},s.q2!==s.q?{q2:s.q2}:{})),loads:st.loads.map(l=>Object.assign({mode:l.mode,x:l.x,P:l.P},l.al?{al:l.al}:{})),
        E:st.E,mat:st.mat,im:st.im,bq:st.bq,hq:st.hq,I6:st.I6};
      if(st.ang) o.ang=true;
      if(st.tri){ o.tri=true; if(st.qa2!==st.qa) o.qa2=st.qa2; if(st.qb2!==st.qb) o.qb2=st.qb2; }
      return o;
    }
    function setState(o){
      const num=v=>typeof v==='number'&&isFinite(v);
      const src=o||cfg.init;
      const ok=src&&num(src.a)&&num(src.b)&&num(src.qa)&&num(src.qb)&&Array.isArray(src.spans)&&src.spans.length>=(cfg.multi?2:1)&&src.spans.length<=(cfg.multi?8:1)&&src.spans.every(s=>s&&num(s.L)&&num(s.q)&&(s.q2===undefined||num(s.q2)))&&(src.qa2===undefined||num(src.qa2))&&(src.qb2===undefined||num(src.qb2))&&Array.isArray(src.loads)&&src.loads.length<=50&&src.loads.every(l=>l&&typeof l.mode==='string'&&num(l.x)&&num(l.P)&&(l.al===undefined||num(l.al)));
      st=JSON.parse(JSON.stringify(ok?src:cfg.init));
      // Werte aus dem Link absichern: Längen und Lasten nie negativ; EI-Angaben aus alten Links ergänzen
      const nn=v=>Math.max(0,v);
      st.a=nn(st.a); st.b=nn(st.b); st.qa=nn(st.qa); st.qb=nn(st.qb);
      st.spans.forEach(s=>{ s.L=nn(s.L); s.q=nn(s.q); });
      st.loads.forEach(l=>{ l.P=nn(l.P); });
      normLoads(st); syncAng();
      normTri(st); syncTri();
      normEI(st);
      uid=0; st.loads.forEach(l=>l.id=++uid);
      syncEI(); buildSegs(); buildList(); render();
    }

    buildSegs(); buildList(); render();
    if(window.ResizeObserver) new ResizeObserver(()=>{ const w=Math.floor(wrap.clientWidth); if(w!==lastW&&w>50) render(); }).observe(wrap);
    else window.addEventListener('resize',render);
    window.addEventListener('beforeprint',()=>{ $('rwd').open=true; });
    return {render,getState,setState};
  }

  // Eingaben in der Adresszeile: #%7B...%7D (JSON). Ein einfaches #einfeld / #durchlauf öffnet nur den Tab.
  let ready=false, current='einfeld';
  function save(){
    if(!ready) return;
    try{
      const s={t:current,v:['Q','M','w'].filter(k=>VIEW[k]).join(''),e:tools.einfeld.getState(),d:tools.durchlauf.getState()};
      history.replaceState(null,'','#'+encodeURIComponent(JSON.stringify(s)));
    }catch(e){ /* z. B. in eingebetteten Vorschauen */ }
  }
  const tools={
    einfeld:createTool(document.getElementById('tool-einfeld'),{key:'e',multi:false,onChange:save,init:{
      a:1.5,qa:5,b:1,qb:0,spans:[{L:5,q:2}],
      loads:[{mode:'mid:0',x:4,P:20},{mode:'tipR',x:7.5,P:15},{mode:'free',x:5.5,P:8}],
      E:11500,mat:'gl24h',im:'rect',bq:160,hq:400,I6:100
    }}),
    durchlauf:createTool(document.getElementById('tool-durchlauf'),{key:'d',multi:true,onChange:save,init:{
      a:1.2,qa:6,b:0,qb:0,spans:[{L:5,q:6},{L:4,q:6},{L:5,q:6}],
      loads:[{mode:'mid:1',x:8.2,P:25},{mode:'tipL',x:0,P:10}],
      E:210000,mat:'s263',im:'val',bq:200,hq:400,I6:182.6
    }})
  };

  // Auswahl oben: Querkraft, Moment, Durchbiegung (Mehrfachauswahl)
  const viewBoxes=[...document.querySelectorAll('#view input')];
  function applyView(){
    viewBoxes.forEach(b=>{ b.checked=VIEW[b.value]; });
    tools.einfeld.render(); tools.durchlauf.render();
  }
  viewBoxes.forEach(b=>b.addEventListener('change',()=>{ VIEW[b.value]=b.checked; applyView(); save(); }));

  // Tabs
  const tabs=[...document.querySelectorAll('[role=tab]')];
  function show(name,focus){
    tabs.forEach(t=>{
      const on=t.id==='tab-'+name;
      t.setAttribute('aria-selected',on); t.tabIndex=on?0:-1;
      document.getElementById(t.getAttribute('aria-controls')).hidden=!on;
      if(on&&focus) t.focus();
    });
    current=name;
    tools[name].render();
    try{ localStorage.setItem('balken-tab',name); }catch(e){}
    save();
  }
  tabs.forEach((t,i)=>{
    t.addEventListener('click',()=>show(t.id.slice(4)));
    t.addEventListener('keydown',e=>{
      if(e.key!=='ArrowRight'&&e.key!=='ArrowLeft') return;
      const n=tabs[(i+(e.key==='ArrowRight'?1:tabs.length-1))%tabs.length];
      show(n.id.slice(4),true);
    });
  });
  let start='einfeld';
  try{ const s=localStorage.getItem('balken-tab'); if(s&&tools[s]) start=s; }catch(e){}
  const h=(location.hash||'').slice(1);
  if(tools[h]) start=h;
  else if(h.length>2){
    try{
      const s=JSON.parse(decodeURIComponent(h));
      if(s&&typeof s==='object'){
        if(typeof s.v==='string'){ ['Q','M','w'].forEach(k=>{ VIEW[k]=s.v.includes(k); }); applyView(); }
        if(s.e) tools.einfeld.setState(s.e);
        if(s.d) tools.durchlauf.setState(s.d);
        if(tools[s.t]) start=s.t;
      }
    }catch(e){ /* ungültiger Link: Standardwerte */ }
  }
  ready=true;
  show(start);
  document.getElementById('reset').addEventListener('click',()=>{
    ['Q','M','w'].forEach(k=>{ VIEW[k]=true; });
    tools.einfeld.setState(null); tools.durchlauf.setState(null); applyView(); save();
  });
})();
