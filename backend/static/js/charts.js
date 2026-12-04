function getGarminHrZoneBreakdown(t){if(t&&t.hr_zones&&typeof t.hr_zones=="object"){const i=t.hr_zones,f=Number(i.z1??i[1]??i.zone1??0),c=Number(i.z2??i[2]??i.zone2??0),b=Number(i.z3??i[3]??i.zone3??0),N=Number(i.z4??i[4]??i.zone4??0),R=Number(i.z5??i[5]??i.zone5??0),A=f+c+b+N+R;if(A>0){const W=Math.round(f/A*100),I=Math.round(c/A*100),O=Math.round(b/A*100),z=Math.round(N/A*100),q=Math.round(R/A*100),G=L=>`${Math.floor(L/60)}m ${L%60<10?"0":""}${L%60}s`,Q=[{num:5,name:"Maximum / Anaerobic",range:"> 171 bpm",pct:q,durStr:G(R),color:"#ef4444"},{num:4,name:"Threshold / Hard",range:"152\u2013171 bpm",pct:z,durStr:G(N),color:"#f59e0b"},{num:3,name:"Aerobic / Moderate",range:"133\u2013152 bpm",pct:O,durStr:G(b),color:"#10b981"},{num:2,name:"Easy / Fat Oxidation Base",range:"114\u2013133 bpm",pct:I,durStr:G(c),color:"#00F0FF"},{num:1,name:"Warm Up / Active Recovery",range:"< 114 bpm",pct:W,durStr:G(f),color:"#8b9db5"}];let C=Q[0];return Q.forEach(L=>{L.pct>C.pct&&(C=L)}),{zones:Q,dominantZoneText:"Dominant: Z"+C.num+" ("+C.durStr+" \u2022 "+C.pct+"%)"}}}const r=t.durationMin||t.duration_min||30,o=t.avgHr||t.avg_hr||115,e=t.maxHr||t.max_hr||150,a=`${t.name||""} ${t.subTitle||t.sub_title||""}`.toLowerCase(),v=a.includes("walk")||a.includes("stroll"),$=a.includes("strength")||a.includes("barbell")||a.includes("lift")||a.includes("gym"),d=a.includes("jump")||a.includes("plyo")||a.includes("tuck");let s,m,y,M,K;v||o<95?(s=88,m=12,y=0,M=0,K=0):$?(s=22,m=48,y=22,M=8,K=0):d||e>=162?(s=10,m=25,y=35,M=22,K=8):o<=122?(s=12,m=58,y=24,M=6,K=0):o<=135?(s=8,m=28,y=46,M=15,K=3):(s=5,m=20,y=35,M=28,K=12);const u=i=>{const f=Math.round(i*60),c=Math.floor(f/60),b=f%60;return`${c}m ${b<10?"0":""}${b}s`},l=[{num:5,name:"Maximum / Anaerobic",range:"> 171 bpm",pct:K,durStr:u(r*K/100),color:"#ef4444"},{num:4,name:"Threshold / Hard",range:"152\u2013171 bpm",pct:M,durStr:u(r*M/100),color:"#f59e0b"},{num:3,name:"Aerobic / Moderate",range:"133\u2013152 bpm",pct:y,durStr:u(r*y/100),color:"#10b981"},{num:2,name:"Easy / Fat Oxidation Base",range:"114\u2013133 bpm",pct:m,durStr:u(r*m/100),color:"#00F0FF"},{num:1,name:"Warm Up / Active Recovery",range:"< 114 bpm",pct:s,durStr:u(r*s/100),color:"#8b9db5"}];let B=l[0];return l.forEach(i=>{i.pct>B.pct&&(B=i)}),{zones:l,dominantZoneText:`Dominant: Z${B.num} (${B.durStr} \u2022 ${B.pct}%)`}}function generateHrSvgChart(t){const r=t.durationMin||t.duration_min||30;let o=t.avgHr||t.avg_hr||119,e=t.maxHr||t.max_hr||151,a=[];if(Array.isArray(t.hr_samples)&&t.hr_samples.length>=5){const C=[];for(const L of t.hr_samples){let P=null;typeof L=="number"?P=L:L&&typeof L=="object"&&(P=L.hr??L.bpm??L.value),P=Number(P),!isNaN(P)&&P>30&&P<250&&C.push(P)}if(C.length>=5){if(C.length>80){const P=(C.length-1)/79;for(let j=0;j<80;j++){const te=Math.min(C.length-1,Math.round(j*P));a.push(C[te])}}else a=C.slice();const L=C.reduce((P,j)=>P+j,0);o=Math.round(L/C.length),e=Math.max(...C)}}const $=a.length===0;if($){const L=Math.max(50,o-40);for(let P=0;P<24;P++){const j=P/23;let te;if(j<.15)te=L+15+(o-L-15)*(j/.15);else if(j<.85){const H=(j-.15)/.7,V=Math.sin(H*Math.PI*6),X=Math.exp(-Math.pow((H-.72)*8,2));te=o+V*9+X*(e-o)}else{const H=(j-.85)/.15;te=o-5-(o-L-10)*H}a.push(Math.min(e,Math.max(L,te)))}a[17]=e}const d=Math.max(40,Math.min(...a,o-30)),s=Math.max(e+12,168),m=Math.max(20,s-d),y=a.length,M=360,K=130,u=42,l=14,B=26,i=28,f=M-u-l,c=K-B-i,b=a.map((C,L)=>{const P=u+L/(y-1)*f,j=B+(1-(C-d)/m)*c;return{x:Math.round(P*10)/10,y:Math.round(j*10)/10,hr:Math.round(C)}});let N=`M ${b[0].x} ${b[0].y}`;for(let C=0;C<b.length-1;C++){const L=b[C],P=b[C+1],j=(L.x+P.x)/2;N+=` Q ${L.x} ${L.y}, ${j} ${(L.y+P.y)/2}`}const R=b[b.length-1];N+=` L ${R.x} ${R.y}`;const A=`${N} L ${R.x} ${K-i} L ${b[0].x} ${K-i} Z`,W=Math.round((B+(1-(o-d)/m)*c)*10)/10;let I=0,O=a[0];a.forEach((C,L)=>{C>=O&&(O=C,I=L)});const z=b[I]||b[0],q=$?"OPTICAL SENSOR MODEL":"OPTICAL SENSOR STREAM (GARMIN)",G=`hrGrad_${String(t.id).replace(/[^a-zA-Z0-9]/g,"_")}`,Q=Math.round(r/2);return`
<svg viewBox="0 0 ${M} ${K}" style="width:100%; height:auto; overflow:visible; font-family:var(--font-mono);">
<defs>
<linearGradient id="${G}" x1="0" y1="0" x2="0" y2="1">
<stop offset="0%" stop-color="#00F0FF" stop-opacity="0.38"/>
<stop offset="70%" stop-color="#3B82F6" stop-opacity="0.12"/>
<stop offset="100%" stop-color="#8B5CF6" stop-opacity="0.0"/>
</linearGradient>
</defs>

      
<line x1="${u}" y1="${B}" x2="${M-l}" y2="${B}" stroke="rgba(255,255,255,0.06)" stroke-width="1"/>
<line x1="${u}" y1="${W}" x2="${M-l}" y2="${W}" stroke="rgba(56,189,248,0.4)" stroke-dasharray="3,3" stroke-width="1"/>
<line x1="${u}" y1="${K-i}" x2="${M-l}" y2="${K-i}" stroke="rgba(255,255,255,0.08)" stroke-width="1"/>

      
<text x="${u-4}" y="${W+4}" fill="#38bdf8" font-size="12.5" font-weight="700" text-anchor="end">${o}</text>
<text x="${u-4}" y="${B+10}" fill="var(--text-muted)" font-size="12.5" text-anchor="end">${s}</text>
<text x="${u-4}" y="${K-i}" fill="var(--text-muted)" font-size="12.5" text-anchor="end">${d}</text>

      
<path d="${A}" fill="url(#${G})"/>

      
<path d="${N}" fill="none" stroke="#00F0FF" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round" style="filter:drop-shadow(0 0 6px rgba(0,240,255,0.5));"/>

      
<text x="${u+2}" y="${B-8}" fill="${$?"var(--text-muted)":"#00F0FF"}" font-size="12.5" font-weight="800" letter-spacing="0.04em">${q}</text>

      
<text x="${M-l}" y="${W-5}" fill="#38bdf8" font-size="12.5" font-weight="700" text-anchor="end">Avg ${o} bpm</text>

      
<circle cx="${z.x}" cy="${z.y}" r="4" fill="#ef4444" stroke="#fff" stroke-width="1.5" style="filter:drop-shadow(0 0 6px rgba(239,68,68,0.8));"/>
<circle cx="${z.x}" cy="${z.y}" r="7" fill="none" stroke="#ef4444" stroke-width="1" opacity="0.6"/>
<text x="${z.x}" y="${Math.max(14,z.y-8)}" fill="#ef4444" font-size="12.5" font-weight="800" text-anchor="middle">Peak ${e}</text>

      
<text x="${u}" y="${K-6}" fill="var(--text-muted)" font-size="12.5">0:00</text>
<text x="${u+f/2}" y="${K-6}" fill="var(--text-muted)" font-size="12.5" text-anchor="middle">${Q}:00</text>
<text x="${M-l}" y="${K-6}" fill="var(--text-muted)" font-size="12.5" text-anchor="end">${r.toFixed(1)}m</text>
</svg>
  `}function generateZoneBarsHtml(t){const{zones:r}=getGarminHrZoneBreakdown(t);return r.map(o=>`
<div style="display:flex; flex-direction:column; gap:2px; margin-bottom:6px;">
<div style="display:flex; justify-content:space-between; font-size:10.5px; line-height:1.2;">
<span style="color:#d4d4d8; font-weight:600;">
<span style="color:${o.color}; font-weight:800;">Z${o.num}</span> ${o.name} <small style="color:var(--text-muted); font-size:9.5px;">(${o.range})</small>
</span>
<span style="color:#fff; font-weight:700; font-family:var(--font-mono); font-variant-numeric:tabular-nums;">
          ${o.durStr} <small style="color:var(--text-muted);">(${o.pct}%)</small>
</span>
</div>
<div style="height:6px; background:rgba(255,255,255,0.06); border-radius:3px; overflow:hidden;">
<div style="height:100%; width:${o.pct}%; background:${o.color}; border-radius:3px; box-shadow:0 0 6px ${o.color}66;"></div>
</div>
</div>
  `).join("")}function generateTeDualGaugesHtml(t){const r=t.aerobicTe??t.aerobic_te,o=t.anaerobicTe??t.anaerobic_te,e=r!=null&&!Number.isNaN(Number(r))?Number(r):0,a=o!=null&&!Number.isNaN(Number(o))?Number(o):0,v=(s,m)=>s>=4.5?{label:"Overreaching",desc:m?"High neuromuscular & PCr fatigue":"Heavy aerobic strain requiring 48h rest",color:"#ef4444"}:s>=3.5?{label:"Highly Improving",desc:m?"Drastically expands glycolytic buffering":"Major stimulus for VO2max expansion",color:"#f59e0b"}:s>=2.5?{label:"Impacting / Building",desc:m?"Improves anaerobic work tolerance":"Stimulates aerobic base & stroke volume",color:"#10b981"}:s>=1.5?{label:"Maintaining Base",desc:m?"Minor anaerobic speed maintenance":"Maintains aerobic fitness & mitochondrial density",color:"#00F0FF"}:{label:"Minor Recovery Stimulus",desc:"Active recovery flush with negligible debt",color:"#38bdf8"},$=v(e,!1),d=v(a,!0);return`
<div style="display:grid; grid-template-columns:1fr 1fr; gap:8px;">
      
<div style="background:rgba(0,0,0,0.3); border:1px solid rgba(255,255,255,0.06); border-radius:8px; padding:8px 10px;">
<div style="display:flex; justify-content:space-between; align-items:baseline; gap:4px;">
<span style="font-size:9.5px; font-weight:800; color:var(--text-muted); text-transform:uppercase; white-space:nowrap; letter-spacing:0.02em;">Aerobic TE</span>
<span style="font-size:15px; font-weight:700; color:${$.color}; font-family:'Space Grotesk',sans-serif; font-variant-numeric:tabular-nums; white-space:nowrap;">${e.toFixed(1)} <small style="font-size:9.5px; color:var(--text-muted); font-weight:500;">/ 5.0</small></span>
</div>
<div style="height:5px; background:rgba(255,255,255,0.08); border-radius:3px; overflow:hidden; margin:5px 0;">
<div style="height:100%; width:${Math.min(100,e/5*100)}%; background:${$.color}; border-radius:3px;"></div>
</div>
<div style="font-size:10.5px; font-weight:700; color:#fff;">${$.label}</div>
<div style="font-size:9.5px; color:var(--text-muted); line-height:1.3; margin-top:2px;">${$.desc}</div>
</div>

      
<div style="background:rgba(0,0,0,0.3); border:1px solid rgba(255,255,255,0.06); border-radius:8px; padding:8px 10px;">
<div style="display:flex; justify-content:space-between; align-items:baseline; gap:4px;">
<span style="font-size:9.5px; font-weight:800; color:var(--text-muted); text-transform:uppercase; white-space:nowrap; letter-spacing:0.02em;">Anaerobic TE</span>
<span style="font-size:15px; font-weight:700; color:${d.color}; font-family:'Space Grotesk',sans-serif; font-variant-numeric:tabular-nums; white-space:nowrap;">${a.toFixed(1)} <small style="font-size:9.5px; color:var(--text-muted); font-weight:500;">/ 5.0</small></span>
</div>
<div style="height:5px; background:rgba(255,255,255,0.08); border-radius:3px; overflow:hidden; margin:5px 0;">
<div style="height:100%; width:${Math.min(100,a/5*100)}%; background:${d.color}; border-radius:3px;"></div>
</div>
<div style="font-size:10.5px; font-weight:700; color:#fff;">${d.label}</div>
<div style="font-size:9.5px; color:var(--text-muted); line-height:1.3; margin-top:2px;">${d.desc}</div>
</div>
</div>
  `}function _parseActivityTimestampMs(t){if(typeof t=="number"&&Number.isFinite(t)&&t>0)return t>1e12?t:t*1e3;if(!t||typeof t!="string")return 0;const r=t.trim();if(!r)return 0;const o=r.includes(" ")&&!r.includes("T")?r.replace(" ","T"):r,e=new Date(o).getTime();return Number.isFinite(e)?e:0}function _formatClockHHMM(t){if(!t||!Number.isFinite(t))return"";const r=new Date(t);return isNaN(r.getTime())?"":`${String(r.getHours()).padStart(2,"0")}:${String(r.getMinutes()).padStart(2,"0")}`}function _coerceSetWeightKg(t){if(typeof t=="number"&&Number.isFinite(t))return t;const r=String(t??"").trim().toLowerCase();if(!r||/^(body(?:weight)?|bw)$/.test(r))return 0;const o=r.replace(/^2\s*[×x]\s*/i,"").replace(/kg$/i,"").trim(),e=parseFloat(o);return Number.isFinite(e)?e:0}const _BARBELL_FULL_BAR_IDS=new Set(["barbell_squat","barbell_bench_press","barbell_rdl","barbell_pendlay_row","barbell_floor_press","barbell_zercher_squat","barbell_z_press","hip_thrust_weighted"]);function _isBarbellExerciseId(t){const r=String(t||"").trim().toLowerCase();return!r||r.startsWith("landmine_")||r.startsWith("kb_")||r.startsWith("db_")?!1:_BARBELL_FULL_BAR_IDS.has(r)}function _resolveEffectiveGarminWeightKg(t,r,o,e=null){return o>0&&t>0&&_isBarbellExerciseId(r)&&(e===null||e>=o)?Math.round((t+o)*10)/10:t}function _parsePulseLogWindowMs(t,r,o){if(!t||typeof t!="string")return{startMs:0,endMs:0};const e=t.trim(),a=e.match(/^(\d{1,2}):(\d{2})$/);if(a&&r&&/^\d{4}-\d{2}-\d{2}$/.test(r)){const[$,d,s]=r.split("-").map(Number);let m=new Date($,d-1,s,Number(a[1]),Number(a[2]),0,0).getTime();return o>0&&o-m>6*3600*1e3&&(m+=24*3600*1e3),{startMs:m,endMs:m+59999}}const v=_parseActivityTimestampMs(e);return v>0?{startMs:v,endMs:v+59999}:{startMs:0,endMs:0}}function _garminCategoryMatchesPulseEx(t,r){const o=String(t||"").toLowerCase(),e=String(r||"").toLowerCase();if(!o||!e)return 0;const a=[{g:/squat|lunge|split_squat|thruster/,p:/squat|lunge/},{g:/bench|chest_press|floor_press|push_up|pushup|dip/,p:/bench|floor_press|pushup|dip|chest/},{g:/deadlift|rdl|good_morning|hip_hinge|swing/,p:/rdl|deadlift|swing|hinge/},{g:/row|pull_up|pullup|chin_up|lat_pull|curl/,p:/row|pullup|chin|curl/},{g:/shoulder_press|overhead_press|military_press|z_press/,p:/press|z_press|ohp/}];let v=-1,$=-1;return a.forEach((d,s)=>{d.g.test(o)&&v===-1&&(v=s),d.p.test(e)&&$===-1&&($=s)}),v===-1||$===-1?0:v===$?1:-1}function decodeGarminStrengthSets(t){const r=t&&Array.isArray(t.exercise_sets)?t.exercise_sets:[];if(!r.length)return null;let e=_parseActivityTimestampMs(t.rawDate||t.date);const a=[],v=[];for(let u=0;u<r.length;u++){const l=r[u];if(!l||typeof l!="object")continue;const B=String(l.set_type||l.setType||"").toUpperCase(),i=Number(l.duration||0),f=Math.round(i);if(B==="REST"){f>0&&v.push(f),e>0&&i>0&&(e+=i*1e3);continue}if(B!=="ACTIVE")continue;const c=_parseActivityTimestampMs(l.start_time||l.startTime),b=c>0?c:e,N=b>0&&i>0?b+i*1e3:b;b>0&&(e=N);const R=Number(l.weight||0),A=R>=1e3?Math.round(R/1e3*10)/10:R>0?Math.round(R*10)/10:0,W=l.reps!==void 0&&l.reps!==null?l.reps:l.repetitionCount,I=W!=null&&W!==""&&!isNaN(Number(W))&&Number(W)>=0?Math.round(Number(W)):null;let O=0;u+1<r.length&&r[u+1]&&String(r[u+1].set_type||r[u+1].setType||"").toUpperCase()==="REST"&&(O=Math.round(Number(r[u+1].duration||0))),a.push({setNum:a.length+1,weightKg:A,weightLabel:A>0?`${A}kg`:"Bodyweight",shortWeightLabel:A>0?`${A}kg`:"BW",durationSec:f,reps:I,exerciseId:l.exercise_id?String(l.exercise_id):"",exerciseName:l.exercise_name?String(l.exercise_name).replace(/_/g," "):"",exerciseCategory:l.exercise_category||l.category?String(l.exercise_category||l.category).replace(/_/g," "):"",role:l.role?String(l.role):"",pulseSetNum:l.pulse_set_num!==void 0&&l.pulse_set_num!==null?Number(l.pulse_set_num):null,pulseWeightKg:l.pulse_weight_kg!==void 0&&l.pulse_weight_kg!==null?Number(l.pulse_weight_kg):null,pulseReps:l.pulse_reps!==void 0&&l.pulse_reps!==null?Number(l.pulse_reps):null,pulseTime:l.pulse_time?String(l.pulse_time):"",garminEffectiveWeightKg:l.garmin_effective_weight_kg!==void 0&&l.garmin_effective_weight_kg!==null?Number(l.garmin_effective_weight_kg):null,garminBarOffsetKg:l.garmin_bar_offset_kg!==void 0&&l.garmin_bar_offset_kg!==null?Number(l.garmin_bar_offset_kg):0,weightMismatch:l.weight_mismatch&&typeof l.weight_mismatch=="object"?l.weight_mismatch:null,restAfterSec:O,startMs:b,endMs:N,startClock:b>0?_formatClockHHMM(b):"",endClock:N>0?_formatClockHHMM(N):""})}if(!a.length)return null;const $=a.filter(u=>u.weightKg>0),d=$.length?Math.max(...$.map(u=>u.weightKg)):0,s=d>0?a.filter(u=>u.weightKg===d).length:0,m=v.length?Math.round(v.reduce((u,l)=>u+l,0)/v.length):0,y=a.reduce((u,l)=>u+l.durationSec,0),M=[];a.forEach(u=>{const l=u.weightKg>0?String(u.weightKg):"BW",B=M[M.length-1];B&&B.key===l?(B.count+=1,B.totalDur+=u.durationSec):M.push({key:l,weightKg:u.weightKg,count:1,totalDur:u.durationSec})});const K=M.map((u,l)=>{if(u.weightKg===0)return`${u.count}\xD7BW (${u.totalDur>=60?`${u.totalDur}s core hold`:`${u.totalDur}s`})`;const B=M[l+1];return B&&B.weightKg>0&&u.count<=2&&u.weightKg<=.78*B.weightKg?`${u.count}\xD7${u.weightKg}kg warm-up`:`${u.count}\xD7${u.weightKg}kg`});return{activeSets:a,activeCount:a.length,peakWeightKg:d,peakWeightCount:s,avgRestSec:m,totalTutSec:y,workingSummary:K.join(" \u2022 ")}}window.decodeGarminStrengthSets=decodeGarminStrengthSets;function alignGarminSetsWithPulse(t,r,o={}){const e=decodeGarminStrengthSets(t);if(!e||!e.activeSets.length||!r||!r.details||typeof r.details!="object")return null;const a=typeof isGarminBarbellPlateOnlyEnabled=="function"&&isGarminBarbellPlateOnlyEnabled()?20:0,v=o&&typeof o.barbellPlateOnlyOffsetKg=="number"&&Number.isFinite(o.barbellPlateOnlyOffsetKg)?o.barbellPlateOnlyOffsetKg:a,$=typeof getAllExercises=="function"?getAllExercises():[],d=String(t.rawDate||t.date||r.date||"").match(/\d{4}-\d{2}-\d{2}/),s=d?d[0]:"",m=[],y={};Object.entries(r.details).forEach(([n,g])=>{if(!g||!g.logged)return;const p=String(g.exercise_id||String(n||"").replace(/_(?:wu)?\d+$/,"")||"exercise");if(!y[p]){const de=$.find(J=>J.id===p),pe=de?de.name:p.replace(/_/g," ").replace(/\b\w/g,J=>J.toUpperCase());y[p]={exId:p,exName:pe,items:[]},m.push(p)}const k=String(n).match(/_wu(\d+)$/),E=!!g.explicit_warmup||!!k,w=String(n).match(/_(\d+)$/),U=Number(g.warmup_num||(k?k[1]:y[p].items.length+1)),ne=E?0:Number(g.set_num||(w?w[1]:y[p].items.length+1)),ie=E?U:1e3+ne;y[p].items.push({key:n,raw:g,setNum:ne,isExplicitWarmup:E,sortKey:ie})});const M=[];let K=0;if(m.forEach(n=>{const g=y[n];g.items.sort((p,k)=>p.sortKey-k.sortKey),g.items.forEach(p=>{const k=p.raw,E=_parsePulseLogWindowMs(k.time,s,K);E.startMs>0&&(K=E.startMs);const w=_coerceSetWeightKg(k.weight),U=k.reps!==void 0&&k.reps!==null&&!isNaN(Number(k.reps))?Math.round(Number(k.reps)):0;M.push({idx:M.length,key:p.key,exerciseId:n,exerciseName:g.exName,setNum:p.setNum,isExplicitWarmup:p.isExplicitWarmup,weightKg:w,weightLabel:w>0?`${w}kg`:"BW",reps:U,timeStr:k.time||"",logMinStartMs:E.startMs,logMinEndMs:E.endMs,isWarmupFlag:!!(k.is_warmup||k.status==="warmup")})})}),!M.length)return null;const u=e.activeSets,l=u.length,B=M.length;function i(n,g){let p=0;if(n.endMs>0&&g.logMinStartMs>0){let w=0;n.endMs<g.logMinStartMs?w=g.logMinStartMs-n.endMs:n.endMs>g.logMinEndMs&&(w=n.endMs-g.logMinEndMs);const U=w/1e3;if(U>900)return-1/0;U<=15?p+=55:U<=45?p+=48:U<=90?p+=38:U<=180?p+=24:U<=360?p+=10:p+=-5-(U-360)/30,n.startMs>0&&g.logMinEndMs<n.startMs-3e4&&(p-=6)}else p+=20;const k=_resolveEffectiveGarminWeightKg(n.weightKg,g.exerciseId,v,g.weightKg);if(k===0&&g.weightKg===0)p+=30;else if(k>0&&g.weightKg>0){const w=Math.abs(k-g.weightKg),U=Math.min(k,g.weightKg)/Math.max(k,g.weightKg);w<=.5?p+=40:w<=2.5?p+=26:U>=.85?p+=14:U>=.65?p+=2:p-=28}else p-=15;if(n.reps!==null&&g.reps>0){const w=Math.abs(n.reps-g.reps);w===0?p+=20:w===1?p+=12:w===2?p+=5:w>=5&&(p-=6)}const E=_garminCategoryMatchesPulseEx(`${n.exerciseCategory} ${n.exerciseName}`,g.exerciseId);return E>0?p+=12:E<0&&(p-=8),p}const f=-18,c=Array.from({length:l+1},()=>new Array(B+1).fill(0)),b=Array.from({length:l+1},()=>new Array(B+1).fill(0));for(let n=1;n<=l;n++)c[n][0]=0,b[n][0]=1;for(let n=1;n<=B;n++)c[0][n]=c[0][n-1]+f,b[0][n]=2;for(let n=1;n<=l;n++)for(let g=1;g<=B;g++){const p=c[n-1][g],k=c[n][g-1]+f,E=i(u[n-1],M[g-1]),w=E>0?c[n-1][g-1]+E:-1/0;w>=p&&w>=k?(c[n][g]=w,b[n][g]=3):p>=k?(c[n][g]=p,b[n][g]=1):(c[n][g]=k,b[n][g]=2)}const N=new Array(l).fill(null),R=[];let A=l,W=B;for(;A>0||W>0;){const n=b[A][W];A>0&&W>0&&n===3?(N[A-1]=M[W-1],A--,W--):A>0&&(W===0||n===1)?A--:(R.unshift(M[W-1]),W--)}const I={},O=[];m.forEach(n=>{const g={exerciseId:n,exerciseName:y[n].exName,warmupSets:[],workingSets:[],extraSets:[],firstMatchedIdx:1/0,lastMatchedIdx:-1,workingWeightKg:0,firstPulseIsWarmup:y[n].items[0]?!!(y[n].items[0].raw.is_warmup||y[n].items[0].raw.status==="warmup"):!1};I[n]=g,O.push(g)});const z=u.map((n,g)=>{const p=N[g];if(!p)return{...n,garminIdx:g,role:"unmatched",pulseSet:null,weightMismatch:null,repDelta:null};const k=_resolveEffectiveGarminWeightKg(n.weightKg,p.exerciseId,v,p.weightKg),E=k!==n.weightKg?v:0,w=k>0?`${k}kg`:n.weightLabel,U=k>0?`${k}kg`:n.shortWeightLabel,ne=k>0&&p.weightKg>0&&Math.abs(k-p.weightKg)>2.5?{garminKg:k,rawPlatesKg:n.weightKg,barOffsetKg:E,pulseKg:p.weightKg}:null,ie=n.reps!==null&&p.reps>0?n.reps-p.reps:null,de=p.isExplicitWarmup?"warmup":"working",pe={...n,weightKg:k,weightLabel:w,shortWeightLabel:U,rawWatchWeightKg:n.weightKg,barOffsetKg:E,garminIdx:g,role:de,exerciseId:p.exerciseId,exerciseName:p.exerciseName,pulseSet:p,weightMismatch:ne,repDelta:ie},J=I[p.exerciseId];return J&&(p.isExplicitWarmup?J.warmupSets.push(pe):(J.workingSets.push(pe),g<J.firstMatchedIdx&&(J.firstMatchedIdx=g),g>J.lastMatchedIdx&&(J.lastMatchedIdx=g))),pe});O.forEach(n=>{const g=n.workingSets.map(p=>p.weightKg).filter(p=>p>0);if(g.length>0){const p=[...g].sort((k,E)=>k-E);n.workingWeightKg=p[Math.floor(p.length/2)]}else n.workingSets.length>0&&(n.workingWeightKg=n.workingSets[0].pulseSet.weightKg)});const q=[];z.forEach((n,g)=>{if(n.pulseSet)return;const p=O.find(E=>E.workingSets.length>0&&g>E.firstMatchedIdx&&g<E.lastMatchedIdx&&(E.workingWeightKg===0||Math.abs(_resolveEffectiveGarminWeightKg(n.weightKg,E.exerciseId,v,E.workingWeightKg)-E.workingWeightKg)<=2.5));if(p){const E=_resolveEffectiveGarminWeightKg(n.weightKg,p.exerciseId,v,p.workingWeightKg);E!==n.weightKg&&(n.rawWatchWeightKg=n.weightKg,n.barOffsetKg=v,n.weightKg=E,n.weightLabel=`${E}kg`,n.shortWeightLabel=`${E}kg`),n.role="extra_set",n.exerciseId=p.exerciseId,n.exerciseName=p.exerciseName,p.extraSets.push(n);return}const k=O.filter(E=>E.workingSets.length>0&&E.firstMatchedIdx>g).sort((E,w)=>E.firstMatchedIdx-w.firstMatchedIdx)[0];if(k){const E=z.slice(g+1,k.firstMatchedIdx).some(ne=>!!ne.pulseSet),w=_resolveEffectiveGarminWeightKg(n.weightKg,k.exerciseId,v,k.workingWeightKg),U=n.weightKg>0&&k.workingWeightKg>0&&w<=.78*k.workingWeightKg||n.weightKg===0&&k.workingWeightKg>0;if(!E&&U){w!==n.weightKg&&(n.rawWatchWeightKg=n.weightKg,n.barOffsetKg=v,n.weightKg=w,n.weightLabel=`${w}kg`,n.shortWeightLabel=`${w}kg`),n.role="warmup",n.exerciseId=k.exerciseId,n.exerciseName=k.exerciseName,k.warmupSets.push(n);return}}n.role="unmatched",q.push(n)});const G=O.filter(n=>n.warmupSets.length>0||n.workingSets.length>0||n.extraSets.length>0),Q=G.map(n=>{const g=n.warmupSets.length,k=n.workingSets.concat(n.extraSets).length,E=n.workingWeightKg>0?`${n.workingWeightKg}kg`:"BW",w=n.workingSets.map(ie=>ie.pulseSet&&ie.pulseSet.reps>0?ie.pulseSet.reps:null).filter(ie=>ie!==null),U=w.length?` (${w.join(",")}r)`:"",ne=[];return g>0&&ne.push(`${g} WU`),k>0&&ne.push(`${k}\xD7${E}${U}`),`${n.exerciseName}: ${ne.join(" + ")}`});z.forEach(n=>{n.pulseSet&&(n.exerciseId=n.pulseSet.exerciseId,n.exerciseName=n.pulseSet.exerciseName)});const C=z.filter(n=>n.role==="working").length,L=z.filter(n=>n.role==="warmup").length,P=z.filter(n=>n.role==="extra_set").length,j=z.some(n=>n.reps!==null),te=z.reduce((n,g)=>n+(g.reps||0),0),H=Number(t.total_reps||0)>0?Number(t.total_reps):j?te:null,V=M.reduce((n,g)=>n+(g.reps||0),0),X=H!==null&&H>V&&L+P+q.length>0?H-V:0;return{decoded:e,annotatedSets:z,exerciseGroups:G,unmatchedSets:q,unmatchedPulse:R,matchedCount:C,warmupCount:L,extraCount:P,hasPerSetGarminReps:j,garminTotalReps:H,pulseTotalReps:V,inferredWarmupReps:X,matchedSummary:Q.join(" \u2022 ")}}window.alignGarminSetsWithPulse=alignGarminSetsWithPulse;function _buildAlignedFromBackendEnrichedSets(t,r){if(!r||!Array.isArray(r.activeSets)||!r.activeSets.length||!r.activeSets.some(i=>i.exerciseId&&i.role))return null;const e={},a=[],v=[],$=[];r.activeSets.forEach((i,f)=>{const c=i.exerciseId||"",b=i.exerciseName||(c?c.replace(/_/g," ").replace(/\b\w/g,q=>q.toUpperCase()):""),N=i.role||(c?"working":"unmatched");let R=null,A=null;if(N==="working"&&c){const q=i.pulseReps!==null?i.pulseReps:i.reps!==null?i.reps:0;R={exerciseId:c,exerciseName:b,setNum:i.pulseSetNum||1,weightKg:i.pulseWeightKg!==null?i.pulseWeightKg:i.weightKg,reps:q,timeStr:i.pulseTime||""},i.reps!==null&&q>0&&(A=i.reps-q)}const W=i.weightMismatch?{garminKg:i.weightMismatch.garminKg??i.weightMismatch.garmin_kg,pulseKg:i.weightMismatch.pulseKg??i.weightMismatch.pulse_kg,barOffsetKg:Number(i.weightMismatch.barOffsetKg??i.weightMismatch.bar_offset_kg??0)||0,rawPlatesKg:i.weightMismatch.rawPlatesKg??i.weightMismatch.garmin_raw_plates_kg??null}:null,I=i.garminEffectiveWeightKg!==null&&i.garminEffectiveWeightKg>0?i.garminEffectiveWeightKg:W&&W.garminKg>0?W.garminKg:i.weightKg,O=Number(i.barOffsetKg||i.garminBarOffsetKg||W&&W.barOffsetKg||0)||0,z={...i,weightKg:I,weightLabel:I>0?`${I}kg`:i.weightLabel,shortWeightLabel:I>0?`${I}kg`:i.shortWeightLabel,rawWatchWeightKg:i.weightKg,barOffsetKg:O,garminIdx:f,role:N,exerciseId:c,exerciseName:b,pulseSet:R,repDelta:A,weightMismatch:W};$.push(z),c&&(N==="warmup"||N==="working"||N==="extra_set")?(e[c]||(e[c]={exerciseId:c,exerciseName:b,warmupSets:[],workingSets:[],extraSets:[],workingWeightKg:0},a.push(e[c])),N==="warmup"?e[c].warmupSets.push(z):N==="extra_set"?e[c].extraSets.push(z):e[c].workingSets.push(z)):v.push(z)});const d=a.map(i=>{const f=i.workingSets.map(I=>I.weightKg).filter(I=>I>0).sort((I,O)=>I-O);i.workingWeightKg=f.length?f[Math.floor(f.length/2)]:i.workingSets[0]?.pulseSet?.weightKg||0;const c=i.warmupSets.length,b=i.workingSets.length+i.extraSets.length,N=i.workingWeightKg>0?`${i.workingWeightKg}kg`:"BW",R=i.workingSets.map(I=>I.pulseSet&&I.pulseSet.reps>0?I.pulseSet.reps:null).filter(I=>I!==null),A=R.length?` (${R.join(",")}r)`:"",W=[];return c>0&&W.push(`${c} WU`),b>0&&W.push(`${b}\xD7${N}${A}`),`${i.exerciseName}: ${W.join(" + ")}`}),s=$.filter(i=>i.role==="working").length,m=$.filter(i=>i.role==="warmup").length,y=$.filter(i=>i.role==="extra_set").length,M=$.some(i=>i.reps!==null),K=$.reduce((i,f)=>i+(f.reps||0),0),u=Number(t.total_reps||0)>0?Number(t.total_reps):M?K:null,l=$.reduce((i,f)=>i+(f.pulseSet&&f.pulseSet.reps||0),0),B=u!==null&&u>l&&m+y+v.length>0?u-l:0;return{decoded:r,annotatedSets:$,exerciseGroups:a,unmatchedSets:v,unmatchedPulse:[],matchedCount:s,warmupCount:m,extraCount:y,hasPerSetGarminReps:M,garminTotalReps:u,pulseTotalReps:l,inferredWarmupReps:B,matchedSummary:t.matched_exercises_summary||d.join(" \u2022 ")}}function _isEmptyGhostSessionEntry(t){return!(!t||typeof t!="object"||t.conditioningDrill&&typeof t.conditioningDrill=="object"||Number(t.setsLogged||0)>0||t.details&&typeof t.details=="object"&&Object.values(t.details).some(o=>o&&typeof o=="object"&&o.logged!==!1))}function groupBackToBackActivities(t,r=null){const o=Array.isArray(t)?t.filter(Boolean):[];if(o.length<=1)return o.map(d=>({...d}));const e=o.map((d,s)=>{const m=_parseActivityTimestampMs(d.rawDate||d.date),y=Number(d.durationMin??d.duration_min??0)||0,M=m>0&&y>0?m+y*6e4:m,u=`${d.name||""} ${d.activity_type_key||""}`.toLowerCase().includes("strength"),l=!!(r&&typeof r.get=="function"&&d.id!=null&&r.get(String(d.id)));return{act:d,idx:s,startMs:m,endMs:M,durMin:y,isStrength:u,hasMatch:l}}),a=new Map,v=new Set;e.forEach(d=>{if(!(d.durMin>0&&d.durMin<=15)||d.isStrength||d.hasMatch||!(d.startMs>0))return;const s=e.filter(m=>{if(m.idx===d.idx||m.startMs<=d.startMs||m.durMin<=d.durMin)return!1;const y=(m.startMs-d.endMs)/6e4;return y>=-3&&y<=15}).sort((m,y)=>m.startMs-y.startMs);if(s.length>0){const m=s[0];a.has(m.idx)||a.set(m.idx,[]),a.get(m.idx).push(d.act),v.add(d.idx)}});const $=[];return e.forEach(d=>{if(v.has(d.idx))return;const s={...d.act};if(a.has(d.idx)){const m=a.get(d.idx).slice().sort((y,M)=>_parseActivityTimestampMs(y.rawDate||y.date)-_parseActivityTimestampMs(M.rawDate||M.date));s._pairedWarmups=m}$.push(s)}),$}function renderHistoryList(){const t=document.getElementById("trainViewHistory");if(!t)return;const r=typeof recentActivitiesData<"u"&&Array.isArray(recentActivitiesData)?recentActivitiesData:window.BAKED_LIVE_STATE&&window.BAKED_LIVE_STATE.garmin&&Array.isArray(window.BAKED_LIVE_STATE.garmin.recent_activities)?window.BAKED_LIVE_STATE.garmin.recent_activities:[],o=document.getElementById("btnTrainHistory");o&&(o.innerText=`History (${r.length})`);const e=typeof escapeHtml=="function"?escapeHtml:(s=>String(s??"").replace(/[&<>"']/g,m=>({"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;","'":"&#39;"})[m]));t.innerHTML="";const v=(typeof window<"u"&&window.BAKED_LIVE_STATE&&Array.isArray(window.BAKED_LIVE_STATE.session_history)?window.BAKED_LIVE_STATE.session_history:[]).filter(_isEmptyGhostSessionEntry).length;if(v>0){const s=document.createElement("div");s.style.cssText="margin-bottom:8px; padding:8px 10px; border-radius:10px; background:rgba(245,158,11,0.1); border:1px solid rgba(245,158,11,0.35); display:flex; justify-content:space-between; align-items:center; gap:8px; flex-wrap:wrap;",s.innerHTML=`<span style="font-size:11px; font-weight:700; color:#fde68a;">\u{1F9F9} ${v} empty 0-set session draft${v===1?"":"s"} found</span><button type="button" onclick="pruneEmptyGhostSessions()" style="padding:4px 9px; font-size:10.5px; font-weight:800; border-radius:6px; border:1px solid rgba(245,158,11,0.5); background:rgba(245,158,11,0.2); color:#fde68a; cursor:pointer;">Clean Up</button>`,t.appendChild(s)}const $=typeof buildGarminPulseMatchMap=="function"?buildGarminPulseMatchMap(r):null;groupBackToBackActivities(r,$).forEach(s=>{const m=typeof formatActivityDisplay=="function"?formatActivityDisplay(s):{isToday:!1,displayDate:s.date||""},y=m.isToday,M=m.displayDate,K=typeof getEgmWorkoutBreakdown=="function"?getEgmWorkoutBreakdown(s,y):{recoveryPill:"",primaryTakeaway:"",achievements:[],stressors:[],recoveryProtocol:[]},u=getGarminHrZoneBreakdown(s),l=Array.isArray(s.hr_samples)&&s.hr_samples.length>=5,B=l?"OPTICAL SENSOR STREAM (GARMIN)":"OPTICAL SENSOR MODEL",i=$?$.get(String(s.id))||null:typeof getMatchedPulseSessionForGarmin=="function"?getMatchedPulseSessionForGarmin(s,r):null,f=decodeGarminStrengthSets(s),c=f&&i?alignGarminSetsWithPulse(s,i):f?_buildAlignedFromBackendEnrichedSets(s,f):null,b=i?String(i.id||i.client_event_id||""):"",N=i?String(i.dateStr||String(i.date||"").slice(0,10)):"";let R="",A=[];if(i){let F=i.title||"";F||(i.preset==="gym"?F="Option A: Heavy Barbell Strength & Hinge":i.preset==="combat"?F="Option B: Hybrid Work Capacity Circuit":F="Pulse Strength Session");const ee=[s.total_sets?`${s.total_sets} Garmin Sets`:i.setsLogged?`${i.setsLogged} Sets Logged`:"",s.avgHr?`${s.avgHr} bpm HR`:"",s.calories?`${s.calories} kcal`:""].filter(Boolean).join(" \u2022 ");let oe="";if(i.details&&typeof i.details=="object"){const Y={},re=[],ce=typeof getAllExercises=="function"?getAllExercises():[];Object.entries(i.details).forEach(([_,S])=>{if(!S||!S.logged)return;const D=S.exercise_id||String(_||"").replace(/_(?:wu)?\d+$/,"")||"exercise";if(!Y[D]){const be=ce.find(xe=>xe.id===D);Y[D]={exId:D,name:be?be.name:D.replace(/_/g," ").replace(/\b\w/g,xe=>xe.toUpperCase()),sets:[],plainSets:[]},re.push(D)}const x=String(_).match(/_wu(\d+)$/),Z=!!S.explicit_warmup||!!x,T=String(_).match(/_(\d+)$/),se=Number(S.warmup_num||(x?x[1]:Y[D].sets.length+1)),ae=Z?0:Number(S.set_num||(T?T[1]:Y[D].sets.length+1)),le=Z?se:1e3+ae,ge=S.weight==="Bodyweight"||S.weight==="Body"||S.weight===0||S.weight==="0",ue=ge?0:Number(String(S.weight??"").replace(/^2\s*[×x]\s*/i,"").replace(/kg$/i,"")),fe=!ge&&S.weight!==void 0&&S.weight!==null&&S.weight!==""?`${S.weight}kg`:ge?"BW":"",me=Number(S.reps||0),ye=`${me}r`,he=fe?`${fe} \xD7 ${ye}`:ye;Y[D].sets.push({detailKey:_,sortKey:le,isExplicitWu:Z,wNum:Number.isFinite(ue)?ue:0,rNum:Number.isFinite(me)?me:0,labelStr:he}),Y[D].plainSets.push(Z?`WU ${he}`:he)});const h=re.map(_=>Y[_]);A=h.map(_=>`${e(_.name)} (${e(_.plainSets.join(", "))})`),h.length>0&&(oe=`
<div style="margin-top:6px; display:grid; grid-template-columns:repeat(auto-fit, minmax(180px, 1fr)); gap:4px; font-size:10.5px;">
              ${h.map(_=>{_.sets.sort((T,se)=>T.sortKey-se.sortKey);const S=c&&Array.isArray(c.exerciseGroups)?c.exerciseGroups.find(T=>T.exerciseId===_.exId):null,D={};S&&Array.isArray(S.workingSets)&&S.workingSets.forEach(T=>{T.weightMismatch&&T.pulseSet&&T.pulseSet.key&&(D[T.pulseSet.key]=T.weightMismatch.garminKg)});const x=S&&Array.isArray(S.warmupSets)?S.warmupSets.filter(T=>!T.pulseSet).map(T=>{const se=T.weightKg>0?`${T.weightKg}kg`:"BW",ae=T.reps!==null?` \xD7 ${T.reps}r`:"";return`<span title="Warm-up recorded on Garmin watch" style="display:inline-flex; align-items:center; gap:2px; font-size:9.5px; font-family:var(--font-mono); font-weight:700; padding:1px 5px; border-radius:4px; background:rgba(245,158,11,0.16); border:1px solid rgba(245,158,11,0.45); color:#fbbf24;">\u{1F525} WU ${e(se)}${e(ae)} \u231A</span>`}).join(""):"",Z=_.sets.map(T=>{const se=D[T.detailKey]!==void 0?String(D[T.detailKey]):"",ae=se!=="",le=T.isExplicitWu?"background:rgba(245,158,11,0.16); border:1px solid rgba(245,158,11,0.45); color:#fbbf24;":ae?"background:rgba(245,158,11,0.14); border:1px solid rgba(245,158,11,0.55); color:#fde68a;":"background:rgba(0,229,255,0.08); border:1px solid rgba(0,229,255,0.22); color:var(--cyan);",ge=T.isExplicitWu?"\u{1F525} WU ":"";return`<button type="button" data-sess-id="${e(b)}" data-sess-date="${e(N)}" data-detail-key="${e(T.detailKey)}" data-ex-name="${e(_.name)}" data-weight="${e(T.wNum)}" data-reps="${e(T.rNum)}" data-watch-weight="${e(se)}" onclick="openEditHistorySetModal(this.dataset.sessId, this.dataset.sessDate, this.dataset.detailKey, this.dataset.exName, Number(this.dataset.weight), Number(this.dataset.reps), this.dataset.watchWeight)" title="Tap to edit weight or reps" style="cursor:pointer; font-family:var(--font-mono); font-size:10px; font-weight:700; padding:1px 5px; border-radius:4px; ${le}">${ge}${e(T.labelStr)} \u270E</button>`}).join("");return`
<div style="background:rgba(255,255,255,0.03); border:1px solid rgba(255,255,255,0.06); border-radius:6px; padding:5px 7px;">
<div style="font-weight:700; color:#fff; margin-bottom:4px;">${e(_.name)}</div>
<div style="display:flex; flex-wrap:wrap; gap:4px; align-items:center;">${x}${Z}</div>
</div>
              `}).join("")}
</div>
          `)}else if(i.conditioningDrill){const Y=i.conditioningDrill,re=Y.totalSeconds?`${Math.round(Y.totalSeconds/60)}m`:"";oe=`
<div style="margin-top:6px; font-size:10.5px; background:rgba(255,255,255,0.03); border:1px solid rgba(255,255,255,0.06); border-radius:6px; padding:4px 8px;">
<span style="font-weight:700; color:#fff;">${e(Y.name||"Conditioning")}:</span>
<span style="color:var(--cyan); font-family:var(--font-mono); font-size:10px; margin-left:4px;">${e(String(Y.format||"interval").toUpperCase())} \u2022 ${Y.roundsCompleted||Y.rounds||1} rounds ${re?`(${re})`:""}</span>
</div>
        `}R=`
<div style="margin:6px 0 8px; padding:8px 10px; background:rgba(16,185,129,0.08); border:1px solid rgba(16,185,129,0.3); border-radius:8px;">
<div style="display:flex; justify-content:space-between; align-items:center; flex-wrap:wrap; gap:4px;">
<div style="display:flex; align-items:center; gap:6px;">
<span style="font-size:9.5px; font-weight:800; background:rgba(16,185,129,0.22); border:1px solid #10b981; color:#10b981; padding:2px 6px; border-radius:4px; letter-spacing:0.04em;">\u{1F517} MATCHED WITH PULSE</span>
<span style="font-size:11.5px; font-weight:800; color:#fff;">${e(F)}</span>
</div>
            <div style="display:flex; align-items:center; gap:6px; flex-wrap:wrap;">
              ${ee?`<span style="font-size:10px; color:var(--text-muted); font-family:var(--font-mono);">${e(ee)}</span>`:""}
              <button type="button" class="header-pill-btn" data-act-id="${e(s.id)}" onclick="unlinkGarminPulseMatch(this.dataset.actId)" title="Unlink Pulse session from this Garmin recording" style="padding:1px 6px; font-size:9.5px; background:rgba(255,255,255,0.06); border:1px solid rgba(255,255,255,0.14); color:var(--text-secondary); cursor:pointer;">\u2715 Unlink</button>
            </div>
</div>
          ${oe}
</div>
      `}let W="";if(f){const F=f.avgRestSec>0?` \u2022 Avg Rest ${f.avgRestSec}s`:"";let ee="",oe=f.workingSummary,Y="";if(c){const re=[`${c.matchedCount} Matched`];c.warmupCount>0&&re.push(`${c.warmupCount} Warm-up${c.warmupCount===1?"":"s"}`),c.extraCount>0&&re.push(`${c.extraCount} Extra`),ee=`${f.activeCount} Active Sets \u2022 ${re.join(" + ")}${F}`,oe=c.matchedSummary||f.workingSummary;const ce=(x,Z="")=>{const T=x.startClock&&x.endClock?`${x.startClock}\u2013${x.endClock}`:"",se=x.restAfterSec>0?` \u2022 ${x.restAfterSec}s Rest`:"",ae=x.exerciseName||Z||x.pulseSet&&x.pulseSet.exerciseName||"";if(x.role==="warmup")return`
<div style="background:rgba(245,158,11,0.08); border:1px solid rgba(245,158,11,0.32); border-radius:6px; padding:5px 7px; font-size:10px; font-family:var(--font-mono);">
<div style="display:flex; justify-content:space-between; align-items:center; gap:4px; flex-wrap:wrap;">
<strong style="color:#fbbf24;">\u{1F525} ${ae?`${e(ae)} \u2022 `:""}WARM-UP (G${x.setNum}): ${x.weightKg===0?"BW":e(x.weightLabel)}</strong>
${x.reps!==null?`<span style="color:#fbbf24; font-weight:700;">\u231A ${e(x.reps)}r</span>`:'<span style="color:#fbbf24; font-weight:700;">Unlogged</span>'}
</div>
<div style="color:var(--text-muted); margin-top:2px;">
${T?`${e(T)} \u2022 `:""}${x.durationSec}s TUT${se}
</div>
</div>`;if(x.pulseSet){const le=x.pulseSet,ge=x.reps!==null?x.repDelta===0?`<span style="color:#10b981; font-weight:700;">\u231A ${e(x.reps)}r \u2713</span>`:`<span style="color:#fbbf24; font-weight:700;">\u231A ${e(x.reps)}r vs \u{1F4F1} ${e(le.reps)}r</span>`:"",ue=x.weightMismatch?`<div style="margin-top:3px; display:flex; align-items:center; justify-content:space-between; gap:6px; flex-wrap:wrap; color:#fbbf24; font-weight:700;">
<span>\u26A0\uFE0F Watch ${e(x.weightMismatch.garminKg)}kg${x.barOffsetKg>0?" (incl. +20kg bar)":""} vs App ${e(x.weightMismatch.pulseKg)}kg</span>
${i&&le.key?`<button type="button" data-sess-id="${e(b)}" data-sess-date="${e(N)}" data-detail-key="${e(le.key)}" data-watch-wt="${e(x.weightMismatch.garminKg)}" data-reps="${e(le.reps)}" onclick="quickApplyWatchWeightToPulseSet(this.dataset.sessId, this.dataset.sessDate, this.dataset.detailKey, Number(this.dataset.watchWt), Number(this.dataset.reps))" style="cursor:pointer; font-family:var(--font-mono); font-size:9.5px; font-weight:800; padding:2px 6px; border-radius:4px; background:rgba(245,158,11,0.22); border:1px solid rgba(245,158,11,0.55); color:#fde68a;">\u26A1 Use Watch ${e(x.weightMismatch.garminKg)}kg</button>`:""}
</div>`:"",fe=x.barOffsetKg>0&&!x.weightMismatch?'<span title="Garmin plate weight + 20kg barbell offset" style="color:var(--cyan); font-size:9px; font-weight:700;">(+20kg bar)</span>':"";return`
<div style="background:rgba(16,185,129,0.06); border:1px solid rgba(16,185,129,0.24); border-radius:6px; padding:5px 7px; font-size:10px; font-family:var(--font-mono);">
<div style="display:flex; justify-content:space-between; align-items:center; gap:4px; flex-wrap:wrap;">
<strong style="color:#fff;">${ae?`${e(ae)} \u2022 `:""}Set ${e(le.setNum)} (G${x.setNum}): ${x.weightKg===0?"BW":e(x.weightLabel)} \xD7 ${e(le.reps)}r ${fe}</strong>
${ge}
</div>
<div style="color:var(--text-muted); margin-top:2px;">
${T?`${e(T)} \u2022 `:""}${x.durationSec}s TUT${se}${le.timeStr?` \u2022 \u{1F4F1} ${e(le.timeStr)}`:""}
</div>
${ue}
</div>`}return`
<div style="background:rgba(255,255,255,0.03); border:1px solid rgba(255,255,255,0.1); border-radius:6px; padding:5px 7px; font-size:10px; font-family:var(--font-mono);">
<div style="display:flex; justify-content:space-between; align-items:center; gap:4px;">
<strong style="color:#cbd5e1;">${ae?`${e(ae)} \u2022 `:""}${x.role==="extra_set"?"Extra Set":"Unmatched"} (G${x.setNum}): ${x.weightKg===0?"BW Hold":e(x.weightLabel)}</strong>
${x.reps!==null?`<span style="color:var(--primary); font-weight:700;">\u231A ${e(x.reps)}r</span>`:""}
</div>
<div style="color:var(--text-muted); margin-top:2px;">
${T?`${e(T)} \u2022 `:""}${x.durationSec}s TUT${se}
</div>
</div>`},h=c.exerciseGroups.map(x=>{const Z=[...x.warmupSets,...x.workingSets,...x.extraSets].sort((T,se)=>T.garminIdx-se.garminIdx);return`
<div style="margin-bottom:8px;">
<div style="font-size:10.5px; font-weight:800; color:#e2e8f0; margin-bottom:4px; display:flex; justify-content:space-between; align-items:center;">
<span>\u{1F3CB}\uFE0F ${e(x.exerciseName)}</span>
<span style="font-size:9.5px; color:var(--text-muted); font-family:var(--font-mono);">${x.warmupSets.length>0?`${x.warmupSets.length} WU + `:""}${x.workingSets.length+x.extraSets.length} working</span>
</div>
<div style="display:grid; grid-template-columns:repeat(auto-fit, minmax(185px, 1fr)); gap:5px;">
${Z.map(T=>ce(T,x.exerciseName)).join("")}
</div>
</div>`}).join(""),_=c.unmatchedSets.length>0?`
<div style="margin-bottom:6px;">
<div style="font-size:10px; font-weight:800; color:var(--text-muted); margin-bottom:4px;">Other Watch Sets</div>
<div style="display:grid; grid-template-columns:repeat(auto-fit, minmax(185px, 1fr)); gap:5px;">
${c.unmatchedSets.map(ce).join("")}
</div>
</div>`:"",S=[];c.garminTotalReps!==null&&S.push(`\u231A ${c.garminTotalReps} Garmin reps`),S.push(`\u{1F4F1} ${c.pulseTotalReps} Pulse reps`),c.inferredWarmupReps>0&&S.push(`\u{1F525} ~${c.inferredWarmupReps} warm-up/unlogged reps`);const D=`
<div style="margin-top:6px; padding:6px 8px; background:rgba(16,185,129,0.08); border:1px solid rgba(16,185,129,0.25); border-radius:6px; font-size:10.5px; color:#d1fae5; font-family:var(--font-mono);">
<strong style="color:#10b981;">\u{1F517} Rep Reconciliation:</strong> ${e(S.join(" \u2022 "))}
</div>`;Y=`${h}${_}${D}`}else{const re=f.peakWeightKg>0?`Peak Load ${f.peakWeightKg}kg (${f.peakWeightCount} working ${f.peakWeightCount===1?"set":"sets"})`:"Bodyweight / Core";ee=`${f.activeCount} Active Sets \u2022 ${re}${F}`;const ce=A.length>0?`<div style="margin-top:6px; padding:6px 8px; background:rgba(16,185,129,0.08); border:1px solid rgba(16,185,129,0.25); border-radius:6px; font-size:10.5px; color:#d1fae5;">
<strong style="color:#10b981;">\u{1F517} Pulse Rep Cross-Reference:</strong> ${A.join(" \u2022 ")}
</div>`:"";Y=`
<div style="display:grid; grid-template-columns:repeat(auto-fit, minmax(175px, 1fr)); gap:5px;">
                ${f.activeSets.map(h=>`
<div style="background:rgba(255,255,255,0.03); border:1px solid rgba(255,255,255,0.06); border-radius:6px; padding:5px 7px; font-size:10px; font-family:var(--font-mono);">
<div style="display:flex; justify-content:space-between; align-items:center;">
<strong style="color:#fff;">Set ${h.setNum}: ${h.weightKg===0?"BW Hold":e(h.weightLabel)}</strong>
                      ${h.reps!==null?`<span style="color:var(--primary); font-weight:700;">${e(h.reps)} reps</span>`:""}
</div>
<div style="color:var(--text-muted); margin-top:2px;">
                      ${h.startClock?`${e(h.startClock)} \u2022 `:""}${h.durationSec}s TUT${h.restAfterSec>0?` \u2022 ${h.restAfterSec}s Rest`:""}
</div>
</div>
                `).join("")}
</div>
              ${ce}`}W=`
<div style="margin:6px 0 8px; background:rgba(0,229,255,0.06); border:1px solid rgba(0,229,255,0.24); border-radius:9px; padding:8px 10px;">
          
<div style="font-size:10.5px; font-weight:800; color:var(--cyan); letter-spacing:0.02em;">
            \u231A GARMIN F\u0112NIX 8 SET TELEMETRY: <span style="color:#fff;">${e(ee)}</span>
</div>
<div style="font-size:10px; color:var(--text-muted); margin-top:3px; font-family:var(--font-mono);">
            ${e(oe)}
</div>
          
<details style="margin-top:6px; background:rgba(0,0,0,0.28); border:1px solid rgba(255,255,255,0.07); border-radius:7px; overflow:hidden;">
<summary style="font-size:10.5px; font-weight:700; color:var(--text-secondary); padding:6px 9px; cursor:pointer; list-style:none; display:flex; justify-content:space-between; align-items:center;">
<span>\u{1F52C} View All ${f.activeCount} Garmin Watch Sets &amp; Rest Intervals (${f.totalTutSec}s TUT)</span>
<span style="color:var(--text-muted);">\u25BE</span>
</summary>
<div style="padding:8px 9px; border-top:1px solid rgba(255,255,255,0.06);">
              ${Y}
</div>
</details>
</div>
      `}const I=s.subTitle||s.sub_title||s.name||"Workout",O=/^(cardio|indoor_cardio|cardio_training|hiit|hiit_training|strength|strength_training|fitness_equipment)$/i.test(String(I).trim()),z=!!(s.user_notes&&String(s.user_notes).trim()||!O),q=O&&i&&i.title?`${i.title} (Garmin ${I})`:I,G=s.source==="manual_app_entry",Q=!i&&!G&&typeof getUnclaimedPulseSessionsForActivity=="function"?getUnclaimedPulseSessionsForActivity(s,r,$):[],C=Q.length>0?`<button type="button" class="header-pill-btn" data-act-id="${e(s.id)}" data-session-key="${e(Q[0]._matchKey)}" onclick="linkGarminPulseMatch(this.dataset.actId, this.dataset.sessionKey)" title="Link ${e(Q[0].title||"Pulse Workout")}" style="padding:3px 8px; font-size:11px; background:rgba(16,185,129,0.12); border:1px solid rgba(16,185,129,0.35); color:#10b981; cursor:pointer;">\u{1F517} Link Pulse</button>`:"",L=!G&&!z&&!i?`<button type="button" class="header-pill-btn" data-act-id="${e(s.id)}" onclick="openAnnotateModal(this.dataset.actId)" style="padding:3px 8px; font-size:11px; background:rgba(0,229,255,0.12); border:1px solid rgba(0,229,255,0.35); color:var(--primary); cursor:pointer;">\u{1F3F7}\uFE0F Tag Activity</button>`:"",P=G?`<button type="button" class="header-pill-btn" data-act-id="${e(s.id)}" onclick="deleteHistoryActivity(this.dataset.actId)" title="Delete this logged entry" style="padding:3px 8px; font-size:11px; background:rgba(239,68,68,0.12); border:1px solid rgba(239,68,68,0.35); color:#fca5a5; cursor:pointer;">\u{1F5D1} Delete</button>`:"",j=Array.isArray(s._pairedWarmups)?s._pairedWarmups:[],te=j.reduce((F,ee)=>F+(Number(ee.durationMin??ee.duration_min??0)||0),0),H=j.reduce((F,ee)=>F+(Number(ee.calories||0)||0),0),V=s.durationMin??s.duration_min??0,X=j.length>0?`${Number((Number(V||0)+te).toFixed(1))} min (${Math.round(te)}m WU + ${V}m)`:`${V} min`,n=(Number(s.calories||0)||0)+H,g=j.length>0?`<span style="font-size:10px; font-weight:800; background:rgba(245,158,11,0.14); border:1px solid rgba(245,158,11,0.38); color:#fbbf24; padding:1px 6px; border-radius:4px;">\u{1F525} +${Math.round(te)}m Warm-Up Paired</span>`:"",p=j.length>0?`
<details style="margin:6px 0; background:rgba(245,158,11,0.06); border:1px solid rgba(245,158,11,0.24); border-radius:8px; overflow:hidden;">
<summary style="padding:6px 9px; font-size:10.5px; font-weight:700; color:#fde68a; cursor:pointer; list-style:none; display:flex; justify-content:space-between; align-items:center;">
<span>\u{1F525} Paired Pre-Workout Warm-Up (${j.length} block \u2022 +${Math.round(te)}m \u2022 +${H} kcal)</span>
<span>\u25BE</span>
</summary>
<div style="padding:6px 9px; border-top:1px solid rgba(245,158,11,0.16); display:flex; flex-direction:column; gap:5px;">
${j.map(F=>{const ee=F.subTitle||F.sub_title||F.name||"Warm-Up",oe=F.durationMin??F.duration_min??0,Y=F.calories||0,re=F.avgHr??F.avg_hr??null;return`<div style="display:flex; justify-content:space-between; align-items:center; gap:6px; font-size:10.5px; color:#e2e8f0; flex-wrap:wrap;">
<span><strong>${e(ee)}</strong> \u2022 ${oe} min \u2022 ${Y} kcal${re?` \u2022 ${re} bpm`:""}</span>
<button type="button" class="header-pill-btn" data-act-id="${e(F.id)}" onclick="openAnnotateModal(this.dataset.actId)" style="padding:2px 6px; font-size:10px; background:rgba(255,255,255,0.06); border:1px solid rgba(255,255,255,0.14); color:var(--text-secondary);">Annotate \u270E</button>
</div>`}).join("")}
</div>
</details>
      `:"",k=s.avgHr??s.avg_hr??null,E=s.maxHr??s.max_hr??null,w=Number(s.aerobicTe??s.aerobic_te??0),U=Number(s.anaerobicTe??s.anaerobic_te??0),ne=/walk|run|ruck|hike/i.test(`${s.name||""} ${I} ${s.activity_type_key||""}`),ie=s.steps?Number(s.steps):ne&&V?Math.round(Number(V)*91.5):0,de=s.distance_miles?Number(s.distance_miles):ie>0?Number((ie/1810).toFixed(2)):0,pe=ne&&ie>0?`<span>\u2022</span><span style="color:var(--cyan); font-weight:700;">\u{1F463} ${ie.toLocaleString()} activity steps${de>0?` (${de} mi)`:""}</span>`:"",J=document.createElement("div");J.className=`history-card ${y?"today-highlight":""}`,J.style.background=y?"#141a24":"#11141c",J.style.border=y?"1px solid rgba(0, 229, 255, 0.4)":"1px solid rgba(255,255,255,0.08)",J.style.borderRadius="14px",J.style.padding="12px 14px",J.innerHTML=`
      
<div class="history-top-row" style="display:flex; justify-content:space-between; align-items:flex-start; margin-bottom:6px;">
<div>
<div class="history-title" style="font-size:14px; font-weight:800; color:#fff; display:flex; align-items:center; gap:6px; flex-wrap:wrap;">
            ${e(q)}
            ${g}
</div>
<div class="history-meta-row" style="font-size:11.5px; color:var(--text-muted); margin-top:2px; display:flex; flex-wrap:wrap; gap:6px; align-items:center;">
<span>${e(M)}</span>
<span>\u2022</span>
<span>\u23F1 ${e(X)}</span>
<span>\u2022</span>
<span style="color:var(--primary); font-weight:800;">\u{1F525} ${n} kcal</span>
            ${pe}
</div>
</div>
<div style="display:flex; flex-direction:column; align-items:flex-end; gap:4px;">
          ${y?'<span style="font-size:10px; font-weight:900; color:var(--primary); background:rgba(0,229,255,0.15); border:1px solid rgba(0,229,255,0.3); padding:2px 7px; border-radius:4px; letter-spacing:0.04em;">TODAY</span>':""}
          ${K.recoveryPill}
</div>
</div>

      ${p}
      ${R}
      ${W}

      
<div style="font-size:11.5px; color:#d4d4d8; line-height:1.4; margin:4px 0 8px; padding:6px 10px; background:rgba(255,255,255,0.03); border:1px solid rgba(255,255,255,0.05); border-radius:8px;">
        ${K.primaryTakeaway}
</div>

      
<div class="history-stats-grid" style="display:grid; grid-template-columns:repeat(4, 1fr); gap:4px; background:rgba(0,0,0,0.3); border:1px solid rgba(255,255,255,0.05); border-radius:8px; padding:6px 4px; text-align:center;">
<div>
<div class="hstat-num" style="font-size:13px; font-weight:800; color:var(--primary);">${s.calories||0}</div>
<div class="hstat-lbl" style="font-size:9.5px; color:var(--text-muted); text-transform:uppercase;">Active Burn</div>
</div>
<div>
<div class="hstat-num" style="font-size:13px; font-weight:800; color:#fff;">${k||"--"}<small style="font-size:10px; color:var(--text-muted);">bpm</small></div>
<div class="hstat-lbl" style="font-size:9.5px; color:var(--text-muted); text-transform:uppercase;">Avg HR</div>
</div>
<div>
<div class="hstat-num" style="font-size:13px; font-weight:800; color:#38bdf8;">${E||"--"}<small style="font-size:10px; color:var(--text-muted);">bpm</small></div>
<div class="hstat-lbl" style="font-size:9.5px; color:var(--text-muted); text-transform:uppercase;">Peak HR</div>
</div>
<div>
<div class="hstat-num" style="font-size:13px; font-weight:800; color:#a78bfa;">${w.toFixed(1)} / ${U.toFixed(1)}</div>
<div class="hstat-lbl" style="font-size:9.5px; color:var(--text-muted); text-transform:uppercase;">Aerobic/Anaer</div>
</div>
</div>

      
<div style="margin-top:6px; background:rgba(0,0,0,0.3); border:1px solid rgba(255,255,255,0.05); border-radius:8px; padding:6px 10px;">
<div style="display:flex; justify-content:space-between; align-items:center; font-size:10px; margin-bottom:5px;">
<span style="color:var(--text-muted); font-weight:700; text-transform:uppercase; letter-spacing:0.04em;">Garmin HR Intensity Zones</span>
<span style="color:var(--primary); font-weight:700; font-family:var(--font-mono); font-size:10.5px;">${u.dominantZoneText}</span>
</div>
<div style="display:flex; height:6px; border-radius:3px; overflow:hidden; gap:2px; background:rgba(255,255,255,0.06);">
          ${u.zones.filter(F=>F.pct>0).map(F=>`<div style="height:100%; width:${F.pct}%; background:${F.color}; border-radius:2px; box-shadow:0 0 4px ${F.color}88;" title="Z${F.num}: ${F.durStr} (${F.pct}%)"></div>`).join("")}
</div>
</div>

      
<div class="benefits-toggle-btn" data-act-id="${e(s.id)}" onclick="toggleBenefitAccordion(this.dataset.actId)" style="margin-top:8px; display:flex; justify-content:space-between; align-items:center; background:rgba(255,255,255,0.04); border:1px solid rgba(255,255,255,0.06); padding:8px 12px; border-radius:8px; cursor:pointer; font-size:11.5px; font-weight:700; color:var(--cyan);">
<span>\u{1F52C} View Garmin Telemetry, Charts & Recovery (6 sections)</span>
<span class="accordion-arrow" id="arrow_${e(s.id)}" style="transition:transform 0.2s;">\u25BE</span>
</div>

<div class="benefits-accordion-body" id="benefit_body_${e(s.id)}" style="display:none; flex-direction:column; gap:10px; margin-top:8px; padding:12px; background:rgba(0,0,0,0.45); border:1px solid rgba(255,255,255,0.08); border-radius:12px; font-size:11.5px; line-height:1.45;">
        
        
<div style="background:linear-gradient(180deg, rgba(30,41,59,0.3) 0%, rgba(10,15,29,0.6) 100%); border:1px solid rgba(56,189,248,0.2); border-radius:10px; padding:10px 12px;">
<div style="display:flex; justify-content:space-between; align-items:center; margin-bottom:6px;">
<span style="font-size:11px; font-weight:800; color:#fff; text-transform:uppercase; letter-spacing:0.05em; display:flex; align-items:center; gap:5px;">
<span style="color:var(--primary);">\u{1F4C8}</span> Heart Rate Telemetry Curve
</span>
<span style="font-size:10px; font-weight:700; color:${l?"var(--primary)":"var(--text-muted)"};">${B}</span>
</div>
          ${generateHrSvgChart(s)}
</div>

        
<div style="background:linear-gradient(180deg, rgba(30,41,59,0.3) 0%, rgba(10,15,29,0.6) 100%); border:1px solid rgba(56,189,248,0.2); border-radius:10px; padding:10px 12px;">
<div style="display:flex; justify-content:space-between; align-items:center; margin-bottom:6px;">
<span style="font-size:11px; font-weight:800; color:#fff; text-transform:uppercase; letter-spacing:0.05em; display:flex; align-items:center; gap:5px;">
<span style="color:#f59e0b;">\u{1F4CA}</span> 5-Zone Physiological Intensity
</span>
<span style="font-size:10px; font-weight:700; color:var(--text-muted);">Max HR: 190 bpm</span>
</div>
          ${generateZoneBarsHtml(s)}
</div>

        
<div style="background:linear-gradient(180deg, rgba(30,41,59,0.3) 0%, rgba(10,15,29,0.6) 100%); border:1px solid rgba(56,189,248,0.2); border-radius:10px; padding:10px 12px;">
<div style="display:flex; justify-content:space-between; align-items:center; margin-bottom:8px;">
<span style="font-size:11px; font-weight:800; color:#fff; text-transform:uppercase; letter-spacing:0.05em; display:flex; align-items:center; gap:5px;">
<span style="color:#a78bfa;">\u{1F3AF}</span> Firstbeat Training Effect (TE)
</span>
<span style="font-size:10px; font-weight:700; color:var(--text-muted);">0.0 \u2013 5.0 Scale</span>
</div>
          ${generateTeDualGaugesHtml(s)}
</div>

        
<div style="border-left:2px solid var(--primary); padding-left:8px;">
<div style="font-size:11px; font-weight:800; color:var(--primary); text-transform:uppercase; letter-spacing:0.04em; margin-bottom:4px;">
            \u2713 4. What This Workout Achieved
</div>
<div style="color:#d4d4d8; display:flex; flex-direction:column; gap:4px;">
            ${(K.achievements||[]).map(F=>`<div>${F}</div>`).join("")}
</div>
</div>

        
<div style="border-left:2px solid #f59e0b; padding-left:8px; margin-top:2px;">
<div style="font-size:11px; font-weight:800; color:#f59e0b; text-transform:uppercase; letter-spacing:0.04em; margin-bottom:4px;">
            \u26A0\uFE0F 5. Potential Stressors & Biomechanical Impact
</div>
<div style="color:#d4d4d8; display:flex; flex-direction:column; gap:4px;">
            ${(K.stressors||[]).map(F=>`<div>${F}</div>`).join("")}
</div>
</div>

        
<div style="border-left:2px solid #38bdf8; padding-left:8px; margin-top:2px;">
<div style="font-size:11px; font-weight:800; color:#38bdf8; text-transform:uppercase; letter-spacing:0.04em; margin-bottom:4px;">
            \u{1F6E1}\uFE0F 6. Recommended Recovery Protocol & Window
</div>
<div style="color:#d4d4d8; display:flex; flex-direction:column; gap:4px;">
            ${(K.recoveryProtocol||[]).map(F=>`<div>${F}</div>`).join("")}
</div>
</div>

</div>

<div style="margin-top:8px; display:flex; justify-content:space-between; align-items:center; flex-wrap:wrap; gap:6px;">
<span style="font-size:10.5px; color:var(--text-muted);">${G?"Pulse Logged Entry":"Garmin Telemetry"} \u2022 ID: ${e(s.id)}</span>
<div style="display:flex; align-items:center; gap:6px; flex-wrap:wrap;">
${C}
${L}
${P}
<button class="header-pill-btn" style="padding:3px 8px; font-size:11px; background:rgba(255,255,255,0.04); border:1px solid rgba(255,255,255,0.08); color:var(--text-secondary);" data-act-id="${e(s.id)}" onclick="openAnnotateModal(this.dataset.actId)">
          Annotate Notes \u270E
</button>
</div>
</div>
    `,t.appendChild(J)})}let _renphoHistoryCache=null,_renphoHistoryFetchedAtMs=0;async function renderRenphoTrendChart(t={}){let r=Array.isArray(_renphoHistoryCache)?_renphoHistoryCache:[];const o=!!(t&&t.force===!0),e=Date.now()-_renphoHistoryFetchedAtMs>300*1e3;if(o||r.length===0||e)try{const h=await(typeof pulseApiFetch=="function"?pulseApiFetch("/api/renpho/history?days=30",{promptAuthOn401:!1}):fetch("/api/renpho/history?days=30"));if(h&&h.ok){const _=await h.json(),S=Array.isArray(_)||_&&Array.isArray(_.history),D=Array.isArray(_)?_:_&&Array.isArray(_.history)?_.history:[];S&&(o||D.length>0||r.length===0)&&(r=D,_renphoHistoryCache=D,_renphoHistoryFetchedAtMs=Date.now(),typeof window<"u"&&(window.PULSE_RENPHO_HISTORY=D))}}catch(h){console.warn("[RenphoChart] Fetch failed, using fallback live state:",h)}try{const h=document.getElementById("bodyAvg7dWeightVal");if(h&&Array.isArray(r)&&r.length>0){const _=r[r.length-1],S=Number(_&&(_["7d_avg_weight"]??_.weight_kg));Number.isFinite(S)&&S>0&&(h.innerText=`7-Day EMA: ${S.toFixed(2)} kg`)}}catch{}let a=document.getElementById("renphoTrendChartContainer");if(!a){a=document.createElement("div"),a.id="renphoTrendChartContainer";const h=document.getElementById("renphoSyncTime"),_=h?h.closest(".card"):document.querySelector("#tab-body .card")||document.querySelector(".card");_?_.appendChild(a):(document.getElementById("tab-today")||document.querySelector("main")||document.body).appendChild(a)}if(!a)return;a.style.marginTop="14px",a.style.paddingTop="12px",a.style.borderTop="1px solid rgba(255,255,255,0.06)";const v=()=>{const h=typeof window<"u"&&window.BAKED_LIVE_STATE?window.BAKED_LIVE_STATE:{},_=h.renpho||h.athlete||(typeof window<"u"?window.athleteProfile:null)||{},S=Number(_.weight_kg),D=Number(_.body_fat_pct),x=Number(_.lean_mass_kg),Z=Number.isFinite(S)&&S>0?`Latest reading: ${S.toFixed(2)} kg${Number.isFinite(D)&&D>0?` \u2022 ${D.toFixed(1)}% BF`:""}${Number.isFinite(x)&&x>0?` \u2022 ${x.toFixed(2)} kg LBM`:""}`:"Sync Renpho or log a manual weigh-in to begin tracking.";a.innerHTML=`
<div style="background:rgba(255,255,255,0.03); border:1px dashed rgba(255,255,255,0.14); border-radius:12px; padding:16px; text-align:center;">
<div style="font-size:12px; font-weight:800; color:#e4e4e7; margin-bottom:4px;">Need \u2265 2 weigh-ins to plot 30-day trend</div>
<div style="font-size:11px; color:var(--text-muted);">${Z}</div>
</div>`};if(!r||r.length<2){v();return}const $=h=>{const _=h&&h.timestamp!==void 0&&h.timestamp!==null?Number(h.timestamp):NaN;if(Number.isFinite(_)&&_>0)return _<1e11?_*1e3:_;if(h&&h.date_str){const S=new Date(h.date_str).getTime();if(Number.isFinite(S)&&S>0)return S}return 0};r=r.slice().sort((h,_)=>$(h)-$(_));const d=r.map(h=>{const _=$(h)||Date.now(),S=new Date(_),D=isNaN(S.getTime())?"":`${S.getMonth()+1}/${S.getDate()}`;return{ts:_,dateLabel:D,dateStr:h.date_str||D,bf:Number(h.body_fat_pct||0),lm:Number(h.lean_mass_kg||0),wt:Number(h.weight_kg||0)}}).filter(h=>h.bf>5&&h.lm>20);if(d.length<2){v();return}const s=7*86400*1e3;d.forEach((h,_)=>{const S=d.slice(0,_+1).filter(Z=>h.ts-Z.ts<=s),D=S.reduce((Z,T)=>Z+T.bf,0)/S.length,x=S.reduce((Z,T)=>Z+T.lm,0)/S.length;h.maBf=Math.round(D*100)/100,h.maLm=Math.round(x*100)/100});const m=d[0],y=d[d.length-1],K=Math.max(86400*1e3,y.ts-m.ts)/(7*86400*1e3),l=(y.bf-m.bf)/K,B=m.wt&&m.lm?m.wt-m.lm:m.wt*(m.bf/100),c=((y.wt&&y.lm?y.wt-y.lm:y.wt*(y.bf/100))-B)/K,b=`${c<=0?"":"+"}${c.toFixed(2)} kg/wk`,N=`${l<=0?"":"+"}${l.toFixed(2)} %/wk`,R=d.map(h=>h.bf),A=d.map(h=>h.lm),W=Math.min(...R),I=Math.max(...R),O=Math.min(...A),z=Math.max(...A),q=Math.max(.15,(I-W)*.12),G=Math.floor((W-q)*10)/10,Q=Math.ceil((I+q)*10)/10,C=Math.max(.4,Q-G),L=Math.max(.2,(z-O)*.12),P=Math.floor((O-L)*10)/10,j=Math.ceil((z+L)*10)/10,te=Math.max(.6,j-P),H=380,V=180,X=50,n=54,g=24,p=28,k=H-X-n,E=V-g-p,w=d.map((h,_)=>{const S=Math.round((X+_/Math.max(1,d.length-1)*k)*10)/10,D=Math.round((g+(1-(h.bf-G)/C)*E)*10)/10,x=Math.round((g+(1-(h.maBf-G)/C)*E)*10)/10,Z=Math.round((g+(1-(h.lm-P)/te)*E)*10)/10,T=Math.round((g+(1-(h.maLm-P)/te)*E)*10)/10;return{...h,x:S,yBf:D,yBfMa:x,yLm:Z,yLmMa:T}}),U=h=>{if(w.length===1)return`M ${w[0].x} ${w[0][h]}`;let _=`M ${w[0].x} ${w[0][h]}`;for(let D=0;D<w.length-1;D++){const x=w[D],Z=w[D+1],T=(x.x+Z.x)/2;_+=` Q ${x.x} ${x[h]}, ${T} ${(x[h]+Z[h])/2}`}const S=w[w.length-1];return _+=` L ${S.x} ${S[h]}`,_},ne=U("yBf"),ie=U("yBfMa"),de=U("yLm"),pe=U("yLmMa"),J=`${ne} L ${w[w.length-1].x} ${V-p} L ${w[0].x} ${V-p} Z`,F=g,ee=Math.round((g+E*.5)*10)/10,oe=V-p,Y=d[0].dateLabel||"D-30",re=d[Math.floor(d.length/2)].dateLabel||"D-15",ce=d[d.length-1].dateLabel||"Today";a.innerHTML=`
    
<div style="display:flex; justify-content:space-between; align-items:center; margin-bottom:8px;">
<div style="display:flex; align-items:center; gap:6px;">
<span style="font-size:12px;">\u{1F4C8}</span>
<span style="font-size:10.5px; font-weight:800; letter-spacing:0.08em; color:#fff; text-transform:uppercase;">
          30-DAY RENPHO TREND
</span>
</div>
<div style="display:flex; align-items:center; gap:5px;">
<span style="font-size:9.5px; color:var(--text-muted); text-transform:uppercase; font-weight:700;">Fat Velocity:</span>
<span style="font-size:11px; font-weight:800; color:#00F0FF; font-family:var(--font-mono); background:rgba(0,240,255,0.12); border:1px solid rgba(0,240,255,0.3); padding:2px 7px; border-radius:4px; box-shadow:0 0 8px rgba(0,240,255,0.25);">
          ${b} <small style="color:var(--text-secondary); font-size:9.5px; font-weight:600;">(${N})</small>
</span>
</div>
</div>

    
<div style="display:flex; justify-content:space-between; align-items:center; font-size:10px; color:var(--text-muted); margin-bottom:6px; padding:0 2px;">
<div style="display:flex; align-items:center; gap:5px;">
<span style="display:inline-block; width:12px; height:2.5px; background:#00F0FF; border-radius:1px; box-shadow:0 0 6px rgba(0,240,255,0.7);"></span>
<span style="color:#00F0FF; font-weight:700;">Body Fat %</span>
<span style="color:var(--text-muted); font-size:9px;">(dashed: 7d MA)</span>
</div>
<div style="display:flex; align-items:center; gap:5px;">
<span style="display:inline-block; width:12px; height:2.5px; background:#10b981; border-radius:1px; box-shadow:0 0 6px rgba(16,185,129,0.7);"></span>
<span style="color:#10b981; font-weight:700;">Lean Mass kg</span>
<span style="color:var(--text-muted); font-size:9px;">(dashed: 7d MA)</span>
</div>
</div>

    
<div style="background:linear-gradient(180deg, rgba(15,23,42,0.4) 0%, rgba(6,8,14,0.7) 100%); border:1px solid rgba(0,240,255,0.14); border-radius:10px; padding:8px 6px 4px; box-shadow:inset 0 0 16px rgba(0,0,0,0.4);">
<svg viewBox="0 0 ${H} ${V}" style="width:100%; height:auto; overflow:visible; font-family:var(--font-mono);">
<defs>
<linearGradient id="renphoBfGrad" x1="0" y1="0" x2="0" y2="1">
<stop offset="0%" stop-color="#00F0FF" stop-opacity="0.32"/>
<stop offset="60%" stop-color="#00F0FF" stop-opacity="0.08"/>
<stop offset="100%" stop-color="#00F0FF" stop-opacity="0.0"/>
</linearGradient>
</defs>

        
<line x1="${X}" y1="${F}" x2="${H-n}" y2="${F}" stroke="rgba(255,255,255,0.06)" stroke-width="1"/>
<line x1="${X}" y1="${ee}" x2="${H-n}" y2="${ee}" stroke="rgba(255,255,255,0.05)" stroke-dasharray="3,3" stroke-width="1"/>
<line x1="${X}" y1="${oe}" x2="${H-n}" y2="${oe}" stroke="rgba(255,255,255,0.08)" stroke-width="1"/>

        
<text x="${X-4}" y="${F+4}" fill="#00F0FF" font-size="12.5" font-weight="700" text-anchor="end">${Q.toFixed(1)}%</text>
<text x="${X-4}" y="${ee+4}" fill="#38bdf8" font-size="12.5" font-weight="600" text-anchor="end">${((Q+G)/2).toFixed(1)}%</text>
<text x="${X-4}" y="${oe}" fill="#00F0FF" font-size="12.5" font-weight="700" text-anchor="end">${G.toFixed(1)}%</text>

        
<text x="${H-n+4}" y="${F+4}" fill="#10b981" font-size="12.5" font-weight="700" text-anchor="start">${j.toFixed(1)}kg</text>
<text x="${H-n+4}" y="${ee+4}" fill="#34d399" font-size="12.5" font-weight="600" text-anchor="start">${((j+P)/2).toFixed(1)}kg</text>
<text x="${H-n+4}" y="${oe}" fill="#10b981" font-size="12.5" font-weight="700" text-anchor="start">${P.toFixed(1)}kg</text>

        
<path d="${J}" fill="url(#renphoBfGrad)"/>

        
<path d="${ie}" fill="none" stroke="#00F0FF" stroke-width="1.6" stroke-dasharray="4,3" opacity="0.85"/>
<path d="${pe}" fill="none" stroke="#10b981" stroke-width="1.6" stroke-dasharray="4,3" opacity="0.85"/>

        
<path d="${ne}" fill="none" stroke="#00F0FF" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round" style="filter:drop-shadow(0 0 6px rgba(0,240,255,0.6));"/>
<path d="${de}" fill="none" stroke="#10b981" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round" style="filter:drop-shadow(0 0 6px rgba(16,185,129,0.6));"/>

        
<circle cx="${w[w.length-1].x}" cy="${w[w.length-1].yBf}" r="4" fill="#00F0FF" stroke="#fff" stroke-width="1.5" style="filter:drop-shadow(0 0 6px rgba(0,240,255,0.9));"/>
<circle cx="${w[w.length-1].x}" cy="${w[w.length-1].yLm}" r="4" fill="#10b981" stroke="#fff" stroke-width="1.5" style="filter:drop-shadow(0 0 6px rgba(16,185,129,0.9));"/>

        
<text x="${X}" y="${V-6}" fill="var(--text-muted)" font-size="12.5">${Y}</text>
<text x="${X+k/2}" y="${V-6}" fill="var(--text-muted)" font-size="12.5" text-anchor="middle">${re}</text>
<text x="${H-n}" y="${V-6}" fill="var(--text-muted)" font-size="12.5" text-anchor="end">${ce}</text>
</svg>
</div>

    
<div style="display:grid; grid-template-columns:1fr 1fr; gap:6px; margin-top:8px;">
<div style="background:rgba(0,0,0,0.3); border:1px solid rgba(0,240,255,0.18); border-radius:8px; padding:6px 8px;">
<div style="display:flex; justify-content:space-between; align-items:baseline;">
<span style="font-size:9.5px; color:#00F0FF; font-weight:800; text-transform:uppercase;">BF% Range</span>
<span style="font-size:12px; font-weight:800; color:#fff; font-family:var(--font-mono);">${y.bf.toFixed(1)}%</span>
</div>
<div style="font-size:9.5px; color:var(--text-muted); font-family:var(--font-mono); margin-top:2px; display:flex; justify-content:space-between;">
<span>Min: <strong style="color:#00F0FF;">${W.toFixed(1)}%</strong></span>
<span>Max: <strong style="color:#94a3b8;">${I.toFixed(1)}%</strong></span>
</div>
</div>

<div style="background:rgba(0,0,0,0.3); border:1px solid rgba(16,185,129,0.18); border-radius:8px; padding:6px 8px;">
<div style="display:flex; justify-content:space-between; align-items:baseline;">
<span style="font-size:9.5px; color:#10b981; font-weight:800; text-transform:uppercase;">Lean Mass</span>
<span style="font-size:12px; font-weight:800; color:#fff; font-family:var(--font-mono);">${y.lm.toFixed(1)}kg</span>
</div>
<div style="font-size:9.5px; color:var(--text-muted); font-family:var(--font-mono); margin-top:2px; display:flex; justify-content:space-between;">
<span>Min: <strong style="color:#94a3b8;">${O.toFixed(1)}kg</strong></span>
<span>Max: <strong style="color:#10b981;">${z.toFixed(1)}kg</strong></span>
</div>
</div>
</div>
  `}let _strengthHistoryCache=null,_strengthHistoryFetchedAtMs=0;async function renderStrengthProgressionChart(t={}){let r=_strengthHistoryCache&&typeof _strengthHistoryCache=="object"?_strengthHistoryCache:{},o={};const e=!!(t&&t.force===!0),a=Object.keys(r).length>0,v=Date.now()-_strengthHistoryFetchedAtMs>300*1e3;if(e||!a||v)try{const f=await(typeof pulseApiFetch=="function"?pulseApiFetch("/api/strength/history?days=30",{promptAuthOn401:!1}):fetch("/api/strength/history?days=30"));if(f&&f.ok){const c=await f.json();r=c&&c.exercises||c||{},_strengthHistoryCache=r,_strengthHistoryFetchedAtMs=Date.now()}}catch(f){console.warn("[StrengthChart] Fetch failed, falling back to baked prescriptions:",f)}o=(typeof window<"u"&&window.BAKED_LIVE_STATE?window.BAKED_LIVE_STATE:{}).strength_prescriptions||(typeof window<"u"?window.strengthPrescriptions:null)||{};const d=typeof getAllExercises=="function"?getAllExercises():[],s=(f,c,b)=>{const N=d.find(O=>O&&O.id===f),R=N?typeof N.getBaseWeight=="function"?N.getBaseWeight():N.targetWeight:NaN,A=N?typeof N.getBaseReps=="function"?N.getBaseReps():N.targetReps:NaN,W=typeof R=="number"&&Number.isFinite(R)&&R>0?R:c,I=typeof A=="number"&&Number.isFinite(A)&&A>0?A:b;return{weight:W,reps:I,e1rm:Number((W*(1+I/30)).toFixed(1))}},m=s("barbell_squat",100,8),y=s("barbell_rdl",70,8),M=s("barbell_floor_press",95,6),K=s("barbell_pendlay_row",85,8),u=[{key:"barbell_squat",name:"Barbell Back Squat",icon:"\u{1F3CB}\uFE0F",family:"Quad & Knee Extensor Power",defaultWeight:m.weight,defaultReps:m.reps,defaultE1rm:m.e1rm},{key:"barbell_rdl",name:"Barbell Romanian Deadlift (RDL)",icon:"\u26A1",family:"Hamstring & Glute Hinge Anchor",defaultWeight:y.weight,defaultReps:y.reps,defaultE1rm:y.e1rm},{key:"barbell_floor_press",name:"Barbell Floor Press",icon:"\u{1F6E1}\uFE0F",family:"Horizontal Push / Strict Triceps Power",defaultWeight:M.weight,defaultReps:M.reps,defaultE1rm:M.e1rm},{key:"barbell_pendlay_row",name:"Barbell Pendlay Row",icon:"\u{1F680}",family:"Explosive Dead-Stop Lat Pull",defaultWeight:K.weight,defaultReps:K.reps,defaultE1rm:K.e1rm}];let l=document.getElementById("strengthProgressionContainer");if(!l){l=document.createElement("div"),l.id="strengthProgressionContainer";const f=document.getElementById("trainViewPrescribed")||document.getElementById("tab-train")||document.getElementById("todayTrainingContainer");f?f.appendChild(l):(document.querySelector("main")||document.body).appendChild(l)}l.style.marginTop="14px",l.style.display="flex",l.style.flexDirection="column",l.style.gap="10px";let B="";const i=(f,c)=>{if(typeof f=="number"&&Number.isFinite(f))return f;if(typeof f=="string"){const N=f.match(/-?\d+(?:\.\d+)?/);if(N)return Number(N[0])}const b=Number(f);return Number.isFinite(b)&&b>0?b:c};for(const f of u){const c=o[f.key]||{},b=r[f.key]||[],N=i(c.weight,f.defaultWeight),R=i(c.reps,f.defaultReps),A=i(c.e1rm,f.defaultE1rm),W=i(c.last_logged_weight??(b.length?b[b.length-1].weight:N),N),I=i(c.last_logged_reps??(b.length?b[b.length-1].reps:R),R),O=i(c.last_e1rm??(b.length?b[b.length-1].e1rm:A),A),z=c.progression_ready===!0||c.status==="progression_ready"||W>N||O>A,q=b.slice(-4);let G,Q;if(q.length>=2)G=q.map((H,V)=>({label:V===q.length-1?"Now":`S${V+1}`,val:Number(Number(H.e1rm||A).toFixed(1)),isCurrent:V===q.length-1})),Q=G[G.length-1].val.toFixed(1);else{const H=Number(Number(q.length===1?q[0].e1rm||A:z?Math.max(O,A):A).toFixed(1));G=[{label:"Now",val:H,isCurrent:!0}],Q=H.toFixed(1)}const C=Math.min(...G.map(H=>H.val)),L=Math.max(...G.map(H=>H.val)),P=Math.max(6,L-C+3),j=G.map(H=>{const V=Math.max(12,Math.round((H.val-(C-1.5))/P*36)),X=H.isCurrent&&z,n=X?"background:linear-gradient(180deg, #00F0FF 0%, #10b981 100%); box-shadow:0 0 10px rgba(0,240,255,0.6);":H.isCurrent?"background:#38bdf8;":"background:rgba(255,255,255,0.18);";return`
<div style="display:flex; flex-direction:column; align-items:center; justify-content:flex-end; height:100%; gap:3px;">
<span style="font-size:9.5px; font-weight:800; font-family:var(--font-mono); color:${X?"#00F0FF":H.isCurrent?"#fff":"var(--text-muted)"};">${H.val}</span>
<div style="width:100%; max-width:32px; height:${V}px; ${n} border-radius:3px;"></div>
<span style="font-size:9px; font-weight:700; color:${H.isCurrent?"var(--primary)":"var(--text-muted)"}; margin-top:1px;">${H.label}</span>
</div>
      `}).join("");B+=`
<div class="strength-progression-card" style="${z?"border:1px solid rgba(0,240,255,0.6); box-shadow:0 0 18px rgba(0,240,255,0.22); background:linear-gradient(135deg, rgba(0,240,255,0.06) 0%, rgba(15,23,42,0.85) 100%);":"border:1px solid rgba(255,255,255,0.07); background:rgba(15,23,42,0.5);"} border-radius:12px; padding:12px 14px; position:relative; overflow:hidden;">
        
<div style="display:flex; justify-content:space-between; align-items:flex-start; margin-bottom:8px;">
<div>
<div style="display:flex; align-items:center; gap:6px;">
<span style="font-size:14px;">${f.icon}</span>
<strong style="color:#fff; font-size:13px; font-family:var(--font-display); letter-spacing:-0.01em;">${f.name}</strong>
</div>
<div style="font-size:10.5px; color:var(--text-muted); margin-top:2px;">
              Prescribed: <span style="color:#e2e8f0; font-weight:700;">${N}kg \xD7 ${R}</span> \u2022 ${f.family}
</div>
</div>
<div>
            ${z?`
<span style="background:linear-gradient(90deg, #00F0FF, #10b981); color:#000; font-size:10px; font-weight:900; padding:3px 8px; border-radius:4px; letter-spacing:0.04em; box-shadow:0 0 10px rgba(0,240,255,0.6); display:inline-block; white-space:nowrap;">
                +2.5 kg Ready
</span>
            `:`
<span style="background:rgba(255,255,255,0.06); color:var(--text-muted); font-size:9.5px; font-weight:700; padding:2px 7px; border-radius:4px; display:inline-block; white-space:nowrap;">
                Baseline Solid
</span>
            `}
</div>
</div>

        
<div style="display:grid; grid-template-columns:1fr 1fr; gap:8px; background:rgba(0,0,0,0.28); border:1px solid rgba(255,255,255,0.05); border-radius:8px; padding:7px 10px; margin-bottom:10px;">
<div>
<div style="font-size:9px; color:var(--text-muted); text-transform:uppercase; font-weight:700; letter-spacing:0.04em;">Last Logged Set</div>
<div style="font-size:13px; font-weight:800; color:#fff; font-family:var(--font-mono); margin-top:2px;">
              ${W}kg <small style="color:var(--text-muted); font-size:10px;">\xD7 ${I} reps</small>
</div>
</div>
<div style="text-align:right;">
<div style="font-size:9px; color:var(--text-muted); text-transform:uppercase; font-weight:700; letter-spacing:0.04em;">Calculated e1RM</div>
<div style="font-size:13px; font-weight:800; color:${z?"#00F0FF":"#fff"}; font-family:var(--font-mono); margin-top:2px;">
              ${Q} kg ${z?`<small style="color:#10b981; font-weight:800;">(+${Math.max(2.5,Number((Q-A).toFixed(1)))}kg)</small>`:""}
</div>
</div>
</div>

        
<div>
<div style="display:flex; justify-content:space-between; align-items:center; font-size:10px; color:var(--text-muted); margin-bottom:5px;">
<span style="font-weight:700; text-transform:uppercase; letter-spacing:0.04em;">4-Week e1RM Progression Visual</span>
<span style="font-family:var(--font-mono); color:${z?"#10b981":"var(--text-muted)"}; font-weight:700;">
              ${z?"\u2713 Progressive Overload Met":"Consistent Load Retention"}
</span>
</div>
<div style="display:grid; grid-template-columns:repeat(4, 1fr); gap:6px; background:rgba(0,0,0,0.32); border:1px solid rgba(255,255,255,0.04); border-radius:8px; padding:8px 8px 6px; align-items:flex-end; height:74px;">
            ${j}
</div>
</div>
</div>
    `}l.innerHTML=`
    
<div style="display:flex; justify-content:space-between; align-items:center; margin-bottom:2px;">
<div style="display:flex; align-items:center; gap:6px;">
<span style="font-size:13px;">\u{1F3CB}\uFE0F</span>
<span style="font-size:10.5px; font-weight:800; letter-spacing:0.08em; color:#fff; text-transform:uppercase;">
          4-WEEK COMPOUND STRENGTH e1RM PROGRESSION
</span>
</div>
<span style="font-size:10px; font-weight:700; color:var(--primary); font-family:var(--font-mono); background:rgba(0,240,255,0.1); border:1px solid rgba(0,240,255,0.25); padding:2px 7px; border-radius:4px;">
        Linear Overload
</span>
</div>

    
    ${B}
  `}let _editHistorySetCtx=null;function _ensureEditHistorySetModal(){if(typeof document>"u")return null;let t=document.getElementById("editHistorySetModal");return t||(t=document.createElement("div"),t.id="editHistorySetModal",t.className="modal-overlay",t.setAttribute("role","dialog"),t.setAttribute("aria-modal","true"),t.innerHTML=`
<div class="modal-card" style="max-width:360px;">
  <div style="display:flex; justify-content:space-between; align-items:center; margin-bottom:10px;">
    <h3 id="editHistSetTitle" style="margin:0; font-size:15px; font-weight:800; color:#fff;">Edit Logged Set</h3>
    <button type="button" onclick="closeEditHistorySetModal()" style="background:none; border:none; color:var(--text-muted); font-size:18px; cursor:pointer; padding:2px 6px;">\u2715</button>
  </div>
  <div id="editHistSetSub" style="font-size:11.5px; color:var(--text-muted); margin-bottom:12px;"></div>
  <div id="editHistWatchHint" style="display:none; margin-bottom:10px; padding:7px 9px; border-radius:7px; background:rgba(245,158,11,0.12); border:1px solid rgba(245,158,11,0.4); font-size:11px; color:#fde68a; justify-content:space-between; align-items:center; gap:8px;">
    <span id="editHistWatchHintText"></span>
    <button type="button" id="btnEditHistUseWatch" onclick="applyWatchWeightInEditModal()" style="padding:3px 8px; border-radius:5px; border:1px solid rgba(245,158,11,0.6); background:rgba(245,158,11,0.24); color:#fde68a; font-size:10.5px; font-weight:800; cursor:pointer;"></button>
  </div>
  <div style="display:grid; grid-template-columns:1fr 1fr; gap:10px; margin-bottom:14px;">
    <div>
      <label style="display:block; font-size:10.5px; font-weight:700; color:var(--text-secondary); margin-bottom:4px;">Weight (kg)</label>
      <div style="display:flex; align-items:center; gap:4px;">
        <button type="button" class="set-stepper-btn" onclick="stepEditHistorySetModal('weight', -2.5)">\u2212</button>
        <input id="editHistWeightInput" type="number" step="0.5" min="0" max="500" class="set-input-box" style="width:100%; text-align:center;" />
        <button type="button" class="set-stepper-btn" onclick="stepEditHistorySetModal('weight', 2.5)">+</button>
      </div>
    </div>
    <div>
      <label style="display:block; font-size:10.5px; font-weight:700; color:var(--text-secondary); margin-bottom:4px;">Reps</label>
      <div style="display:flex; align-items:center; gap:4px;">
        <button type="button" class="set-stepper-btn" onclick="stepEditHistorySetModal('reps', -1)">\u2212</button>
        <input id="editHistRepsInput" type="number" step="1" min="0" max="200" class="set-input-box" style="width:100%; text-align:center;" />
        <button type="button" class="set-stepper-btn" onclick="stepEditHistorySetModal('reps', 1)">+</button>
      </div>
    </div>
  </div>
  <div style="display:flex; gap:8px; justify-content:flex-end;">
    <button type="button" onclick="closeEditHistorySetModal()" style="padding:8px 12px; border-radius:8px; border:1px solid rgba(255,255,255,0.14); background:rgba(255,255,255,0.05); color:#cbd5e1; font-size:12px; font-weight:700; cursor:pointer;">Cancel</button>
    <button type="button" id="btnSaveEditedHistorySet" onclick="saveEditedHistorySet()" style="padding:8px 14px; border-radius:8px; border:none; background:var(--primary); color:#000; font-size:12px; font-weight:800; cursor:pointer;">Save Changes</button>
  </div>
</div>`,document.body&&document.body.appendChild(t),t)}function openEditHistorySetModal(t,r,o,e,a,v,$){const d=_ensureEditHistorySetModal();if(!d)return;const s=$!=null&&String($).trim()!==""&&Number.isFinite(Number($))?Number($):null;_editHistorySetCtx={sessionId:String(t||""),sessionDate:String(r||""),detailKey:String(o||""),exName:String(e||"Exercise"),watchWeightKg:s};const m=document.getElementById("editHistSetTitle"),y=document.getElementById("editHistSetSub"),M=document.getElementById("editHistWeightInput"),K=document.getElementById("editHistRepsInput"),u=document.getElementById("editHistWatchHint"),l=document.getElementById("editHistWatchHintText"),B=document.getElementById("btnEditHistUseWatch");m&&(m.innerText=`Edit ${e||"Set"}`),y&&(y.innerText=`${o} \u2022 ${r||"Today"}`),M&&(M.value=String(Number.isFinite(Number(a))?Number(a):0)),K&&(K.value=String(Number.isFinite(Number(v))?Number(v):0)),u&&l&&B&&(s!==null&&s>0?(u.style.display="flex",l.innerText=`Garmin watch recorded ${s}kg`,B.innerText=`Use ${s}kg`):u.style.display="none"),d.classList.add("open")}function closeEditHistorySetModal(){const t=document.getElementById("editHistorySetModal");t&&t.classList.remove("open"),_editHistorySetCtx=null}function stepEditHistorySetModal(t,r){const o=t==="weight"?"editHistWeightInput":"editHistRepsInput",e=document.getElementById(o);if(!e)return;const a=Number(e.value||0),v=t==="weight"?Math.max(0,Math.round((a+Number(r||0))*10)/10):Math.max(0,Math.round(a+Number(r||0)));e.value=String(v),typeof beep=="function"&&beep(520,.04)}function applyWatchWeightInEditModal(){if(!_editHistorySetCtx||_editHistorySetCtx.watchWeightKg===null)return;const t=document.getElementById("editHistWeightInput");t&&(t.value=String(_editHistorySetCtx.watchWeightKg))}function _applyEditedSetLocallyAndRefresh(t,r,o,e){try{const a=localStorage.getItem("pulse_session_history");if(a){const v=JSON.parse(a);if(Array.isArray(v)){let $=!1;v.forEach(d=>{if(!d||!d.details||typeof d.details!="object")return;const s=String(d.id||d.client_event_id||""),m=String(d.date||"").slice(0,10),y=r.sessionId&&s===r.sessionId,M=(!r.sessionId||!s)&&r.sessionDate&&m===r.sessionDate;(y||M||d.details[r.detailKey])&&d.details[r.detailKey]&&(y||!r.sessionId||m===r.sessionDate)&&(Object.assign(d.details[r.detailKey],t&&t.updated_set?t.updated_set:{weight:o,reps:e}),$=!0)}),$&&localStorage.setItem("pulse_session_history",JSON.stringify(v))}}}catch{}t&&t.state?(window.BAKED_LIVE_STATE=t.state,typeof applyLiveStateToDom=="function"?applyLiveStateToDom(t.state):typeof renderHistoryList=="function"&&renderHistoryList()):typeof renderHistoryList=="function"&&renderHistoryList(),typeof renderStrengthProgressionChart=="function"&&renderStrengthProgressionChart({force:!0}),typeof fetchAnalyticsSummary=="function"&&fetchAnalyticsSummary(!0)}async function _submitHistorySetEdit(t,r,o){const a=await(typeof pulseApiFetch=="function"?pulseApiFetch:fetch)("/api/session/edit_set",{method:"POST",headers:{"Content-Type":"application/json"},body:JSON.stringify({session_id:t.sessionId||null,session_date:t.sessionDate||null,detail_key:t.detailKey,weight:r,reps:o}),timeoutMs:8e3,promptAuthOn401:!0});if(!a||!a.ok){let $="Could not save set edit";try{const d=await a.json();d&&d.detail&&($=d.detail)}catch{}return typeof showToast=="function"&&showToast(`\u26A0\uFE0F ${$}`),!1}const v=await a.json();return _applyEditedSetLocallyAndRefresh(v,t,r,o),typeof beep=="function"&&beep(760,.08),typeof showToast=="function"&&showToast(`\u2713 Updated set to ${r}kg \xD7 ${o}r`),!0}async function saveEditedHistorySet(){if(!_editHistorySetCtx)return;const t=document.getElementById("editHistWeightInput"),r=document.getElementById("editHistRepsInput"),o=Number(t?t.value:0),e=Math.round(Number(r?r.value:0));if(!Number.isFinite(o)||o<0||o>500||!Number.isFinite(e)||e<0||e>200){typeof showToast=="function"&&showToast("Enter valid weight (0\u2013500kg) and reps (0\u2013200)");return}const a=document.getElementById("btnSaveEditedHistorySet");a&&(a.disabled=!0);const v={..._editHistorySetCtx};try{await _submitHistorySetEdit(v,o,e)&&closeEditHistorySetModal()}finally{a&&(a.disabled=!1)}}async function quickApplyWatchWeightToPulseSet(t,r,o,e,a){!o||!Number.isFinite(Number(e))||await _submitHistorySetEdit({sessionId:String(t||""),sessionDate:String(r||""),detailKey:String(o)},Number(e),Math.round(Number(a||0)))}async function deleteHistoryActivity(t){const r=String(t||"").trim();if(!r)return!1;const o=typeof pulseApiFetch=="function"?pulseApiFetch:fetch;try{if(typeof navigator>"u"||navigator.onLine!==!1){const e=await o("/api/session/delete",{method:"POST",headers:{"Content-Type":"application/json"},body:JSON.stringify({activity_id:r}),timeoutMs:8e3,promptAuthOn401:!0});if(e&&e.ok){const a=await e.json();a&&a.state&&(window.BAKED_LIVE_STATE=a.state)}}}catch{}if(typeof recentActivitiesData<"u"&&Array.isArray(recentActivitiesData)){recentActivitiesData=recentActivitiesData.filter(e=>!e||String(e.id||"")!==r);try{localStorage.setItem("pulse_recent_activities",JSON.stringify(recentActivitiesData.slice(0,60)))}catch{}}if(window.BAKED_LIVE_STATE&&window.BAKED_LIVE_STATE.garmin&&["today_activities","recent_activities"].forEach(e=>{Array.isArray(window.BAKED_LIVE_STATE.garmin[e])&&(window.BAKED_LIVE_STATE.garmin[e]=window.BAKED_LIVE_STATE.garmin[e].filter(a=>!a||String(a.id||"")!==r))}),typeof renderHistoryList=="function"&&renderHistoryList(),typeof renderTodayTrainingRecommendations=="function")try{renderTodayTrainingRecommendations()}catch{}return typeof fetchAnalyticsSummary=="function"&&fetchAnalyticsSummary(!0),typeof showToast=="function"&&showToast("\u{1F5D1} Entry deleted from History"),typeof beep=="function"&&beep(640,.06),!0}async function pruneEmptyGhostSessions(){const t=typeof pulseApiFetch=="function"?pulseApiFetch:fetch;let r=0;try{if(typeof navigator>"u"||navigator.onLine!==!1){const o=await t("/api/session/delete",{method:"POST",headers:{"Content-Type":"application/json"},body:JSON.stringify({prune_empty_ghosts:!0}),timeoutMs:8e3,promptAuthOn401:!0});if(o&&o.ok){const e=await o.json();r=Number(e.pruned_ghosts||0),e&&e.state&&(window.BAKED_LIVE_STATE=e.state)}}}catch{}window.BAKED_LIVE_STATE&&Array.isArray(window.BAKED_LIVE_STATE.session_history)&&(window.BAKED_LIVE_STATE.session_history=window.BAKED_LIVE_STATE.session_history.filter(o=>!_isEmptyGhostSessionEntry(o)));try{const o=localStorage.getItem("pulse_session_history");if(o){const e=JSON.parse(o);Array.isArray(e)&&localStorage.setItem("pulse_session_history",JSON.stringify(e.filter(a=>!_isEmptyGhostSessionEntry(a))))}}catch{}return typeof renderHistoryList=="function"&&renderHistoryList(),typeof showToast=="function"&&showToast(`\u{1F9F9} Cleaned up empty 0-set session drafts${r>0?` (${r})`:""}`),typeof beep=="function"&&beep(760,.07),!0}typeof window<"u"&&(window.getGarminHrZoneBreakdown=getGarminHrZoneBreakdown,window.generateHrSvgChart=generateHrSvgChart,window.generateZoneBarsHtml=generateZoneBarsHtml,window.generateTeDualGaugesHtml=generateTeDualGaugesHtml,window.groupBackToBackActivities=groupBackToBackActivities,window.renderHistoryList=renderHistoryList,window.deleteHistoryActivity=deleteHistoryActivity,window.pruneEmptyGhostSessions=pruneEmptyGhostSessions,window.renderRenphoTrendChart=renderRenphoTrendChart,window.renderStrengthProgressionChart=renderStrengthProgressionChart,window.openEditHistorySetModal=openEditHistorySetModal,window.closeEditHistorySetModal=closeEditHistorySetModal,window.stepEditHistorySetModal=stepEditHistorySetModal,window.applyWatchWeightInEditModal=applyWatchWeightInEditModal,window.saveEditedHistorySet=saveEditedHistorySet,window.quickApplyWatchWeightToPulseSet=quickApplyWatchWeightToPulseSet);let _pulseChartsInitInFlight=!1;function initPulseCharts(){if(!_pulseChartsInitInFlight){_pulseChartsInitInFlight=!0;try{try{typeof renderRenphoTrendChart=="function"&&renderRenphoTrendChart()}catch(t){console.warn("[PulseCharts] renderRenphoTrendChart init warning:",t)}try{typeof renderStrengthProgressionChart=="function"&&renderStrengthProgressionChart()}catch(t){console.warn("[PulseCharts] renderStrengthProgressionChart init warning:",t)}}finally{_pulseChartsInitInFlight=!1}}}typeof document<"u"&&(document.readyState==="loading"?document.addEventListener("DOMContentLoaded",()=>initPulseCharts(),{once:!0}):initPulseCharts());
