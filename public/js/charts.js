function getGarminHrZoneBreakdown(t){if(t&&t.hr_zones&&typeof t.hr_zones=="object"){const r=t.hr_zones,N=Number(r.z1??r[1]??r.zone1??0),m=Number(r.z2??r[2]??r.zone2??0),$=Number(r.z3??r[3]??r.zone3??0),K=Number(r.z4??r[4]??r.zone4??0),x=Number(r.z5??r[5]??r.zone5??0),W=N+m+$+K+x;if(W>0){const k=Math.round(N/W*100),A=Math.round(m/W*100),j=Math.round($/W*100),F=Math.round(K/W*100),U=Math.round(x/W*100),G=L=>`${Math.floor(L/60)}m ${L%60<10?"0":""}${L%60}s`,J=[{num:5,name:"Maximum / Anaerobic",range:"> 171 bpm",pct:U,durStr:G(x),color:"#ef4444"},{num:4,name:"Threshold / Hard",range:"152\u2013171 bpm",pct:F,durStr:G(K),color:"#f59e0b"},{num:3,name:"Aerobic / Moderate",range:"133\u2013152 bpm",pct:j,durStr:G($),color:"#10b981"},{num:2,name:"Easy / Fat Oxidation Base",range:"114\u2013133 bpm",pct:A,durStr:G(m),color:"#00F0FF"},{num:1,name:"Warm Up / Active Recovery",range:"< 114 bpm",pct:k,durStr:G(N),color:"#8b9db5"}];let D=J[0];return J.forEach(L=>{L.pct>D.pct&&(D=L)}),{zones:J,dominantZoneText:"Dominant: Z"+D.num+" ("+D.durStr+" \u2022 "+D.pct+"%)"}}}const n=t.durationMin||t.duration_min||30,o=t.avgHr||t.avg_hr||115,e=t.maxHr||t.max_hr||150,a=`${t.name||""} ${t.subTitle||t.sub_title||""}`.toLowerCase(),w=a.includes("walk")||a.includes("stroll"),b=a.includes("strength")||a.includes("barbell")||a.includes("lift")||a.includes("gym"),d=a.includes("jump")||a.includes("plyo")||a.includes("tuck");let s,f,y,E,I;w||o<95?(s=88,f=12,y=0,E=0,I=0):b?(s=22,f=48,y=22,E=8,I=0):d||e>=162?(s=10,f=25,y=35,E=22,I=8):o<=122?(s=12,f=58,y=24,E=6,I=0):o<=135?(s=8,f=28,y=46,E=15,I=3):(s=5,f=20,y=35,E=28,I=12);const u=r=>{const N=Math.round(r*60),m=Math.floor(N/60),$=N%60;return`${m}m ${$<10?"0":""}${$}s`},l=[{num:5,name:"Maximum / Anaerobic",range:"> 171 bpm",pct:I,durStr:u(n*I/100),color:"#ef4444"},{num:4,name:"Threshold / Hard",range:"152\u2013171 bpm",pct:E,durStr:u(n*E/100),color:"#f59e0b"},{num:3,name:"Aerobic / Moderate",range:"133\u2013152 bpm",pct:y,durStr:u(n*y/100),color:"#10b981"},{num:2,name:"Easy / Fat Oxidation Base",range:"114\u2013133 bpm",pct:f,durStr:u(n*f/100),color:"#00F0FF"},{num:1,name:"Warm Up / Active Recovery",range:"< 114 bpm",pct:s,durStr:u(n*s/100),color:"#8b9db5"}];let T=l[0];return l.forEach(r=>{r.pct>T.pct&&(T=r)}),{zones:l,dominantZoneText:`Dominant: Z${T.num} (${T.durStr} \u2022 ${T.pct}%)`}}function generateHrSvgChart(t){const n=t.durationMin||t.duration_min||30;let o=t.avgHr||t.avg_hr||119,e=t.maxHr||t.max_hr||151,a=[];if(Array.isArray(t.hr_samples)&&t.hr_samples.length>=5){const D=[];for(const L of t.hr_samples){let R=null;typeof L=="number"?R=L:L&&typeof L=="object"&&(R=L.hr??L.bpm??L.value),R=Number(R),!isNaN(R)&&R>30&&R<250&&D.push(R)}if(D.length>=5){if(D.length>80){const R=(D.length-1)/79;for(let P=0;P<80;P++){const ee=Math.min(D.length-1,Math.round(P*R));a.push(D[ee])}}else a=D.slice();const L=D.reduce((R,P)=>R+P,0);o=Math.round(L/D.length),e=Math.max(...D)}}const b=a.length===0;if(b){const L=Math.max(50,o-40);for(let R=0;R<24;R++){const P=R/23;let ee;if(P<.15)ee=L+15+(o-L-15)*(P/.15);else if(P<.85){const V=(P-.15)/.7,Z=Math.sin(V*Math.PI*6),te=Math.exp(-Math.pow((V-.72)*8,2));ee=o+Z*9+te*(e-o)}else{const V=(P-.85)/.15;ee=o-5-(o-L-10)*V}a.push(Math.min(e,Math.max(L,ee)))}a[17]=e}const d=Math.max(40,Math.min(...a,o-30)),s=Math.max(e+12,168),f=Math.max(20,s-d),y=a.length,E=360,I=130,u=42,l=14,T=26,r=28,N=E-u-l,m=I-T-r,$=a.map((D,L)=>{const R=u+L/(y-1)*N,P=T+(1-(D-d)/f)*m;return{x:Math.round(R*10)/10,y:Math.round(P*10)/10,hr:Math.round(D)}});let K=`M ${$[0].x} ${$[0].y}`;for(let D=0;D<$.length-1;D++){const L=$[D],R=$[D+1],P=(L.x+R.x)/2;K+=` Q ${L.x} ${L.y}, ${P} ${(L.y+R.y)/2}`}const x=$[$.length-1];K+=` L ${x.x} ${x.y}`;const W=`${K} L ${x.x} ${I-r} L ${$[0].x} ${I-r} Z`,k=Math.round((T+(1-(o-d)/f)*m)*10)/10;let A=0,j=a[0];a.forEach((D,L)=>{D>=j&&(j=D,A=L)});const F=$[A]||$[0],U=b?"OPTICAL SENSOR MODEL":"OPTICAL SENSOR STREAM (GARMIN)",G=`hrGrad_${String(t.id).replace(/[^a-zA-Z0-9]/g,"_")}`,J=Math.round(n/2);return`
<svg viewBox="0 0 ${E} ${I}" style="width:100%; height:auto; overflow:visible; font-family:var(--font-mono);">
<defs>
<linearGradient id="${G}" x1="0" y1="0" x2="0" y2="1">
<stop offset="0%" stop-color="#00F0FF" stop-opacity="0.38"/>
<stop offset="70%" stop-color="#3B82F6" stop-opacity="0.12"/>
<stop offset="100%" stop-color="#8B5CF6" stop-opacity="0.0"/>
</linearGradient>
</defs>

      
<line x1="${u}" y1="${T}" x2="${E-l}" y2="${T}" stroke="rgba(255,255,255,0.06)" stroke-width="1"/>
<line x1="${u}" y1="${k}" x2="${E-l}" y2="${k}" stroke="rgba(56,189,248,0.4)" stroke-dasharray="3,3" stroke-width="1"/>
<line x1="${u}" y1="${I-r}" x2="${E-l}" y2="${I-r}" stroke="rgba(255,255,255,0.08)" stroke-width="1"/>

      
<text x="${u-4}" y="${k+4}" fill="#38bdf8" font-size="12.5" font-weight="700" text-anchor="end">${o}</text>
<text x="${u-4}" y="${T+10}" fill="var(--text-muted)" font-size="12.5" text-anchor="end">${s}</text>
<text x="${u-4}" y="${I-r}" fill="var(--text-muted)" font-size="12.5" text-anchor="end">${d}</text>

      
<path d="${W}" fill="url(#${G})"/>

      
<path d="${K}" fill="none" stroke="#00F0FF" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round" style="filter:drop-shadow(0 0 6px rgba(0,240,255,0.5));"/>

      
<text x="${u+2}" y="${T-8}" fill="${b?"var(--text-muted)":"#00F0FF"}" font-size="12.5" font-weight="800" letter-spacing="0.04em">${U}</text>

      
<text x="${E-l}" y="${k-5}" fill="#38bdf8" font-size="12.5" font-weight="700" text-anchor="end">Avg ${o} bpm</text>

      
<circle cx="${F.x}" cy="${F.y}" r="4" fill="#ef4444" stroke="#fff" stroke-width="1.5" style="filter:drop-shadow(0 0 6px rgba(239,68,68,0.8));"/>
<circle cx="${F.x}" cy="${F.y}" r="7" fill="none" stroke="#ef4444" stroke-width="1" opacity="0.6"/>
<text x="${F.x}" y="${Math.max(14,F.y-8)}" fill="#ef4444" font-size="12.5" font-weight="800" text-anchor="middle">Peak ${e}</text>

      
<text x="${u}" y="${I-6}" fill="var(--text-muted)" font-size="12.5">0:00</text>
<text x="${u+N/2}" y="${I-6}" fill="var(--text-muted)" font-size="12.5" text-anchor="middle">${J}:00</text>
<text x="${E-l}" y="${I-6}" fill="var(--text-muted)" font-size="12.5" text-anchor="end">${n.toFixed(1)}m</text>
</svg>
  `}function generateZoneBarsHtml(t){const{zones:n}=getGarminHrZoneBreakdown(t);return n.map(o=>`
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
  `).join("")}function generateTeDualGaugesHtml(t){const n=t.aerobicTe??t.aerobic_te,o=t.anaerobicTe??t.anaerobic_te,e=n!=null&&!Number.isNaN(Number(n))?Number(n):0,a=o!=null&&!Number.isNaN(Number(o))?Number(o):0,w=(s,f)=>s>=4.5?{label:"Overreaching",desc:f?"High neuromuscular & PCr fatigue":"Heavy aerobic strain requiring 48h rest",color:"#ef4444"}:s>=3.5?{label:"Highly Improving",desc:f?"Drastically expands glycolytic buffering":"Major stimulus for VO2max expansion",color:"#f59e0b"}:s>=2.5?{label:"Impacting / Building",desc:f?"Improves anaerobic work tolerance":"Stimulates aerobic base & stroke volume",color:"#10b981"}:s>=1.5?{label:"Maintaining Base",desc:f?"Minor anaerobic speed maintenance":"Maintains aerobic fitness & mitochondrial density",color:"#00F0FF"}:{label:"Minor Recovery Stimulus",desc:"Active recovery flush with negligible debt",color:"#38bdf8"},b=w(e,!1),d=w(a,!0);return`
<div style="display:grid; grid-template-columns:1fr 1fr; gap:8px;">
      
<div style="background:rgba(0,0,0,0.3); border:1px solid rgba(255,255,255,0.06); border-radius:8px; padding:8px 10px;">
<div style="display:flex; justify-content:space-between; align-items:baseline; gap:4px;">
<span style="font-size:9.5px; font-weight:800; color:var(--text-muted); text-transform:uppercase; white-space:nowrap; letter-spacing:0.02em;">Aerobic TE</span>
<span style="font-size:15px; font-weight:700; color:${b.color}; font-family:'Space Grotesk',sans-serif; font-variant-numeric:tabular-nums; white-space:nowrap;">${e.toFixed(1)} <small style="font-size:9.5px; color:var(--text-muted); font-weight:500;">/ 5.0</small></span>
</div>
<div style="height:5px; background:rgba(255,255,255,0.08); border-radius:3px; overflow:hidden; margin:5px 0;">
<div style="height:100%; width:${Math.min(100,e/5*100)}%; background:${b.color}; border-radius:3px;"></div>
</div>
<div style="font-size:10.5px; font-weight:700; color:#fff;">${b.label}</div>
<div style="font-size:9.5px; color:var(--text-muted); line-height:1.3; margin-top:2px;">${b.desc}</div>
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
  `}function _parseActivityTimestampMs(t){if(typeof t=="number"&&Number.isFinite(t)&&t>0)return t>1e12?t:t*1e3;if(!t||typeof t!="string")return 0;const n=t.trim();if(!n)return 0;const o=n.includes(" ")&&!n.includes("T")?n.replace(" ","T"):n,e=new Date(o).getTime();return Number.isFinite(e)?e:0}function _formatClockHHMM(t){if(!t||!Number.isFinite(t))return"";const n=new Date(t);return isNaN(n.getTime())?"":`${String(n.getHours()).padStart(2,"0")}:${String(n.getMinutes()).padStart(2,"0")}`}function _coerceSetWeightKg(t){if(typeof t=="number"&&Number.isFinite(t))return t;const n=String(t??"").trim().toLowerCase();if(!n||/^(body(?:weight)?|bw)$/.test(n))return 0;const o=n.replace(/^2\s*[×x]\s*/i,"").replace(/kg$/i,"").trim(),e=parseFloat(o);return Number.isFinite(e)?e:0}const _BARBELL_FULL_BAR_IDS=new Set(["barbell_squat","barbell_bench_press","barbell_rdl","barbell_pendlay_row","barbell_floor_press","barbell_zercher_squat","barbell_z_press","hip_thrust_weighted"]);function _isBarbellExerciseId(t){const n=String(t||"").trim().toLowerCase();return!n||n.startsWith("landmine_")||n.startsWith("kb_")||n.startsWith("db_")?!1:_BARBELL_FULL_BAR_IDS.has(n)}function _resolveEffectiveGarminWeightKg(t,n,o,e=null){return o>0&&t>0&&_isBarbellExerciseId(n)&&(e===null||e>=o)?Math.round((t+o)*10)/10:t}function _parsePulseLogWindowMs(t,n,o){if(!t||typeof t!="string")return{startMs:0,endMs:0};const e=t.trim(),a=e.match(/^(\d{1,2}):(\d{2})$/);if(a&&n&&/^\d{4}-\d{2}-\d{2}$/.test(n)){const[b,d,s]=n.split("-").map(Number);let f=new Date(b,d-1,s,Number(a[1]),Number(a[2]),0,0).getTime();return o>0&&o-f>6*3600*1e3&&(f+=24*3600*1e3),{startMs:f,endMs:f+59999}}const w=_parseActivityTimestampMs(e);return w>0?{startMs:w,endMs:w+59999}:{startMs:0,endMs:0}}function _garminCategoryMatchesPulseEx(t,n){const o=String(t||"").toLowerCase(),e=String(n||"").toLowerCase();if(!o||!e)return 0;const a=[{g:/squat|lunge|split_squat|thruster/,p:/squat|lunge/},{g:/bench|chest_press|floor_press|push_up|pushup|dip/,p:/bench|floor_press|pushup|dip|chest/},{g:/deadlift|rdl|good_morning|hip_hinge|swing/,p:/rdl|deadlift|swing|hinge/},{g:/row|pull_up|pullup|chin_up|lat_pull|curl/,p:/row|pullup|chin|curl/},{g:/shoulder_press|overhead_press|military_press|z_press/,p:/press|z_press|ohp/}];let w=-1,b=-1;return a.forEach((d,s)=>{d.g.test(o)&&w===-1&&(w=s),d.p.test(e)&&b===-1&&(b=s)}),w===-1||b===-1?0:w===b?1:-1}function decodeGarminStrengthSets(t){const n=t&&Array.isArray(t.exercise_sets)?t.exercise_sets:[];if(!n.length)return null;let e=_parseActivityTimestampMs(t.rawDate||t.date);const a=[],w=[];for(let u=0;u<n.length;u++){const l=n[u];if(!l||typeof l!="object")continue;const T=String(l.set_type||l.setType||"").toUpperCase(),r=Number(l.duration||0),N=Math.round(r);if(T==="REST"){N>0&&w.push(N),e>0&&r>0&&(e+=r*1e3);continue}if(T!=="ACTIVE")continue;const m=_parseActivityTimestampMs(l.start_time||l.startTime),$=m>0?m:e,K=$>0&&r>0?$+r*1e3:$;$>0&&(e=K);const x=Number(l.weight||0),W=x>=1e3?Math.round(x/1e3*10)/10:x>0?Math.round(x*10)/10:0,k=l.reps!==void 0&&l.reps!==null?l.reps:l.repetitionCount,A=k!=null&&k!==""&&!isNaN(Number(k))&&Number(k)>=0?Math.round(Number(k)):null;let j=0;u+1<n.length&&n[u+1]&&String(n[u+1].set_type||n[u+1].setType||"").toUpperCase()==="REST"&&(j=Math.round(Number(n[u+1].duration||0))),a.push({setNum:a.length+1,weightKg:W,weightLabel:W>0?`${W}kg`:"Bodyweight",shortWeightLabel:W>0?`${W}kg`:"BW",durationSec:N,reps:A,exerciseId:l.exercise_id?String(l.exercise_id):"",exerciseName:l.exercise_name?String(l.exercise_name).replace(/_/g," "):"",exerciseCategory:l.exercise_category||l.category?String(l.exercise_category||l.category).replace(/_/g," "):"",role:l.role?String(l.role):"",pulseSetNum:l.pulse_set_num!==void 0&&l.pulse_set_num!==null?Number(l.pulse_set_num):null,pulseWeightKg:l.pulse_weight_kg!==void 0&&l.pulse_weight_kg!==null?Number(l.pulse_weight_kg):null,pulseReps:l.pulse_reps!==void 0&&l.pulse_reps!==null?Number(l.pulse_reps):null,pulseTime:l.pulse_time?String(l.pulse_time):"",garminEffectiveWeightKg:l.garmin_effective_weight_kg!==void 0&&l.garmin_effective_weight_kg!==null?Number(l.garmin_effective_weight_kg):null,garminBarOffsetKg:l.garmin_bar_offset_kg!==void 0&&l.garmin_bar_offset_kg!==null?Number(l.garmin_bar_offset_kg):0,weightMismatch:l.weight_mismatch&&typeof l.weight_mismatch=="object"?l.weight_mismatch:null,restAfterSec:j,startMs:$,endMs:K,startClock:$>0?_formatClockHHMM($):"",endClock:K>0?_formatClockHHMM(K):""})}if(!a.length)return null;const b=a.filter(u=>u.weightKg>0),d=b.length?Math.max(...b.map(u=>u.weightKg)):0,s=d>0?a.filter(u=>u.weightKg===d).length:0,f=w.length?Math.round(w.reduce((u,l)=>u+l,0)/w.length):0,y=a.reduce((u,l)=>u+l.durationSec,0),E=[];a.forEach(u=>{const l=u.weightKg>0?String(u.weightKg):"BW",T=E[E.length-1];T&&T.key===l?(T.count+=1,T.totalDur+=u.durationSec):E.push({key:l,weightKg:u.weightKg,count:1,totalDur:u.durationSec})});const I=E.map((u,l)=>{if(u.weightKg===0)return`${u.count}\xD7BW (${u.totalDur>=60?`${u.totalDur}s core hold`:`${u.totalDur}s`})`;const T=E[l+1];return T&&T.weightKg>0&&u.count<=2&&u.weightKg<=.78*T.weightKg?`${u.count}\xD7${u.weightKg}kg warm-up`:`${u.count}\xD7${u.weightKg}kg`});return{activeSets:a,activeCount:a.length,peakWeightKg:d,peakWeightCount:s,avgRestSec:f,totalTutSec:y,workingSummary:I.join(" \u2022 ")}}window.decodeGarminStrengthSets=decodeGarminStrengthSets;function alignGarminSetsWithPulse(t,n,o={}){const e=decodeGarminStrengthSets(t);if(!e||!e.activeSets.length||!n||!n.details||typeof n.details!="object")return null;const a=typeof isGarminBarbellPlateOnlyEnabled=="function"&&isGarminBarbellPlateOnlyEnabled()?20:0,w=o&&typeof o.barbellPlateOnlyOffsetKg=="number"&&Number.isFinite(o.barbellPlateOnlyOffsetKg)?o.barbellPlateOnlyOffsetKg:a,b=typeof getAllExercises=="function"?getAllExercises():[],d=String(t.rawDate||t.date||n.date||"").match(/\d{4}-\d{2}-\d{2}/),s=d?d[0]:"",f=[],y={};Object.entries(n.details).forEach(([i,p])=>{if(!p||!p.logged)return;const g=String(p.exercise_id||String(i||"").replace(/_(?:wu)?\d+$/,"")||"exercise");if(!y[g]){const ce=b.find(Q=>Q.id===g),ge=ce?ce.name:g.replace(/_/g," ").replace(/\b\w/g,Q=>Q.toUpperCase());y[g]={exId:g,exName:ge,items:[]},f.push(g)}const S=String(i).match(/_wu(\d+)$/),B=!!p.explicit_warmup||!!S,v=String(i).match(/_(\d+)$/),O=Number(p.warmup_num||(S?S[1]:y[g].items.length+1)),ie=B?0:Number(p.set_num||(v?v[1]:y[g].items.length+1)),re=B?O:1e3+ie;y[g].items.push({key:i,raw:p,setNum:ie,isExplicitWarmup:B,sortKey:re})});const E=[];let I=0;if(f.forEach(i=>{const p=y[i];p.items.sort((g,S)=>g.sortKey-S.sortKey),p.items.forEach(g=>{const S=g.raw,B=_parsePulseLogWindowMs(S.time,s,I);B.startMs>0&&(I=B.startMs);const v=_coerceSetWeightKg(S.weight),O=S.reps!==void 0&&S.reps!==null&&!isNaN(Number(S.reps))?Math.round(Number(S.reps)):0;E.push({idx:E.length,key:g.key,exerciseId:i,exerciseName:p.exName,setNum:g.setNum,isExplicitWarmup:g.isExplicitWarmup,weightKg:v,weightLabel:v>0?`${v}kg`:"BW",reps:O,timeStr:S.time||"",logMinStartMs:B.startMs,logMinEndMs:B.endMs,isWarmupFlag:!!(S.is_warmup||S.status==="warmup")})})}),!E.length)return null;const u=e.activeSets,l=u.length,T=E.length;function r(i,p){let g=0;if(i.endMs>0&&p.logMinStartMs>0){let v=0;i.endMs<p.logMinStartMs?v=p.logMinStartMs-i.endMs:i.endMs>p.logMinEndMs&&(v=i.endMs-p.logMinEndMs);const O=v/1e3;if(O>900)return-1/0;O<=15?g+=55:O<=45?g+=48:O<=90?g+=38:O<=180?g+=24:O<=360?g+=10:g+=-5-(O-360)/30,i.startMs>0&&p.logMinEndMs<i.startMs-3e4&&(g-=6)}else g+=20;const S=_resolveEffectiveGarminWeightKg(i.weightKg,p.exerciseId,w,p.weightKg);if(S===0&&p.weightKg===0)g+=30;else if(S>0&&p.weightKg>0){const v=Math.abs(S-p.weightKg),O=Math.min(S,p.weightKg)/Math.max(S,p.weightKg);v<=.5?g+=40:v<=2.5?g+=26:O>=.85?g+=14:O>=.65?g+=2:g-=28}else g-=15;if(i.reps!==null&&p.reps>0){const v=Math.abs(i.reps-p.reps);v===0?g+=20:v===1?g+=12:v===2?g+=5:v>=5&&(g-=6)}const B=_garminCategoryMatchesPulseEx(`${i.exerciseCategory} ${i.exerciseName}`,p.exerciseId);return B>0?g+=12:B<0&&(g-=8),g}const N=-18,m=Array.from({length:l+1},()=>new Array(T+1).fill(0)),$=Array.from({length:l+1},()=>new Array(T+1).fill(0));for(let i=1;i<=l;i++)m[i][0]=0,$[i][0]=1;for(let i=1;i<=T;i++)m[0][i]=m[0][i-1]+N,$[0][i]=2;for(let i=1;i<=l;i++)for(let p=1;p<=T;p++){const g=m[i-1][p],S=m[i][p-1]+N,B=r(u[i-1],E[p-1]),v=B>0?m[i-1][p-1]+B:-1/0;v>=g&&v>=S?(m[i][p]=v,$[i][p]=3):g>=S?(m[i][p]=g,$[i][p]=1):(m[i][p]=S,$[i][p]=2)}const K=new Array(l).fill(null),x=[];let W=l,k=T;for(;W>0||k>0;){const i=$[W][k];W>0&&k>0&&i===3?(K[W-1]=E[k-1],W--,k--):W>0&&(k===0||i===1)?W--:(x.unshift(E[k-1]),k--)}const A={},j=[];f.forEach(i=>{const p={exerciseId:i,exerciseName:y[i].exName,warmupSets:[],workingSets:[],extraSets:[],firstMatchedIdx:1/0,lastMatchedIdx:-1,workingWeightKg:0,firstPulseIsWarmup:y[i].items[0]?!!(y[i].items[0].raw.is_warmup||y[i].items[0].raw.status==="warmup"):!1};A[i]=p,j.push(p)});const F=u.map((i,p)=>{const g=K[p];if(!g)return{...i,garminIdx:p,role:"unmatched",pulseSet:null,weightMismatch:null,repDelta:null};const S=_resolveEffectiveGarminWeightKg(i.weightKg,g.exerciseId,w,g.weightKg),B=S!==i.weightKg?w:0,v=S>0?`${S}kg`:i.weightLabel,O=S>0?`${S}kg`:i.shortWeightLabel,ie=S>0&&g.weightKg>0&&Math.abs(S-g.weightKg)>2.5?{garminKg:S,rawPlatesKg:i.weightKg,barOffsetKg:B,pulseKg:g.weightKg}:null,re=i.reps!==null&&g.reps>0?i.reps-g.reps:null,ce=g.isExplicitWarmup?"warmup":"working",ge={...i,weightKg:S,weightLabel:v,shortWeightLabel:O,rawWatchWeightKg:i.weightKg,barOffsetKg:B,garminIdx:p,role:ce,exerciseId:g.exerciseId,exerciseName:g.exerciseName,pulseSet:g,weightMismatch:ie,repDelta:re},Q=A[g.exerciseId];return Q&&(g.isExplicitWarmup?Q.warmupSets.push(ge):(Q.workingSets.push(ge),p<Q.firstMatchedIdx&&(Q.firstMatchedIdx=p),p>Q.lastMatchedIdx&&(Q.lastMatchedIdx=p))),ge});j.forEach(i=>{const p=i.workingSets.map(g=>g.weightKg).filter(g=>g>0);if(p.length>0){const g=[...p].sort((S,B)=>S-B);i.workingWeightKg=g[Math.floor(g.length/2)]}else i.workingSets.length>0&&(i.workingWeightKg=i.workingSets[0].pulseSet.weightKg)});const U=[];F.forEach((i,p)=>{if(i.pulseSet)return;const g=j.find(B=>B.workingSets.length>0&&p>B.firstMatchedIdx&&p<B.lastMatchedIdx&&(B.workingWeightKg===0||Math.abs(_resolveEffectiveGarminWeightKg(i.weightKg,B.exerciseId,w,B.workingWeightKg)-B.workingWeightKg)<=2.5));if(g){const B=_resolveEffectiveGarminWeightKg(i.weightKg,g.exerciseId,w,g.workingWeightKg);B!==i.weightKg&&(i.rawWatchWeightKg=i.weightKg,i.barOffsetKg=w,i.weightKg=B,i.weightLabel=`${B}kg`,i.shortWeightLabel=`${B}kg`),i.role="extra_set",i.exerciseId=g.exerciseId,i.exerciseName=g.exerciseName,g.extraSets.push(i);return}const S=j.filter(B=>B.workingSets.length>0&&B.firstMatchedIdx>p).sort((B,v)=>B.firstMatchedIdx-v.firstMatchedIdx)[0];if(S){const B=F.slice(p+1,S.firstMatchedIdx).some(ie=>!!ie.pulseSet),v=_resolveEffectiveGarminWeightKg(i.weightKg,S.exerciseId,w,S.workingWeightKg),O=i.weightKg>0&&S.workingWeightKg>0&&v<=.78*S.workingWeightKg||i.weightKg===0&&S.workingWeightKg>0;if(!B&&O){v!==i.weightKg&&(i.rawWatchWeightKg=i.weightKg,i.barOffsetKg=w,i.weightKg=v,i.weightLabel=`${v}kg`,i.shortWeightLabel=`${v}kg`),i.role="warmup",i.exerciseId=S.exerciseId,i.exerciseName=S.exerciseName,S.warmupSets.push(i);return}}i.role="unmatched",U.push(i)});const G=j.filter(i=>i.warmupSets.length>0||i.workingSets.length>0||i.extraSets.length>0),J=G.map(i=>{const p=i.warmupSets.length,S=i.workingSets.concat(i.extraSets).length,B=i.workingWeightKg>0?`${i.workingWeightKg}kg`:"BW",v=i.workingSets.map(re=>re.pulseSet&&re.pulseSet.reps>0?re.pulseSet.reps:null).filter(re=>re!==null),O=v.length?` (${v.join(",")}r)`:"",ie=[];return p>0&&ie.push(`${p} WU`),S>0&&ie.push(`${S}\xD7${B}${O}`),`${i.exerciseName}: ${ie.join(" + ")}`});F.forEach(i=>{i.pulseSet&&(i.exerciseId=i.pulseSet.exerciseId,i.exerciseName=i.pulseSet.exerciseName)});const D=F.filter(i=>i.role==="working").length,L=F.filter(i=>i.role==="warmup").length,R=F.filter(i=>i.role==="extra_set").length,P=F.some(i=>i.reps!==null),ee=F.reduce((i,p)=>i+(p.reps||0),0),V=Number(t.total_reps||0)>0?Number(t.total_reps):P?ee:null,Z=E.reduce((i,p)=>i+(p.reps||0),0),te=V!==null&&V>Z&&L+R+U.length>0?V-Z:0;return{decoded:e,annotatedSets:F,exerciseGroups:G,unmatchedSets:U,unmatchedPulse:x,matchedCount:D,warmupCount:L,extraCount:R,hasPerSetGarminReps:P,garminTotalReps:V,pulseTotalReps:Z,inferredWarmupReps:te,matchedSummary:J.join(" \u2022 ")}}window.alignGarminSetsWithPulse=alignGarminSetsWithPulse;function _buildAlignedFromBackendEnrichedSets(t,n){if(!n||!Array.isArray(n.activeSets)||!n.activeSets.length||!n.activeSets.some(r=>r.exerciseId&&r.role))return null;const e={},a=[],w=[],b=[];n.activeSets.forEach((r,N)=>{const m=r.exerciseId||"",$=r.exerciseName||(m?m.replace(/_/g," ").replace(/\b\w/g,U=>U.toUpperCase()):""),K=r.role||(m?"working":"unmatched");let x=null,W=null;if(K==="working"&&m){const U=r.pulseReps!==null?r.pulseReps:r.reps!==null?r.reps:0;x={exerciseId:m,exerciseName:$,setNum:r.pulseSetNum||1,weightKg:r.pulseWeightKg!==null?r.pulseWeightKg:r.weightKg,reps:U,timeStr:r.pulseTime||""},r.reps!==null&&U>0&&(W=r.reps-U)}const k=r.weightMismatch?{garminKg:r.weightMismatch.garminKg??r.weightMismatch.garmin_kg,pulseKg:r.weightMismatch.pulseKg??r.weightMismatch.pulse_kg,barOffsetKg:Number(r.weightMismatch.barOffsetKg??r.weightMismatch.bar_offset_kg??0)||0,rawPlatesKg:r.weightMismatch.rawPlatesKg??r.weightMismatch.garmin_raw_plates_kg??null}:null,A=r.garminEffectiveWeightKg!==null&&r.garminEffectiveWeightKg>0?r.garminEffectiveWeightKg:k&&k.garminKg>0?k.garminKg:r.weightKg,j=Number(r.barOffsetKg||r.garminBarOffsetKg||k&&k.barOffsetKg||0)||0,F={...r,weightKg:A,weightLabel:A>0?`${A}kg`:r.weightLabel,shortWeightLabel:A>0?`${A}kg`:r.shortWeightLabel,rawWatchWeightKg:r.weightKg,barOffsetKg:j,garminIdx:N,role:K,exerciseId:m,exerciseName:$,pulseSet:x,repDelta:W,weightMismatch:k};b.push(F),m&&(K==="warmup"||K==="working"||K==="extra_set")?(e[m]||(e[m]={exerciseId:m,exerciseName:$,warmupSets:[],workingSets:[],extraSets:[],workingWeightKg:0},a.push(e[m])),K==="warmup"?e[m].warmupSets.push(F):K==="extra_set"?e[m].extraSets.push(F):e[m].workingSets.push(F)):w.push(F)});const d=a.map(r=>{const N=r.workingSets.map(A=>A.weightKg).filter(A=>A>0).sort((A,j)=>A-j);r.workingWeightKg=N.length?N[Math.floor(N.length/2)]:r.workingSets[0]?.pulseSet?.weightKg||0;const m=r.warmupSets.length,$=r.workingSets.length+r.extraSets.length,K=r.workingWeightKg>0?`${r.workingWeightKg}kg`:"BW",x=r.workingSets.map(A=>A.pulseSet&&A.pulseSet.reps>0?A.pulseSet.reps:null).filter(A=>A!==null),W=x.length?` (${x.join(",")}r)`:"",k=[];return m>0&&k.push(`${m} WU`),$>0&&k.push(`${$}\xD7${K}${W}`),`${r.exerciseName}: ${k.join(" + ")}`}),s=b.filter(r=>r.role==="working").length,f=b.filter(r=>r.role==="warmup").length,y=b.filter(r=>r.role==="extra_set").length,E=b.some(r=>r.reps!==null),I=b.reduce((r,N)=>r+(N.reps||0),0),u=Number(t.total_reps||0)>0?Number(t.total_reps):E?I:null,l=b.reduce((r,N)=>r+(N.pulseSet&&N.pulseSet.reps||0),0),T=u!==null&&u>l&&f+y+w.length>0?u-l:0;return{decoded:n,annotatedSets:b,exerciseGroups:a,unmatchedSets:w,unmatchedPulse:[],matchedCount:s,warmupCount:f,extraCount:y,hasPerSetGarminReps:E,garminTotalReps:u,pulseTotalReps:l,inferredWarmupReps:T,matchedSummary:t.matched_exercises_summary||d.join(" \u2022 ")}}function _isEmptyGhostSessionEntry(t){return!(!t||typeof t!="object"||t.conditioningDrill&&typeof t.conditioningDrill=="object"||Number(t.setsLogged||0)>0||t.details&&typeof t.details=="object"&&Object.values(t.details).some(o=>o&&typeof o=="object"&&o.logged!==!1))}function groupBackToBackActivities(t,n=null){const o=Array.isArray(t)?t.filter(Boolean):[];if(o.length<=1)return o.map(d=>({...d}));const e=o.map((d,s)=>{const f=_parseActivityTimestampMs(d.rawDate||d.date),y=Number(d.durationMin??d.duration_min??0)||0,E=f>0&&y>0?f+y*6e4:f,u=`${d.name||""} ${d.activity_type_key||""}`.toLowerCase().includes("strength"),l=!!(n&&typeof n.get=="function"&&d.id!=null&&n.get(String(d.id)));return{act:d,idx:s,startMs:f,endMs:E,durMin:y,isStrength:u,hasMatch:l}}),a=new Map,w=new Set;e.forEach(d=>{if(!(d.durMin>0&&d.durMin<=15)||d.isStrength||d.hasMatch||!(d.startMs>0))return;const s=e.filter(f=>{if(f.idx===d.idx||f.startMs<=d.startMs||f.durMin<=d.durMin)return!1;const y=(f.startMs-d.endMs)/6e4;return y>=-3&&y<=15}).sort((f,y)=>f.startMs-y.startMs);if(s.length>0){const f=s[0];a.has(f.idx)||a.set(f.idx,[]),a.get(f.idx).push(d.act),w.add(d.idx)}});const b=[];return e.forEach(d=>{if(w.has(d.idx))return;const s={...d.act};if(a.has(d.idx)){const f=a.get(d.idx).slice().sort((y,E)=>_parseActivityTimestampMs(y.rawDate||y.date)-_parseActivityTimestampMs(E.rawDate||E.date));s._pairedWarmups=f}b.push(s)}),b}function renderHistoryList(){const t=document.getElementById("trainViewHistory");if(!t)return;const n=typeof recentActivitiesData<"u"&&Array.isArray(recentActivitiesData)?recentActivitiesData:window.BAKED_LIVE_STATE&&window.BAKED_LIVE_STATE.garmin&&Array.isArray(window.BAKED_LIVE_STATE.garmin.recent_activities)?window.BAKED_LIVE_STATE.garmin.recent_activities:[],o=document.getElementById("btnTrainHistory");o&&(o.innerText=`History (${n.length})`);const e=typeof escapeHtml=="function"?escapeHtml:(s=>String(s??"").replace(/[&<>"']/g,f=>({"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;","'":"&#39;"})[f]));t.innerHTML="";const w=(typeof window<"u"&&window.BAKED_LIVE_STATE&&Array.isArray(window.BAKED_LIVE_STATE.session_history)?window.BAKED_LIVE_STATE.session_history:[]).filter(_isEmptyGhostSessionEntry).length;if(w>0){const s=document.createElement("div");s.style.cssText="margin-bottom:8px; padding:8px 10px; border-radius:10px; background:rgba(245,158,11,0.1); border:1px solid rgba(245,158,11,0.35); display:flex; justify-content:space-between; align-items:center; gap:8px; flex-wrap:wrap;",s.innerHTML=`<span style="font-size:11px; font-weight:700; color:#fde68a;">\u{1F9F9} ${w} empty 0-set session draft${w===1?"":"s"} found</span><button type="button" onclick="pruneEmptyGhostSessions()" style="padding:4px 9px; font-size:10.5px; font-weight:800; border-radius:6px; border:1px solid rgba(245,158,11,0.5); background:rgba(245,158,11,0.2); color:#fde68a; cursor:pointer;">Clean Up</button>`,t.appendChild(s)}const b=typeof buildGarminPulseMatchMap=="function"?buildGarminPulseMatchMap(n):null;groupBackToBackActivities(n,b).forEach(s=>{const f=typeof formatActivityDisplay=="function"?formatActivityDisplay(s):{isToday:!1,displayDate:s.date||""},y=f.isToday,E=f.displayDate,I=typeof getEgmWorkoutBreakdown=="function"?getEgmWorkoutBreakdown(s,y):{recoveryPill:"",primaryTakeaway:"",achievements:[],stressors:[],recoveryProtocol:[]},u=getGarminHrZoneBreakdown(s),l=Array.isArray(s.hr_samples)&&s.hr_samples.length>=5,T=l?"OPTICAL SENSOR STREAM (GARMIN)":"OPTICAL SENSOR MODEL",r=b?b.get(String(s.id))||null:typeof getMatchedPulseSessionForGarmin=="function"?getMatchedPulseSessionForGarmin(s,n):null,N=decodeGarminStrengthSets(s),m=N&&r?alignGarminSetsWithPulse(s,r):N?_buildAlignedFromBackendEnrichedSets(s,N):null,$=r?String(r.id||r.client_event_id||""):"",K=r?String(r.dateStr||String(r.date||"").slice(0,10)):"";let x="",W=[];if(r){let z=r.title||"";z||(r.preset==="gym"?z="Option A: Heavy Barbell Strength & Hinge":r.preset==="combat"?z="Option B: Hybrid Work Capacity Circuit":z="Pulse Strength Session");const ne=[s.total_sets?`${s.total_sets} Garmin Sets`:r.setsLogged?`${r.setsLogged} Sets Logged`:"",s.avgHr?`${s.avgHr} bpm HR`:"",s.calories?`${s.calories} kcal`:""].filter(Boolean).join(" \u2022 ");let ae="";if(r.details&&typeof r.details=="object"){const Y={},se=[],fe=typeof getAllExercises=="function"?getAllExercises():[];Object.entries(r.details).forEach(([_,M])=>{if(!M||!M.logged)return;const H=M.exercise_id||String(_||"").replace(/_(?:wu)?\d+$/,"")||"exercise";if(!Y[H]){const be=fe.find(ye=>ye.id===H);Y[H]={exId:H,name:be?be.name:H.replace(/_/g," ").replace(/\b\w/g,ye=>ye.toUpperCase()),sets:[],plainSets:[]},se.push(H)}const X=String(_).match(/_wu(\d+)$/),q=!!M.explicit_warmup||!!X,C=String(_).match(/_(\d+)$/),c=Number(M.warmup_num||(X?X[1]:Y[H].sets.length+1)),le=q?0:Number(M.set_num||(C?C[1]:Y[H].sets.length+1)),oe=q?c:1e3+le,de=M.weight==="Bodyweight"||M.weight==="Body"||M.weight===0||M.weight==="0",ue=de?0:Number(String(M.weight??"").replace(/^2\s*[×x]\s*/i,"").replace(/kg$/i,"")),pe=!de&&M.weight!==void 0&&M.weight!==null&&M.weight!==""?`${M.weight}kg`:de?"BW":"",me=Number(M.reps||0),xe=`${me}r`,he=pe?`${pe} \xD7 ${xe}`:xe;Y[H].sets.push({detailKey:_,sortKey:oe,isExplicitWu:q,wNum:Number.isFinite(ue)?ue:0,rNum:Number.isFinite(me)?me:0,labelStr:he}),Y[H].plainSets.push(q?`WU ${he}`:he)});const h=se.map(_=>Y[_]);W=h.map(_=>`${e(_.name)} (${e(_.plainSets.join(", "))})`),h.length>0&&(ae=`
<div style="margin-top:6px; display:grid; grid-template-columns:repeat(auto-fit, minmax(180px, 1fr)); gap:4px; font-size:10.5px;">
              ${h.map(_=>{_.sets.sort((C,c)=>C.sortKey-c.sortKey);const M=m&&Array.isArray(m.exerciseGroups)?m.exerciseGroups.find(C=>C.exerciseId===_.exId):null,H={};M&&Array.isArray(M.workingSets)&&M.workingSets.forEach(C=>{C.weightMismatch&&C.pulseSet&&C.pulseSet.key&&(H[C.pulseSet.key]=C.weightMismatch.garminKg)});const X=M&&Array.isArray(M.warmupSets)?M.warmupSets.filter(C=>!C.pulseSet).map(C=>{const c=C.weightKg>0?`${C.weightKg}kg`:"BW",le=C.reps!==null?` \xD7 ${C.reps}r`:"";return`<span title="Warm-up recorded on Garmin watch" style="display:inline-flex; align-items:center; gap:2px; font-size:9.5px; font-family:var(--font-mono); font-weight:700; padding:1px 5px; border-radius:4px; background:rgba(245,158,11,0.16); border:1px solid rgba(245,158,11,0.45); color:#fbbf24;">\u{1F525} WU ${e(c)}${e(le)} \u231A</span>`}).join(""):"",q=_.sets.map(C=>{const c=H[C.detailKey]!==void 0?String(H[C.detailKey]):"",le=c!=="",oe=C.isExplicitWu?"background:rgba(245,158,11,0.16); border:1px solid rgba(245,158,11,0.45); color:#fbbf24;":le?"background:rgba(245,158,11,0.14); border:1px solid rgba(245,158,11,0.55); color:#fde68a;":"background:rgba(0,229,255,0.08); border:1px solid rgba(0,229,255,0.22); color:var(--cyan);",de=C.isExplicitWu?"\u{1F525} WU ":"";return`<button type="button" data-sess-id="${e($)}" data-sess-date="${e(K)}" data-detail-key="${e(C.detailKey)}" data-ex-name="${e(_.name)}" data-weight="${e(C.wNum)}" data-reps="${e(C.rNum)}" data-watch-weight="${e(c)}" onclick="openEditHistorySetModal(this.dataset.sessId, this.dataset.sessDate, this.dataset.detailKey, this.dataset.exName, Number(this.dataset.weight), Number(this.dataset.reps), this.dataset.watchWeight)" title="Tap to edit weight or reps" style="cursor:pointer; font-family:var(--font-mono); font-size:10px; font-weight:700; padding:1px 5px; border-radius:4px; ${oe}">${de}${e(C.labelStr)} \u270E</button>`}).join("");return`
<div style="background:rgba(255,255,255,0.03); border:1px solid rgba(255,255,255,0.06); border-radius:6px; padding:5px 7px;">
<div style="font-weight:700; color:#fff; margin-bottom:4px;">${e(_.name)}</div>
<div style="display:flex; flex-wrap:wrap; gap:4px; align-items:center;">${X}${q}</div>
</div>
              `}).join("")}
</div>
          `)}else if(r.conditioningDrill){const Y=r.conditioningDrill,se=Y.totalSeconds?`${Math.round(Y.totalSeconds/60)}m`:"";ae=`
<div style="margin-top:6px; font-size:10.5px; background:rgba(255,255,255,0.03); border:1px solid rgba(255,255,255,0.06); border-radius:6px; padding:4px 8px;">
<span style="font-weight:700; color:#fff;">${e(Y.name||"Conditioning")}:</span>
<span style="color:var(--cyan); font-family:var(--font-mono); font-size:10px; margin-left:4px;">${e(String(Y.format||"interval").toUpperCase())} \u2022 ${Y.roundsCompleted||Y.rounds||1} rounds ${se?`(${se})`:""}</span>
</div>
        `}x=`
<div style="margin:6px 0 8px; padding:8px 10px; background:rgba(16,185,129,0.08); border:1px solid rgba(16,185,129,0.3); border-radius:8px;">
<div style="display:flex; justify-content:space-between; align-items:center; flex-wrap:wrap; gap:4px;">
<div style="display:flex; align-items:center; gap:6px;">
<span style="font-size:9.5px; font-weight:800; background:rgba(16,185,129,0.22); border:1px solid #10b981; color:#10b981; padding:2px 6px; border-radius:4px; letter-spacing:0.04em;">\u{1F517} MATCHED WITH PULSE</span>
<span style="font-size:11.5px; font-weight:800; color:#fff;">${e(z)}</span>
</div>
            <div style="display:flex; align-items:center; gap:6px; flex-wrap:wrap;">
              ${ne?`<span style="font-size:10px; color:var(--text-muted); font-family:var(--font-mono);">${e(ne)}</span>`:""}
              <button type="button" class="header-pill-btn" data-act-id="${e(s.id)}" onclick="unlinkGarminPulseMatch(this.dataset.actId)" title="Unlink Pulse session from this Garmin recording" style="padding:1px 6px; font-size:9.5px; background:rgba(255,255,255,0.06); border:1px solid rgba(255,255,255,0.14); color:var(--text-secondary); cursor:pointer;">\u2715 Unlink</button>
            </div>
</div>
          ${ae}
</div>
      `}let k="";if(N){const z=N.avgRestSec>0?` \u2022 Avg Rest ${N.avgRestSec}s`:"";let ne="",ae=N.workingSummary,Y="";if(m){const se=[`${m.matchedCount} Matched`];m.warmupCount>0&&se.push(`${m.warmupCount} Warm-up${m.warmupCount===1?"":"s"}`),m.extraCount>0&&se.push(`${m.extraCount} Extra`),ne=`${N.activeCount} Active Sets \u2022 ${se.join(" + ")}${z}`,ae=m.matchedSummary||N.workingSummary;const fe=(c,le="")=>{const oe=c.startClock&&c.endClock?`${c.startClock}\u2013${c.endClock}`:"",de=c.restAfterSec>0?` \u2022 ${c.restAfterSec}s Rest`:"",ue=c.exerciseName||le||c.pulseSet&&c.pulseSet.exerciseName||"";if(c.role==="warmup")return`
<div style="background:rgba(245,158,11,0.08); border:1px solid rgba(245,158,11,0.32); border-radius:6px; padding:5px 7px; font-size:10px; font-family:var(--font-mono);">
<div style="display:flex; justify-content:space-between; align-items:center; gap:4px; flex-wrap:wrap;">
<strong style="color:#fbbf24;">\u{1F525} ${ue?`${e(ue)} \u2022 `:""}WARM-UP (G${c.setNum}): ${c.weightKg===0?"BW":e(c.weightLabel)}</strong>
${c.reps!==null?`<span style="color:#fbbf24; font-weight:700;">\u231A ${e(c.reps)}r</span>`:'<span style="color:#fbbf24; font-weight:700;">Unlogged</span>'}
</div>
<div style="color:var(--text-muted); margin-top:2px;">
${oe?`${e(oe)} \u2022 `:""}${c.durationSec}s TUT${de}
</div>
</div>`;if(c.pulseSet){const pe=c.pulseSet,me=c.reps!==null?c.repDelta===0?`<span style="color:#10b981; font-weight:700;">\u231A ${e(c.reps)}r \u2713</span>`:`<span style="color:#fbbf24; font-weight:700;">\u231A ${e(c.reps)}r vs \u{1F4F1} ${e(pe.reps)}r</span>`:"",xe=c.weightMismatch?`<div style="margin-top:3px; display:flex; align-items:center; justify-content:space-between; gap:6px; flex-wrap:wrap; color:#fbbf24; font-weight:700;">
<span>\u26A0\uFE0F Watch ${e(c.weightMismatch.garminKg)}kg${c.barOffsetKg>0?" (incl. +20kg bar)":""} vs App ${e(c.weightMismatch.pulseKg)}kg</span>
${r&&pe.key?`<button type="button" data-sess-id="${e($)}" data-sess-date="${e(K)}" data-detail-key="${e(pe.key)}" data-watch-wt="${e(c.weightMismatch.garminKg)}" data-reps="${e(pe.reps)}" onclick="quickApplyWatchWeightToPulseSet(this.dataset.sessId, this.dataset.sessDate, this.dataset.detailKey, Number(this.dataset.watchWt), Number(this.dataset.reps))" style="cursor:pointer; font-family:var(--font-mono); font-size:9.5px; font-weight:800; padding:2px 6px; border-radius:4px; background:rgba(245,158,11,0.22); border:1px solid rgba(245,158,11,0.55); color:#fde68a;">\u26A1 Use Watch ${e(c.weightMismatch.garminKg)}kg</button>`:""}
</div>`:"",he=c.barOffsetKg>0&&!c.weightMismatch?'<span title="Garmin plate weight + 20kg barbell offset" style="color:var(--cyan); font-size:9px; font-weight:700;">(+20kg bar)</span>':"";return`
<div style="background:rgba(16,185,129,0.06); border:1px solid rgba(16,185,129,0.24); border-radius:6px; padding:5px 7px; font-size:10px; font-family:var(--font-mono);">
<div style="display:flex; justify-content:space-between; align-items:center; gap:4px; flex-wrap:wrap;">
<strong style="color:#fff;">${ue?`${e(ue)} \u2022 `:""}Set ${e(pe.setNum)} (G${c.setNum}): ${c.weightKg===0?"BW":e(c.weightLabel)} \xD7 ${e(pe.reps)}r ${he}</strong>
${me}
</div>
<div style="color:var(--text-muted); margin-top:2px;">
${oe?`${e(oe)} \u2022 `:""}${c.durationSec}s TUT${de}${pe.timeStr?` \u2022 \u{1F4F1} ${e(pe.timeStr)}`:""}
</div>
${xe}
</div>`}return`
<div style="background:rgba(255,255,255,0.03); border:1px solid rgba(255,255,255,0.1); border-radius:6px; padding:5px 7px; font-size:10px; font-family:var(--font-mono);">
<div style="display:flex; justify-content:space-between; align-items:center; gap:4px;">
<strong style="color:#cbd5e1;">${ue?`${e(ue)} \u2022 `:""}${c.role==="extra_set"?"Extra Set":"Unmatched"} (G${c.setNum}): ${c.weightKg===0?"BW Hold":e(c.weightLabel)}</strong>
${c.reps!==null?`<span style="color:var(--primary); font-weight:700;">\u231A ${e(c.reps)}r</span>`:""}
</div>
<div style="color:var(--text-muted); margin-top:2px;">
${oe?`${e(oe)} \u2022 `:""}${c.durationSec}s TUT${de}
</div>
</div>`},h=m.exerciseGroups.map(c=>{const le=[...c.warmupSets,...c.workingSets,...c.extraSets].sort((oe,de)=>oe.garminIdx-de.garminIdx);return`
<div style="margin-bottom:8px;">
<div style="font-size:10.5px; font-weight:800; color:#e2e8f0; margin-bottom:4px; display:flex; justify-content:space-between; align-items:center;">
<span>\u{1F3CB}\uFE0F ${e(c.exerciseName)}</span>
<span style="font-size:9.5px; color:var(--text-muted); font-family:var(--font-mono);">${c.warmupSets.length>0?`${c.warmupSets.length} WU + `:""}${c.workingSets.length+c.extraSets.length} working</span>
</div>
<div style="display:grid; grid-template-columns:repeat(auto-fit, minmax(185px, 1fr)); gap:5px;">
${le.map(oe=>fe(oe,c.exerciseName)).join("")}
</div>
</div>`}).join(""),_=[];m.exerciseGroups.forEach(c=>{[...c.warmupSets,...c.workingSets,...c.extraSets].forEach(le=>{_.push({...le,_grpName:c.exerciseName})})});const M=_.filter(c=>c.pulseSet&&c.pulseSet.key&&(c.weightMismatch||c.reps!==null&&c.repDelta!==0));let H="";M.length>0&&r&&(typeof window<"u"&&(window._garminDiffRegistry||(window._garminDiffRegistry={}),window._garminDiffRegistry[String(s.id)]={actId:String(s.id),sessionId:$,sessionDate:K,title:s.subTitle||s.sub_title||s.name||sessionName||"Workout",items:M.map(c=>({detailKey:c.pulseSet.key,exerciseName:c.exerciseName||c._grpName||c.pulseSet.exerciseName||c.pulseSet.key,setNum:c.pulseSet.setNum,pulseWeight:Number(c.weightMismatch?c.weightMismatch.pulseKg:c.weightKg||0),watchWeight:Number(c.weightMismatch?c.weightMismatch.garminKg:c.weightKg||0),pulseReps:Number(c.pulseSet.reps||0),watchReps:c.reps!==null?Number(c.reps):Number(c.pulseSet.reps||0)}))}),H=`
<div style="margin-top:6px;">
<button type="button" data-act-id="${e(s.id)}" onclick="openGarminDiffReviewModal(this.dataset.actId)" style="width:100%; padding:6px 10px; border-radius:7px; border:1px solid rgba(245,158,11,0.55); background:rgba(245,158,11,0.16); color:#fde68a; font-size:11px; font-weight:800; cursor:pointer;">\u26A1 Review ${M.length} Watch ${M.length===1?"Diff":"Diffs"} (1-Tap Sync)</button>
</div>`);const X=m.unmatchedSets.length>0?`
<div style="margin-bottom:6px;">
<div style="font-size:10px; font-weight:800; color:var(--text-muted); margin-bottom:4px;">Other Watch Sets</div>
<div style="display:grid; grid-template-columns:repeat(auto-fit, minmax(185px, 1fr)); gap:5px;">
${m.unmatchedSets.map(fe).join("")}
</div>
</div>`:"",q=[];m.garminTotalReps!==null&&q.push(`\u231A ${m.garminTotalReps} Garmin reps`),q.push(`\u{1F4F1} ${m.pulseTotalReps} Pulse reps`),m.inferredWarmupReps>0&&q.push(`\u{1F525} ~${m.inferredWarmupReps} warm-up/unlogged reps`);const C=`
<div style="margin-top:6px; padding:6px 8px; background:rgba(16,185,129,0.08); border:1px solid rgba(16,185,129,0.25); border-radius:6px; font-size:10.5px; color:#d1fae5; font-family:var(--font-mono);">
<strong style="color:#10b981;">\u{1F517} Rep Reconciliation:</strong> ${e(q.join(" \u2022 "))}
</div>`;Y=`${h}${X}${C}${H||""}`}else{const se=N.peakWeightKg>0?`Peak Load ${N.peakWeightKg}kg (${N.peakWeightCount} working ${N.peakWeightCount===1?"set":"sets"})`:"Bodyweight / Core";ne=`${N.activeCount} Active Sets \u2022 ${se}${z}`;const fe=W.length>0?`<div style="margin-top:6px; padding:6px 8px; background:rgba(16,185,129,0.08); border:1px solid rgba(16,185,129,0.25); border-radius:6px; font-size:10.5px; color:#d1fae5;">
<strong style="color:#10b981;">\u{1F517} Pulse Rep Cross-Reference:</strong> ${W.join(" \u2022 ")}
</div>`:"";Y=`
<div style="display:grid; grid-template-columns:repeat(auto-fit, minmax(175px, 1fr)); gap:5px;">
                ${N.activeSets.map(h=>`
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
              ${fe}`}k=`
<div style="margin:6px 0 8px; background:rgba(0,229,255,0.06); border:1px solid rgba(0,229,255,0.24); border-radius:9px; padding:8px 10px;">
          
<div style="font-size:10.5px; font-weight:800; color:var(--cyan); letter-spacing:0.02em;">
            \u231A GARMIN F\u0112NIX 8 SET TELEMETRY: <span style="color:#fff;">${e(ne)}</span>
</div>
<div style="font-size:10px; color:var(--text-muted); margin-top:3px; font-family:var(--font-mono);">
            ${e(ae)}
</div>
          
<details style="margin-top:6px; background:rgba(0,0,0,0.28); border:1px solid rgba(255,255,255,0.07); border-radius:7px; overflow:hidden;">
<summary style="font-size:10.5px; font-weight:700; color:var(--text-secondary); padding:6px 9px; cursor:pointer; list-style:none; display:flex; justify-content:space-between; align-items:center;">
<span>\u{1F52C} View All ${N.activeCount} Garmin Watch Sets &amp; Rest Intervals (${N.totalTutSec}s TUT)</span>
<span style="color:var(--text-muted);">\u25BE</span>
</summary>
<div style="padding:8px 9px; border-top:1px solid rgba(255,255,255,0.06);">
              ${Y}
</div>
</details>
</div>
      `}const A=s.subTitle||s.sub_title||s.name||"Workout",j=/^(cardio|indoor_cardio|cardio_training|hiit|hiit_training|strength|strength_training|fitness_equipment)$/i.test(String(A).trim()),F=!!(s.user_notes&&String(s.user_notes).trim()||!j),U=j&&r&&r.title?`${r.title} (Garmin ${A})`:A,G=s.source==="manual_app_entry",J=!r&&!G&&typeof getUnclaimedPulseSessionsForActivity=="function"?getUnclaimedPulseSessionsForActivity(s,n,b):[],D=J.length>0?`<button type="button" class="header-pill-btn" data-act-id="${e(s.id)}" data-session-key="${e(J[0]._matchKey)}" onclick="linkGarminPulseMatch(this.dataset.actId, this.dataset.sessionKey)" title="Link ${e(J[0].title||"Pulse Workout")}" style="padding:3px 8px; font-size:11px; background:rgba(16,185,129,0.12); border:1px solid rgba(16,185,129,0.35); color:#10b981; cursor:pointer;">\u{1F517} Link Pulse</button>`:"",L=!G&&!F&&!r?`<button type="button" class="header-pill-btn" data-act-id="${e(s.id)}" onclick="openAnnotateModal(this.dataset.actId)" style="padding:3px 8px; font-size:11px; background:rgba(0,229,255,0.12); border:1px solid rgba(0,229,255,0.35); color:var(--primary); cursor:pointer;">\u{1F3F7}\uFE0F Tag Activity</button>`:"",R=G?`<button type="button" class="header-pill-btn" data-act-id="${e(s.id)}" onclick="deleteHistoryActivity(this.dataset.actId)" title="Delete this logged entry" style="padding:3px 8px; font-size:11px; background:rgba(239,68,68,0.12); border:1px solid rgba(239,68,68,0.35); color:#fca5a5; cursor:pointer;">\u{1F5D1} Delete</button>`:"",P=Array.isArray(s._pairedWarmups)?s._pairedWarmups:[],ee=P.reduce((z,ne)=>z+(Number(ne.durationMin??ne.duration_min??0)||0),0),V=P.reduce((z,ne)=>z+(Number(ne.calories||0)||0),0),Z=s.durationMin??s.duration_min??0,te=P.length>0?`${Number((Number(Z||0)+ee).toFixed(1))} min (${Math.round(ee)}m WU + ${Z}m)`:`${Z} min`,i=(Number(s.calories||0)||0)+V,p=P.length>0?`<span style="font-size:10px; font-weight:800; background:rgba(245,158,11,0.14); border:1px solid rgba(245,158,11,0.38); color:#fbbf24; padding:1px 6px; border-radius:4px;">\u{1F525} +${Math.round(ee)}m Warm-Up Paired</span>`:"",g=P.length>0?`
<details style="margin:6px 0; background:rgba(245,158,11,0.06); border:1px solid rgba(245,158,11,0.24); border-radius:8px; overflow:hidden;">
<summary style="padding:6px 9px; font-size:10.5px; font-weight:700; color:#fde68a; cursor:pointer; list-style:none; display:flex; justify-content:space-between; align-items:center;">
<span>\u{1F525} Paired Pre-Workout Warm-Up (${P.length} block \u2022 +${Math.round(ee)}m \u2022 +${V} kcal)</span>
<span>\u25BE</span>
</summary>
<div style="padding:6px 9px; border-top:1px solid rgba(245,158,11,0.16); display:flex; flex-direction:column; gap:5px;">
${P.map(z=>{const ne=z.subTitle||z.sub_title||z.name||"Warm-Up",ae=z.durationMin??z.duration_min??0,Y=z.calories||0,se=z.avgHr??z.avg_hr??null;return`<div style="display:flex; justify-content:space-between; align-items:center; gap:6px; font-size:10.5px; color:#e2e8f0; flex-wrap:wrap;">
<span><strong>${e(ne)}</strong> \u2022 ${ae} min \u2022 ${Y} kcal${se?` \u2022 ${se} bpm`:""}</span>
<button type="button" class="header-pill-btn" data-act-id="${e(z.id)}" onclick="openAnnotateModal(this.dataset.actId)" style="padding:2px 6px; font-size:10px; background:rgba(255,255,255,0.06); border:1px solid rgba(255,255,255,0.14); color:var(--text-secondary);">Annotate \u270E</button>
</div>`}).join("")}
</div>
</details>
      `:"",S=s.avgHr??s.avg_hr??null,B=s.maxHr??s.max_hr??null,v=Number(s.aerobicTe??s.aerobic_te??0),O=Number(s.anaerobicTe??s.anaerobic_te??0),ie=/walk|run|ruck|hike/i.test(`${s.name||""} ${A} ${s.activity_type_key||""}`),re=s.steps?Number(s.steps):ie&&Z?Math.round(Number(Z)*91.5):0,ce=s.distance_miles?Number(s.distance_miles):re>0?Number((re/1810).toFixed(2)):0,ge=ie&&re>0?`<span>\u2022</span><span style="color:var(--cyan); font-weight:700;">\u{1F463} ${re.toLocaleString()} activity steps${ce>0?` (${ce} mi)`:""}</span>`:"",Q=document.createElement("div");Q.className=`history-card ${y?"today-highlight":""}`,Q.style.background=y?"#141a24":"#11141c",Q.style.border=y?"1px solid rgba(0, 229, 255, 0.4)":"1px solid rgba(255,255,255,0.08)",Q.style.borderRadius="14px",Q.style.padding="12px 14px",Q.innerHTML=`
      
<div class="history-top-row" style="display:flex; justify-content:space-between; align-items:flex-start; margin-bottom:6px;">
<div>
<div class="history-title" style="font-size:14px; font-weight:800; color:#fff; display:flex; align-items:center; gap:6px; flex-wrap:wrap;">
            ${e(U)}
            ${p}
</div>
<div class="history-meta-row" style="font-size:11.5px; color:var(--text-muted); margin-top:2px; display:flex; flex-wrap:wrap; gap:6px; align-items:center;">
<span>${e(E)}</span>
<span>\u2022</span>
<span>\u23F1 ${e(te)}</span>
<span>\u2022</span>
<span style="color:var(--primary); font-weight:800;">\u{1F525} ${i} kcal</span>
            ${ge}
</div>
</div>
<div style="display:flex; flex-direction:column; align-items:flex-end; gap:4px;">
          ${y?'<span style="font-size:10px; font-weight:900; color:var(--primary); background:rgba(0,229,255,0.15); border:1px solid rgba(0,229,255,0.3); padding:2px 7px; border-radius:4px; letter-spacing:0.04em;">TODAY</span>':""}
          ${I.recoveryPill}
</div>
</div>

      ${g}
      ${x}
      ${k}

      
<div style="font-size:11.5px; color:#d4d4d8; line-height:1.4; margin:4px 0 8px; padding:6px 10px; background:rgba(255,255,255,0.03); border:1px solid rgba(255,255,255,0.05); border-radius:8px;">
        ${I.primaryTakeaway}
</div>

      
<div class="history-stats-grid" style="display:grid; grid-template-columns:repeat(4, 1fr); gap:4px; background:rgba(0,0,0,0.3); border:1px solid rgba(255,255,255,0.05); border-radius:8px; padding:6px 4px; text-align:center;">
<div>
<div class="hstat-num" style="font-size:13px; font-weight:800; color:var(--primary);">${s.calories||0}</div>
<div class="hstat-lbl" style="font-size:9.5px; color:var(--text-muted); text-transform:uppercase;">Active Burn</div>
</div>
<div>
<div class="hstat-num" style="font-size:13px; font-weight:800; color:#fff;">${S||"--"}<small style="font-size:10px; color:var(--text-muted);">bpm</small></div>
<div class="hstat-lbl" style="font-size:9.5px; color:var(--text-muted); text-transform:uppercase;">Avg HR</div>
</div>
<div>
<div class="hstat-num" style="font-size:13px; font-weight:800; color:#38bdf8;">${B||"--"}<small style="font-size:10px; color:var(--text-muted);">bpm</small></div>
<div class="hstat-lbl" style="font-size:9.5px; color:var(--text-muted); text-transform:uppercase;">Peak HR</div>
</div>
<div>
<div class="hstat-num" style="font-size:13px; font-weight:800; color:#a78bfa;">${v.toFixed(1)} / ${O.toFixed(1)}</div>
<div class="hstat-lbl" style="font-size:9.5px; color:var(--text-muted); text-transform:uppercase;">Aerobic/Anaer</div>
</div>
</div>

      
<div style="margin-top:6px; background:rgba(0,0,0,0.3); border:1px solid rgba(255,255,255,0.05); border-radius:8px; padding:6px 10px;">
<div style="display:flex; justify-content:space-between; align-items:center; font-size:10px; margin-bottom:5px;">
<span style="color:var(--text-muted); font-weight:700; text-transform:uppercase; letter-spacing:0.04em;">Garmin HR Intensity Zones</span>
<span style="color:var(--primary); font-weight:700; font-family:var(--font-mono); font-size:10.5px;">${u.dominantZoneText}</span>
</div>
<div style="display:flex; height:6px; border-radius:3px; overflow:hidden; gap:2px; background:rgba(255,255,255,0.06);">
          ${u.zones.filter(z=>z.pct>0).map(z=>`<div style="height:100%; width:${z.pct}%; background:${z.color}; border-radius:2px; box-shadow:0 0 4px ${z.color}88;" title="Z${z.num}: ${z.durStr} (${z.pct}%)"></div>`).join("")}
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
<span style="font-size:10px; font-weight:700; color:${l?"var(--primary)":"var(--text-muted)"};">${T}</span>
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
            ${(I.achievements||[]).map(z=>`<div>${z}</div>`).join("")}
</div>
</div>

        
<div style="border-left:2px solid #f59e0b; padding-left:8px; margin-top:2px;">
<div style="font-size:11px; font-weight:800; color:#f59e0b; text-transform:uppercase; letter-spacing:0.04em; margin-bottom:4px;">
            \u26A0\uFE0F 5. Potential Stressors & Biomechanical Impact
</div>
<div style="color:#d4d4d8; display:flex; flex-direction:column; gap:4px;">
            ${(I.stressors||[]).map(z=>`<div>${z}</div>`).join("")}
</div>
</div>

        
<div style="border-left:2px solid #38bdf8; padding-left:8px; margin-top:2px;">
<div style="font-size:11px; font-weight:800; color:#38bdf8; text-transform:uppercase; letter-spacing:0.04em; margin-bottom:4px;">
            \u{1F6E1}\uFE0F 6. Recommended Recovery Protocol & Window
</div>
<div style="color:#d4d4d8; display:flex; flex-direction:column; gap:4px;">
            ${(I.recoveryProtocol||[]).map(z=>`<div>${z}</div>`).join("")}
</div>
</div>

</div>

<div style="margin-top:8px; display:flex; justify-content:space-between; align-items:center; flex-wrap:wrap; gap:6px;">
<span style="font-size:10.5px; color:var(--text-muted);">${G?"Pulse Logged Entry":"Garmin Telemetry"} \u2022 ID: ${e(s.id)}</span>
<div style="display:flex; align-items:center; gap:6px; flex-wrap:wrap;">
${D}
${L}
${R}
<button class="header-pill-btn" style="padding:3px 8px; font-size:11px; background:rgba(255,255,255,0.04); border:1px solid rgba(255,255,255,0.08); color:var(--text-secondary);" data-act-id="${e(s.id)}" onclick="openAnnotateModal(this.dataset.actId)">
          Annotate Notes \u270E
</button>
</div>
</div>
    `,t.appendChild(Q)})}let _renphoHistoryCache=null,_renphoHistoryFetchedAtMs=0;async function renderRenphoTrendChart(t={}){let n=Array.isArray(_renphoHistoryCache)?_renphoHistoryCache:[];const o=!!(t&&t.force===!0),e=Date.now()-_renphoHistoryFetchedAtMs>300*1e3;if(o||n.length===0||e)try{const h=await(typeof pulseApiFetch=="function"?pulseApiFetch("/api/renpho/history?days=30",{promptAuthOn401:!1}):fetch("/api/renpho/history?days=30"));if(h&&h.ok){const _=await h.json(),M=Array.isArray(_)||_&&Array.isArray(_.history),H=Array.isArray(_)?_:_&&Array.isArray(_.history)?_.history:[];M&&(o||H.length>0||n.length===0)&&(n=H,_renphoHistoryCache=H,_renphoHistoryFetchedAtMs=Date.now(),typeof window<"u"&&(window.PULSE_RENPHO_HISTORY=H))}}catch(h){console.warn("[RenphoChart] Fetch failed, using fallback live state:",h)}try{const h=document.getElementById("bodyAvg7dWeightVal");if(h&&Array.isArray(n)&&n.length>0){const _=n[n.length-1],M=Number(_&&(_["7d_avg_weight"]??_.weight_kg));Number.isFinite(M)&&M>0&&(h.innerText=`7-Day EMA: ${M.toFixed(2)} kg`)}}catch{}let a=document.getElementById("renphoTrendChartContainer");if(!a){a=document.createElement("div"),a.id="renphoTrendChartContainer";const h=document.getElementById("renphoSyncTime"),_=h?h.closest(".card"):document.querySelector("#tab-body .card")||document.querySelector(".card");_?_.appendChild(a):(document.getElementById("tab-today")||document.querySelector("main")||document.body).appendChild(a)}if(!a)return;a.style.marginTop="14px",a.style.paddingTop="12px",a.style.borderTop="1px solid rgba(255,255,255,0.06)";const w=()=>{const h=typeof window<"u"&&window.BAKED_LIVE_STATE?window.BAKED_LIVE_STATE:{},_=h.renpho||h.athlete||(typeof window<"u"?window.athleteProfile:null)||{},M=Number(_.weight_kg),H=Number(_.body_fat_pct),X=Number(_.lean_mass_kg),q=Number.isFinite(M)&&M>0?`Latest reading: ${M.toFixed(2)} kg${Number.isFinite(H)&&H>0?` \u2022 ${H.toFixed(1)}% BF`:""}${Number.isFinite(X)&&X>0?` \u2022 ${X.toFixed(2)} kg LBM`:""}`:"Sync Renpho or log a manual weigh-in to begin tracking.";a.innerHTML=`
<div style="background:rgba(255,255,255,0.03); border:1px dashed rgba(255,255,255,0.14); border-radius:12px; padding:16px; text-align:center;">
<div style="font-size:12px; font-weight:800; color:#e4e4e7; margin-bottom:4px;">Need \u2265 2 weigh-ins to plot 30-day trend</div>
<div style="font-size:11px; color:var(--text-muted);">${q}</div>
</div>`};if(!n||n.length<2){w();return}const b=h=>{const _=h&&h.timestamp!==void 0&&h.timestamp!==null?Number(h.timestamp):NaN;if(Number.isFinite(_)&&_>0)return _<1e11?_*1e3:_;if(h&&h.date_str){const M=new Date(h.date_str).getTime();if(Number.isFinite(M)&&M>0)return M}return 0};n=n.slice().sort((h,_)=>b(h)-b(_));const d=n.map(h=>{const _=b(h)||Date.now(),M=new Date(_),H=isNaN(M.getTime())?"":`${M.getMonth()+1}/${M.getDate()}`;return{ts:_,dateLabel:H,dateStr:h.date_str||H,bf:Number(h.body_fat_pct||0),lm:Number(h.lean_mass_kg||0),wt:Number(h.weight_kg||0)}}).filter(h=>h.bf>5&&h.lm>20);if(d.length<2){w();return}const s=7*86400*1e3;d.forEach((h,_)=>{const M=d.slice(0,_+1).filter(q=>h.ts-q.ts<=s),H=M.reduce((q,C)=>q+C.bf,0)/M.length,X=M.reduce((q,C)=>q+C.lm,0)/M.length;h.maBf=Math.round(H*100)/100,h.maLm=Math.round(X*100)/100});const f=d[0],y=d[d.length-1],I=Math.max(86400*1e3,y.ts-f.ts)/(7*86400*1e3),l=(y.bf-f.bf)/I,T=f.wt&&f.lm?f.wt-f.lm:f.wt*(f.bf/100),m=((y.wt&&y.lm?y.wt-y.lm:y.wt*(y.bf/100))-T)/I,$=`${m<=0?"":"+"}${m.toFixed(2)} kg/wk`,K=`${l<=0?"":"+"}${l.toFixed(2)} %/wk`,x=d.map(h=>h.bf),W=d.map(h=>h.lm),k=Math.min(...x),A=Math.max(...x),j=Math.min(...W),F=Math.max(...W),U=Math.max(.15,(A-k)*.12),G=Math.floor((k-U)*10)/10,J=Math.ceil((A+U)*10)/10,D=Math.max(.4,J-G),L=Math.max(.2,(F-j)*.12),R=Math.floor((j-L)*10)/10,P=Math.ceil((F+L)*10)/10,ee=Math.max(.6,P-R),V=380,Z=180,te=50,i=54,p=24,g=28,S=V-te-i,B=Z-p-g,v=d.map((h,_)=>{const M=Math.round((te+_/Math.max(1,d.length-1)*S)*10)/10,H=Math.round((p+(1-(h.bf-G)/D)*B)*10)/10,X=Math.round((p+(1-(h.maBf-G)/D)*B)*10)/10,q=Math.round((p+(1-(h.lm-R)/ee)*B)*10)/10,C=Math.round((p+(1-(h.maLm-R)/ee)*B)*10)/10;return{...h,x:M,yBf:H,yBfMa:X,yLm:q,yLmMa:C}}),O=h=>{if(v.length===1)return`M ${v[0].x} ${v[0][h]}`;let _=`M ${v[0].x} ${v[0][h]}`;for(let H=0;H<v.length-1;H++){const X=v[H],q=v[H+1],C=(X.x+q.x)/2;_+=` Q ${X.x} ${X[h]}, ${C} ${(X[h]+q[h])/2}`}const M=v[v.length-1];return _+=` L ${M.x} ${M[h]}`,_},ie=O("yBf"),re=O("yBfMa"),ce=O("yLm"),ge=O("yLmMa"),Q=`${ie} L ${v[v.length-1].x} ${Z-g} L ${v[0].x} ${Z-g} Z`,z=p,ne=Math.round((p+B*.5)*10)/10,ae=Z-g,Y=d[0].dateLabel||"D-30",se=d[Math.floor(d.length/2)].dateLabel||"D-15",fe=d[d.length-1].dateLabel||"Today";a.innerHTML=`
    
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
          ${$} <small style="color:var(--text-secondary); font-size:9.5px; font-weight:600;">(${K})</small>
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
<svg viewBox="0 0 ${V} ${Z}" style="width:100%; height:auto; overflow:visible; font-family:var(--font-mono);">
<defs>
<linearGradient id="renphoBfGrad" x1="0" y1="0" x2="0" y2="1">
<stop offset="0%" stop-color="#00F0FF" stop-opacity="0.32"/>
<stop offset="60%" stop-color="#00F0FF" stop-opacity="0.08"/>
<stop offset="100%" stop-color="#00F0FF" stop-opacity="0.0"/>
</linearGradient>
</defs>

        
<line x1="${te}" y1="${z}" x2="${V-i}" y2="${z}" stroke="rgba(255,255,255,0.06)" stroke-width="1"/>
<line x1="${te}" y1="${ne}" x2="${V-i}" y2="${ne}" stroke="rgba(255,255,255,0.05)" stroke-dasharray="3,3" stroke-width="1"/>
<line x1="${te}" y1="${ae}" x2="${V-i}" y2="${ae}" stroke="rgba(255,255,255,0.08)" stroke-width="1"/>

        
<text x="${te-4}" y="${z+4}" fill="#00F0FF" font-size="12.5" font-weight="700" text-anchor="end">${J.toFixed(1)}%</text>
<text x="${te-4}" y="${ne+4}" fill="#38bdf8" font-size="12.5" font-weight="600" text-anchor="end">${((J+G)/2).toFixed(1)}%</text>
<text x="${te-4}" y="${ae}" fill="#00F0FF" font-size="12.5" font-weight="700" text-anchor="end">${G.toFixed(1)}%</text>

        
<text x="${V-i+4}" y="${z+4}" fill="#10b981" font-size="12.5" font-weight="700" text-anchor="start">${P.toFixed(1)}kg</text>
<text x="${V-i+4}" y="${ne+4}" fill="#34d399" font-size="12.5" font-weight="600" text-anchor="start">${((P+R)/2).toFixed(1)}kg</text>
<text x="${V-i+4}" y="${ae}" fill="#10b981" font-size="12.5" font-weight="700" text-anchor="start">${R.toFixed(1)}kg</text>

        
<path d="${Q}" fill="url(#renphoBfGrad)"/>

        
<path d="${re}" fill="none" stroke="#00F0FF" stroke-width="1.6" stroke-dasharray="4,3" opacity="0.85"/>
<path d="${ge}" fill="none" stroke="#10b981" stroke-width="1.6" stroke-dasharray="4,3" opacity="0.85"/>

        
<path d="${ie}" fill="none" stroke="#00F0FF" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round" style="filter:drop-shadow(0 0 6px rgba(0,240,255,0.6));"/>
<path d="${ce}" fill="none" stroke="#10b981" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round" style="filter:drop-shadow(0 0 6px rgba(16,185,129,0.6));"/>

        
<circle cx="${v[v.length-1].x}" cy="${v[v.length-1].yBf}" r="4" fill="#00F0FF" stroke="#fff" stroke-width="1.5" style="filter:drop-shadow(0 0 6px rgba(0,240,255,0.9));"/>
<circle cx="${v[v.length-1].x}" cy="${v[v.length-1].yLm}" r="4" fill="#10b981" stroke="#fff" stroke-width="1.5" style="filter:drop-shadow(0 0 6px rgba(16,185,129,0.9));"/>

        
<text x="${te}" y="${Z-6}" fill="var(--text-muted)" font-size="12.5">${Y}</text>
<text x="${te+S/2}" y="${Z-6}" fill="var(--text-muted)" font-size="12.5" text-anchor="middle">${se}</text>
<text x="${V-i}" y="${Z-6}" fill="var(--text-muted)" font-size="12.5" text-anchor="end">${fe}</text>
</svg>
</div>

    
<div style="display:grid; grid-template-columns:1fr 1fr; gap:6px; margin-top:8px;">
<div style="background:rgba(0,0,0,0.3); border:1px solid rgba(0,240,255,0.18); border-radius:8px; padding:6px 8px;">
<div style="display:flex; justify-content:space-between; align-items:baseline;">
<span style="font-size:9.5px; color:#00F0FF; font-weight:800; text-transform:uppercase;">BF% Range</span>
<span style="font-size:12px; font-weight:800; color:#fff; font-family:var(--font-mono);">${y.bf.toFixed(1)}%</span>
</div>
<div style="font-size:9.5px; color:var(--text-muted); font-family:var(--font-mono); margin-top:2px; display:flex; justify-content:space-between;">
<span>Min: <strong style="color:#00F0FF;">${k.toFixed(1)}%</strong></span>
<span>Max: <strong style="color:#94a3b8;">${A.toFixed(1)}%</strong></span>
</div>
</div>

<div style="background:rgba(0,0,0,0.3); border:1px solid rgba(16,185,129,0.18); border-radius:8px; padding:6px 8px;">
<div style="display:flex; justify-content:space-between; align-items:baseline;">
<span style="font-size:9.5px; color:#10b981; font-weight:800; text-transform:uppercase;">Lean Mass</span>
<span style="font-size:12px; font-weight:800; color:#fff; font-family:var(--font-mono);">${y.lm.toFixed(1)}kg</span>
</div>
<div style="font-size:9.5px; color:var(--text-muted); font-family:var(--font-mono); margin-top:2px; display:flex; justify-content:space-between;">
<span>Min: <strong style="color:#94a3b8;">${j.toFixed(1)}kg</strong></span>
<span>Max: <strong style="color:#10b981;">${F.toFixed(1)}kg</strong></span>
</div>
</div>
</div>
  `}let _strengthHistoryCache=null,_strengthHistoryFetchedAtMs=0;async function renderStrengthProgressionChart(t={}){let n=_strengthHistoryCache&&typeof _strengthHistoryCache=="object"?_strengthHistoryCache:{},o={};const e=!!(t&&t.force===!0),a=Object.keys(n).length>0,w=Date.now()-_strengthHistoryFetchedAtMs>300*1e3;if(e||!a||w)try{const x=await(typeof pulseApiFetch=="function"?pulseApiFetch("/api/strength/history?days=30",{promptAuthOn401:!1}):fetch("/api/strength/history?days=30"));if(x&&x.ok){const W=await x.json();n=W&&W.exercises||W||{},_strengthHistoryCache=n,_strengthHistoryFetchedAtMs=Date.now()}}catch(x){console.warn("[StrengthChart] Fetch failed, falling back to baked prescriptions:",x)}o=(typeof window<"u"&&window.BAKED_LIVE_STATE?window.BAKED_LIVE_STATE:{}).strength_prescriptions||(typeof window<"u"?window.strengthPrescriptions:null)||{};const d=typeof getAllExercises=="function"?getAllExercises():[],s=(x,W,k)=>{const A=d.find(J=>J&&J.id===x),j=A?typeof A.getBaseWeight=="function"?A.getBaseWeight():A.targetWeight:NaN,F=A?typeof A.getBaseReps=="function"?A.getBaseReps():A.targetReps:NaN,U=typeof j=="number"&&Number.isFinite(j)&&j>0?j:W,G=typeof F=="number"&&Number.isFinite(F)&&F>0?F:k;return{weight:U,reps:G,e1rm:Number((U*(1+G/30)).toFixed(1))}},f=s("barbell_squat",100,8),y=s("barbell_rdl",70,8),E=s("barbell_floor_press",95,6),I=s("barbell_pendlay_row",85,8),u=[{key:"barbell_squat",name:"Barbell Back Squat",icon:"\u{1F3CB}\uFE0F",family:"Quad & Knee Extensor Power",defaultWeight:f.weight,defaultReps:f.reps,defaultE1rm:f.e1rm},{key:"barbell_rdl",name:"Barbell Romanian Deadlift (RDL)",icon:"\u26A1",family:"Hamstring & Glute Hinge Anchor",defaultWeight:y.weight,defaultReps:y.reps,defaultE1rm:y.e1rm},{key:"barbell_floor_press",name:"Barbell Floor Press",icon:"\u{1F6E1}\uFE0F",family:"Horizontal Push / Strict Triceps Power",defaultWeight:E.weight,defaultReps:E.reps,defaultE1rm:E.e1rm},{key:"barbell_pendlay_row",name:"Barbell Pendlay Row",icon:"\u{1F680}",family:"Explosive Dead-Stop Lat Pull",defaultWeight:I.weight,defaultReps:I.reps,defaultE1rm:I.e1rm}];let l=document.getElementById("strengthProgressionContainer");if(!l){l=document.createElement("div"),l.id="strengthProgressionContainer";const x=document.getElementById("trainViewPrescribed")||document.getElementById("tab-train")||document.getElementById("todayTrainingContainer");x?x.appendChild(l):(document.querySelector("main")||document.body).appendChild(l)}l.style.marginTop="14px",l.style.display="flex",l.style.flexDirection="column",l.style.gap="10px";let T="";const r=(x,W)=>{if(typeof x=="number"&&Number.isFinite(x))return x;if(typeof x=="string"){const A=x.match(/-?\d+(?:\.\d+)?/);if(A)return Number(A[0])}const k=Number(x);return Number.isFinite(k)&&k>0?k:W};for(const x of u){const W=o[x.key]||{},k=n[x.key]||[],A=r(W.weight,x.defaultWeight),j=r(W.reps,x.defaultReps),F=r(W.e1rm,x.defaultE1rm),U=r(W.last_logged_weight??(k.length?k[k.length-1].weight:A),A),G=r(W.last_logged_reps??(k.length?k[k.length-1].reps:j),j),J=r(W.last_e1rm??(k.length?k[k.length-1].e1rm:F),F),D=W.progression_ready===!0||W.status==="progression_ready"||U>A||J>F,L=k.slice(-4);let R,P;if(L.length>=2)R=L.map((p,g)=>({label:g===L.length-1?"Now":`S${g+1}`,val:Number(Number(p.e1rm||F).toFixed(1)),isCurrent:g===L.length-1})),P=R[R.length-1].val.toFixed(1);else{const p=Number(Number(L.length===1?L[0].e1rm||F:D?Math.max(J,F):F).toFixed(1));R=[{label:"Now",val:p,isCurrent:!0}],P=p.toFixed(1)}const ee=Math.min(...R.map(p=>p.val)),V=Math.max(...R.map(p=>p.val)),Z=Math.max(6,V-ee+3),te=R.map(p=>{const g=Math.max(12,Math.round((p.val-(ee-1.5))/Z*36)),S=p.isCurrent&&D,B=S?"background:linear-gradient(180deg, #00F0FF 0%, #10b981 100%); box-shadow:0 0 10px rgba(0,240,255,0.6);":p.isCurrent?"background:#38bdf8;":"background:rgba(255,255,255,0.18);";return`
<div style="display:flex; flex-direction:column; align-items:center; justify-content:flex-end; height:100%; gap:3px;">
<span style="font-size:9.5px; font-weight:800; font-family:var(--font-mono); color:${S?"#00F0FF":p.isCurrent?"#fff":"var(--text-muted)"};">${p.val}</span>
<div style="width:100%; max-width:32px; height:${g}px; ${B} border-radius:3px;"></div>
<span style="font-size:9px; font-weight:700; color:${p.isCurrent?"var(--primary)":"var(--text-muted)"}; margin-top:1px;">${p.label}</span>
</div>
      `}).join("");T+=`
<div class="strength-progression-card" style="${D?"border:1px solid rgba(0,240,255,0.6); box-shadow:0 0 18px rgba(0,240,255,0.22); background:linear-gradient(135deg, rgba(0,240,255,0.06) 0%, rgba(15,23,42,0.85) 100%);":"border:1px solid rgba(255,255,255,0.07); background:rgba(15,23,42,0.5);"} border-radius:12px; padding:12px 14px; position:relative; overflow:hidden;">
        
<div style="display:flex; justify-content:space-between; align-items:flex-start; margin-bottom:8px;">
<div>
<div style="display:flex; align-items:center; gap:6px;">
<span style="font-size:14px;">${x.icon}</span>
<strong style="color:#fff; font-size:13px; font-family:var(--font-display); letter-spacing:-0.01em;">${x.name}</strong>
</div>
<div style="font-size:10.5px; color:var(--text-muted); margin-top:2px;">
              Prescribed: <span style="color:#e2e8f0; font-weight:700;">${A}kg \xD7 ${j}</span> \u2022 ${x.family}
</div>
</div>
<div>
            ${D?`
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
              ${U}kg <small style="color:var(--text-muted); font-size:10px;">\xD7 ${G} reps</small>
</div>
</div>
<div style="text-align:right;">
<div style="font-size:9px; color:var(--text-muted); text-transform:uppercase; font-weight:700; letter-spacing:0.04em;">Calculated e1RM</div>
<div style="font-size:13px; font-weight:800; color:${D?"#00F0FF":"#fff"}; font-family:var(--font-mono); margin-top:2px;">
              ${P} kg ${D?`<small style="color:#10b981; font-weight:800;">(+${Math.max(2.5,Number((P-F).toFixed(1)))}kg)</small>`:""}
</div>
</div>
</div>

        
<div>
<div style="display:flex; justify-content:space-between; align-items:center; font-size:10px; color:var(--text-muted); margin-bottom:5px;">
<span style="font-weight:700; text-transform:uppercase; letter-spacing:0.04em;">4-Week e1RM Progression Visual</span>
<span style="font-family:var(--font-mono); color:${D?"#10b981":"var(--text-muted)"}; font-weight:700;">
              ${D?"\u2713 Progressive Overload Met":"Consistent Load Retention"}
</span>
</div>
<div style="display:grid; grid-template-columns:repeat(4, 1fr); gap:6px; background:rgba(0,0,0,0.32); border:1px solid rgba(255,255,255,0.04); border-radius:8px; padding:8px 8px 6px; align-items:flex-end; height:74px;">
            ${te}
</div>
</div>
</div>
    `}const N=typeof escapeHtml=="function"?escapeHtml:(x=>String(x??"")),m=Number(window.BAKED_LIVE_STATE?.athlete_profile?.weight_kg||window.BAKED_LIVE_STATE?.weight_kg||81)||81,$=computeStrengthMilestones(o,n,m),K=$.length>0?`
<div style="margin-top:8px; padding:9px 11px; background:rgba(255,255,255,0.02); border:1px solid rgba(0,229,255,0.22); border-radius:10px;">
<div style="display:flex; justify-content:space-between; align-items:center; margin-bottom:6px;">
<strong style="font-size:10.5px; color:#fff; letter-spacing:0.06em; text-transform:uppercase;">\u{1F3C6} Strength Standards &amp; PR Milestones</strong>
<span style="font-size:10px; color:var(--text-muted); font-family:var(--font-mono);">@ ${N(m)}kg BW</span>
</div>
<div style="display:grid; grid-template-columns:repeat(2, minmax(0, 1fr)); gap:6px;">
${$.map(x=>`
<div style="background:rgba(0,0,0,0.28); border:1px solid rgba(255,255,255,0.06); border-radius:7px; padding:6px 8px;">
<div style="display:flex; justify-content:space-between; align-items:center; gap:4px; font-size:10px;">
<span style="color:#e2e8f0; font-weight:700;">${N(x.label)}</span>
<span style="color:${x.pct>=100?"#34d399":"var(--cyan)"}; font-weight:800; font-family:var(--font-mono);">${x.currentText} / ${x.targetText}</span>
</div>
<div style="width:100%; height:4px; background:rgba(255,255,255,0.07); border-radius:999px; overflow:hidden; margin-top:4px;">
<div style="width:${Math.min(100,x.pct)}%; height:100%; background:${x.pct>=100?"#10b981":"var(--primary)"}; border-radius:999px;"></div>
</div>
</div>
`).join("")}
</div>
</div>`:"";l.innerHTML=`
    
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

    
    ${T}
    ${K}
  `}function computeStrengthMilestones(t={},n={},o=81){const e=Math.max(45,Number(o)||81),a=typeof window<"u"&&window.PULSE_ANALYTICS_SUMMARY&&window.PULSE_ANALYTICS_SUMMARY.strength_prs||{},w=(T,r=0,N=8)=>{const m=Array.isArray(n&&n[T])?n[T]:[];let $=Number(a[T]&&a[T].e1rm||0)||0;const K=t&&t[T];if(K&&Number(K.e1rm)>$&&($=Number(K.e1rm)),K&&Number(K.weight)>0&&Number(K.reps)>0){const x=Number(K.weight)*(1+Number(K.reps)/30);x>$&&($=x)}return m.forEach(x=>{x&&!x.is_warmup&&Number(x.e1rm)>$&&($=Number(x.e1rm))}),$<=0&&r>0&&($=r*(1+N/30)),Math.round($*10)/10},b=(T,r=6)=>{const N=t&&t[T];let m=N&&Number(N.reps)||0;return(Array.isArray(n&&n[T])?n[T]:[]).forEach(K=>{K&&!K.is_warmup&&Number(K.reps)>m&&(m=Number(K.reps))}),m>0?m:r},d=w("barbell_bench_press",75,8),s=Math.round(e*1/2.5)*2.5,f=w("barbell_squat",100,8),y=Math.round(e*1.25/2.5)*2.5,E=w("barbell_rdl",70,8),I=Math.round(e*1.5/2.5)*2.5,u=b("pull_ups",6),l=12;return[{key:"barbell_bench_press",label:"Bench 1.0\xD7BW",current:d,target:s,currentText:`${d}kg`,targetText:`${s}kg`,pct:Math.round(d/Math.max(1,s)*100)},{key:"barbell_squat",label:"Squat 1.25\xD7BW",current:f,target:y,currentText:`${f}kg`,targetText:`${y}kg`,pct:Math.round(f/Math.max(1,y)*100)},{key:"barbell_rdl",label:"RDL 1.5\xD7BW",current:E,target:I,currentText:`${E}kg`,targetText:`${I}kg`,pct:Math.round(E/Math.max(1,I)*100)},{key:"pull_ups",label:"Pull-Ups",current:u,target:l,currentText:`${u}r`,targetText:`${l}r`,pct:Math.round(u/Math.max(1,l)*100)}]}let _editHistorySetCtx=null;function _ensureEditHistorySetModal(){if(typeof document>"u")return null;let t=document.getElementById("editHistorySetModal");return t||(t=document.createElement("div"),t.id="editHistorySetModal",t.className="modal-overlay",t.setAttribute("role","dialog"),t.setAttribute("aria-modal","true"),t.innerHTML=`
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
</div>`,document.body&&document.body.appendChild(t),t)}function openEditHistorySetModal(t,n,o,e,a,w,b){const d=_ensureEditHistorySetModal();if(!d)return;const s=b!=null&&String(b).trim()!==""&&Number.isFinite(Number(b))?Number(b):null;_editHistorySetCtx={sessionId:String(t||""),sessionDate:String(n||""),detailKey:String(o||""),exName:String(e||"Exercise"),watchWeightKg:s};const f=document.getElementById("editHistSetTitle"),y=document.getElementById("editHistSetSub"),E=document.getElementById("editHistWeightInput"),I=document.getElementById("editHistRepsInput"),u=document.getElementById("editHistWatchHint"),l=document.getElementById("editHistWatchHintText"),T=document.getElementById("btnEditHistUseWatch");f&&(f.innerText=`Edit ${e||"Set"}`),y&&(y.innerText=`${o} \u2022 ${n||"Today"}`),E&&(E.value=String(Number.isFinite(Number(a))?Number(a):0)),I&&(I.value=String(Number.isFinite(Number(w))?Number(w):0)),u&&l&&T&&(s!==null&&s>0?(u.style.display="flex",l.innerText=`Garmin watch recorded ${s}kg`,T.innerText=`Use ${s}kg`):u.style.display="none"),d.classList.add("open")}function closeEditHistorySetModal(){const t=document.getElementById("editHistorySetModal");t&&t.classList.remove("open"),_editHistorySetCtx=null}function stepEditHistorySetModal(t,n){const o=t==="weight"?"editHistWeightInput":"editHistRepsInput",e=document.getElementById(o);if(!e)return;const a=Number(e.value||0),w=t==="weight"?Math.max(0,Math.round((a+Number(n||0))*10)/10):Math.max(0,Math.round(a+Number(n||0)));e.value=String(w),typeof beep=="function"&&beep(520,.04)}function applyWatchWeightInEditModal(){if(!_editHistorySetCtx||_editHistorySetCtx.watchWeightKg===null)return;const t=document.getElementById("editHistWeightInput");t&&(t.value=String(_editHistorySetCtx.watchWeightKg))}function _applyEditedSetLocallyAndRefresh(t,n,o,e){try{const a=localStorage.getItem("pulse_session_history");if(a){const w=JSON.parse(a);if(Array.isArray(w)){let b=!1;w.forEach(d=>{if(!d||!d.details||typeof d.details!="object")return;const s=String(d.id||d.client_event_id||""),f=String(d.date||"").slice(0,10),y=n.sessionId&&s===n.sessionId,E=(!n.sessionId||!s)&&n.sessionDate&&f===n.sessionDate;(y||E||d.details[n.detailKey])&&d.details[n.detailKey]&&(y||!n.sessionId||f===n.sessionDate)&&(Object.assign(d.details[n.detailKey],t&&t.updated_set?t.updated_set:{weight:o,reps:e}),b=!0)}),b&&localStorage.setItem("pulse_session_history",JSON.stringify(w))}}}catch{}t&&t.state?(window.BAKED_LIVE_STATE=t.state,typeof applyLiveStateToDom=="function"?applyLiveStateToDom(t.state):typeof renderHistoryList=="function"&&renderHistoryList()):typeof renderHistoryList=="function"&&renderHistoryList(),typeof renderStrengthProgressionChart=="function"&&renderStrengthProgressionChart({force:!0}),typeof fetchAnalyticsSummary=="function"&&fetchAnalyticsSummary(!0)}async function _submitHistorySetEdit(t,n,o){const a=await(typeof pulseApiFetch=="function"?pulseApiFetch:fetch)("/api/session/edit_set",{method:"POST",headers:{"Content-Type":"application/json"},body:JSON.stringify({session_id:t.sessionId||null,session_date:t.sessionDate||null,detail_key:t.detailKey,weight:n,reps:o}),timeoutMs:8e3,promptAuthOn401:!0});if(!a||!a.ok){let b="Could not save set edit";try{const d=await a.json();d&&d.detail&&(b=d.detail)}catch{}return typeof showToast=="function"&&showToast(`\u26A0\uFE0F ${b}`),!1}const w=await a.json();return _applyEditedSetLocallyAndRefresh(w,t,n,o),typeof beep=="function"&&beep(760,.08),typeof showToast=="function"&&showToast(`\u2713 Updated set to ${n}kg \xD7 ${o}r`),!0}async function saveEditedHistorySet(){if(!_editHistorySetCtx)return;const t=document.getElementById("editHistWeightInput"),n=document.getElementById("editHistRepsInput"),o=Number(t?t.value:0),e=Math.round(Number(n?n.value:0));if(!Number.isFinite(o)||o<0||o>500||!Number.isFinite(e)||e<0||e>200){typeof showToast=="function"&&showToast("Enter valid weight (0\u2013500kg) and reps (0\u2013200)");return}const a=document.getElementById("btnSaveEditedHistorySet");a&&(a.disabled=!0);const w={..._editHistorySetCtx};try{await _submitHistorySetEdit(w,o,e)&&closeEditHistorySetModal()}finally{a&&(a.disabled=!1)}}async function quickApplyWatchWeightToPulseSet(t,n,o,e,a){!o||!Number.isFinite(Number(e))||await _submitHistorySetEdit({sessionId:String(t||""),sessionDate:String(n||""),detailKey:String(o)},Number(e),Math.round(Number(a||0)))}async function deleteHistoryActivity(t){const n=String(t||"").trim();if(!n)return!1;const o=typeof pulseApiFetch=="function"?pulseApiFetch:fetch;try{if(typeof navigator>"u"||navigator.onLine!==!1){const e=await o("/api/session/delete",{method:"POST",headers:{"Content-Type":"application/json"},body:JSON.stringify({activity_id:n}),timeoutMs:8e3,promptAuthOn401:!0});if(e&&e.ok){const a=await e.json();a&&a.state&&(window.BAKED_LIVE_STATE=a.state)}}}catch{}if(typeof recentActivitiesData<"u"&&Array.isArray(recentActivitiesData)){recentActivitiesData=recentActivitiesData.filter(e=>!e||String(e.id||"")!==n);try{localStorage.setItem("pulse_recent_activities",JSON.stringify(recentActivitiesData.slice(0,60)))}catch{}}if(window.BAKED_LIVE_STATE&&window.BAKED_LIVE_STATE.garmin&&["today_activities","recent_activities"].forEach(e=>{Array.isArray(window.BAKED_LIVE_STATE.garmin[e])&&(window.BAKED_LIVE_STATE.garmin[e]=window.BAKED_LIVE_STATE.garmin[e].filter(a=>!a||String(a.id||"")!==n))}),typeof renderHistoryList=="function"&&renderHistoryList(),typeof renderTodayTrainingRecommendations=="function")try{renderTodayTrainingRecommendations()}catch{}return typeof fetchAnalyticsSummary=="function"&&fetchAnalyticsSummary(!0),typeof showToast=="function"&&showToast("\u{1F5D1} Entry deleted from History"),typeof beep=="function"&&beep(640,.06),!0}async function pruneEmptyGhostSessions(){const t=typeof pulseApiFetch=="function"?pulseApiFetch:fetch;let n=0;try{if(typeof navigator>"u"||navigator.onLine!==!1){const o=await t("/api/session/delete",{method:"POST",headers:{"Content-Type":"application/json"},body:JSON.stringify({prune_empty_ghosts:!0}),timeoutMs:8e3,promptAuthOn401:!0});if(o&&o.ok){const e=await o.json();n=Number(e.pruned_ghosts||0),e&&e.state&&(window.BAKED_LIVE_STATE=e.state)}}}catch{}window.BAKED_LIVE_STATE&&Array.isArray(window.BAKED_LIVE_STATE.session_history)&&(window.BAKED_LIVE_STATE.session_history=window.BAKED_LIVE_STATE.session_history.filter(o=>!_isEmptyGhostSessionEntry(o)));try{const o=localStorage.getItem("pulse_session_history");if(o){const e=JSON.parse(o);Array.isArray(e)&&localStorage.setItem("pulse_session_history",JSON.stringify(e.filter(a=>!_isEmptyGhostSessionEntry(a))))}}catch{}return typeof renderHistoryList=="function"&&renderHistoryList(),typeof showToast=="function"&&showToast(`\u{1F9F9} Cleaned up empty 0-set session drafts${n>0?` (${n})`:""}`),typeof beep=="function"&&beep(760,.07),!0}let _activeGarminDiffCtx=null;function openGarminDiffReviewModal(t){const n=typeof window<"u"&&window._garminDiffRegistry?window._garminDiffRegistry[String(t)]:null;if(!n||!Array.isArray(n.items)||n.items.length===0)return;_activeGarminDiffCtx=n;const o=document.getElementById("garminDiffReviewModal"),e=document.getElementById("garminDiffReviewTitle"),a=document.getElementById("garminDiffReviewRows"),w=typeof escapeHtml=="function"?escapeHtml:(b=>String(b??""));e&&(e.innerText=`\u231A ${n.title} \u2014 ${n.items.length} Watch Diffs`),a&&(a.innerHTML=n.items.map((b,d)=>`
<label style="display:flex; justify-content:space-between; align-items:center; gap:8px; padding:8px 10px; background:var(--surface-elevated); border:1px solid var(--border); border-radius:8px; cursor:pointer;">
<div style="display:flex; align-items:center; gap:8px;">
<input type="checkbox" id="garminDiffChk_${d}" checked style="width:16px; height:16px;" />
<div>
<div style="font-size:12px; font-weight:700; color:#fff;">${w(b.exerciseName)} \u2022 Set ${w(b.setNum)}</div>
<div style="font-size:10.5px; color:var(--text-muted); font-family:var(--font-mono);">App ${b.pulseWeight}kg \xD7 ${b.pulseReps}r \u2192 <strong style="color:#fbbf24;">Watch ${b.watchWeight}kg \xD7 ${b.watchReps}r</strong></div>
</div>
</div>
</label>
    `).join("")),o&&o.classList.add("open")}function closeGarminDiffReviewModal(){const t=document.getElementById("garminDiffReviewModal");t&&t.classList.remove("open")}async function applyGarminDiffReview(){if(!_activeGarminDiffCtx||!Array.isArray(_activeGarminDiffCtx.items))return!1;const t=[];if(_activeGarminDiffCtx.items.forEach((o,e)=>{const a=document.getElementById(`garminDiffChk_${e}`);(!a||a.checked)&&t.push({detail_key:o.detailKey,weight:o.watchWeight,reps:o.watchReps})}),t.length===0)return closeGarminDiffReviewModal(),!1;const n=document.getElementById("btnApplyGarminDiffs");n&&(n.disabled=!0,n.innerText="Syncing...");try{const e=await(typeof pulseApiFetch=="function"?pulseApiFetch:fetch)("/api/session/reconcile_garmin",{method:"POST",headers:{"Content-Type":"application/json"},body:JSON.stringify({session_id:_activeGarminDiffCtx.sessionId,session_date:_activeGarminDiffCtx.sessionDate,updates:t}),timeoutMs:1e4,promptAuthOn401:!0});if(e&&e.ok){const a=await e.json();return a&&a.state&&(window.BAKED_LIVE_STATE=a.state,typeof applyLiveStateToDom=="function"&&applyLiveStateToDom(a.state)),closeGarminDiffReviewModal(),typeof renderHistoryList=="function"&&renderHistoryList(),typeof showToast=="function"&&showToast(`\u2713 Reconciled ${a.updated_count||t.length} watch sets`),!0}}catch(o){console.warn("[GarminDiff] reconcile failed:",o),typeof showToast=="function"&&showToast("\u26A0\uFE0F Could not reconcile watch diffs")}finally{n&&(n.disabled=!1,n.innerText="Apply Selected Watch Sets")}return!1}typeof window<"u"&&(window.getGarminHrZoneBreakdown=getGarminHrZoneBreakdown,window.generateHrSvgChart=generateHrSvgChart,window.generateZoneBarsHtml=generateZoneBarsHtml,window.generateTeDualGaugesHtml=generateTeDualGaugesHtml,window.groupBackToBackActivities=groupBackToBackActivities,window.renderHistoryList=renderHistoryList,window.deleteHistoryActivity=deleteHistoryActivity,window.pruneEmptyGhostSessions=pruneEmptyGhostSessions,window.renderRenphoTrendChart=renderRenphoTrendChart,window.renderStrengthProgressionChart=renderStrengthProgressionChart,window.computeStrengthMilestones=computeStrengthMilestones,window.openEditHistorySetModal=openEditHistorySetModal,window.closeEditHistorySetModal=closeEditHistorySetModal,window.stepEditHistorySetModal=stepEditHistorySetModal,window.applyWatchWeightInEditModal=applyWatchWeightInEditModal,window.saveEditedHistorySet=saveEditedHistorySet,window.quickApplyWatchWeightToPulseSet=quickApplyWatchWeightToPulseSet,window.openGarminDiffReviewModal=openGarminDiffReviewModal,window.closeGarminDiffReviewModal=closeGarminDiffReviewModal,window.applyGarminDiffReview=applyGarminDiffReview);let _pulseChartsInitInFlight=!1;function initPulseCharts(){if(!_pulseChartsInitInFlight){_pulseChartsInitInFlight=!0;try{try{typeof renderRenphoTrendChart=="function"&&renderRenphoTrendChart()}catch(t){console.warn("[PulseCharts] renderRenphoTrendChart init warning:",t)}try{typeof renderStrengthProgressionChart=="function"&&renderStrengthProgressionChart()}catch(t){console.warn("[PulseCharts] renderStrengthProgressionChart init warning:",t)}}finally{_pulseChartsInitInFlight=!1}}}typeof document<"u"&&(document.readyState==="loading"?document.addEventListener("DOMContentLoaded",()=>initPulseCharts(),{once:!0}):initPulseCharts());
