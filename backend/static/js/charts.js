function getGarminHrZoneBreakdown(t){if(t&&t.hr_zones&&typeof t.hr_zones=="object"){const a=t.hr_zones,A=Number(a.z1??a[1]??a.zone1??0),m=Number(a.z2??a[2]??a.zone2??0),S=Number(a.z3??a[3]??a.zone3??0),I=Number(a.z4??a[4]??a.zone4??0),x=Number(a.z5??a[5]??a.zone5??0),B=A+m+S+I+x;if(B>0){const _=Math.round(A/B*100),W=Math.round(m/B*100),j=Math.round(S/B*100),F=Math.round(I/B*100),U=Math.round(x/B*100),G=L=>`${Math.floor(L/60)}m ${L%60<10?"0":""}${L%60}s`,J=[{num:5,name:"Maximum / Anaerobic",range:"> 171 bpm",pct:U,durStr:G(x),color:"#ef4444"},{num:4,name:"Threshold / Hard",range:"152\u2013171 bpm",pct:F,durStr:G(I),color:"#f59e0b"},{num:3,name:"Aerobic / Moderate",range:"133\u2013152 bpm",pct:j,durStr:G(S),color:"#10b981"},{num:2,name:"Easy / Fat Oxidation Base",range:"114\u2013133 bpm",pct:W,durStr:G(m),color:"#00F0FF"},{num:1,name:"Warm Up / Active Recovery",range:"< 114 bpm",pct:_,durStr:G(A),color:"#8b9db5"}];let D=J[0];return J.forEach(L=>{L.pct>D.pct&&(D=L)}),{zones:J,dominantZoneText:"Dominant: Z"+D.num+" ("+D.durStr+" \u2022 "+D.pct+"%)"}}}const n=t.durationMin||t.duration_min||30,s=t.avgHr||t.avg_hr||115,e=t.maxHr||t.max_hr||150,o=`${t.name||""} ${t.subTitle||t.sub_title||""}`.toLowerCase(),v=o.includes("walk")||o.includes("stroll"),w=o.includes("strength")||o.includes("barbell")||o.includes("lift")||o.includes("gym"),d=o.includes("jump")||o.includes("plyo")||o.includes("tuck");let r,f,y,N,b;v||s<95?(r=88,f=12,y=0,N=0,b=0):w?(r=22,f=48,y=22,N=8,b=0):d||e>=162?(r=10,f=25,y=35,N=22,b=8):s<=122?(r=12,f=58,y=24,N=6,b=0):s<=135?(r=8,f=28,y=46,N=15,b=3):(r=5,f=20,y=35,N=28,b=12);const u=a=>{const A=Math.round(a*60),m=Math.floor(A/60),S=A%60;return`${m}m ${S<10?"0":""}${S}s`},l=[{num:5,name:"Maximum / Anaerobic",range:"> 171 bpm",pct:b,durStr:u(n*b/100),color:"#ef4444"},{num:4,name:"Threshold / Hard",range:"152\u2013171 bpm",pct:N,durStr:u(n*N/100),color:"#f59e0b"},{num:3,name:"Aerobic / Moderate",range:"133\u2013152 bpm",pct:y,durStr:u(n*y/100),color:"#10b981"},{num:2,name:"Easy / Fat Oxidation Base",range:"114\u2013133 bpm",pct:f,durStr:u(n*f/100),color:"#00F0FF"},{num:1,name:"Warm Up / Active Recovery",range:"< 114 bpm",pct:r,durStr:u(n*r/100),color:"#8b9db5"}];let T=l[0];return l.forEach(a=>{a.pct>T.pct&&(T=a)}),{zones:l,dominantZoneText:`Dominant: Z${T.num} (${T.durStr} \u2022 ${T.pct}%)`}}function generateHrSvgChart(t){const n=t.durationMin||t.duration_min||30;let s=t.avgHr||t.avg_hr||119,e=t.maxHr||t.max_hr||151,o=[];if(Array.isArray(t.hr_samples)&&t.hr_samples.length>=5){const D=[];for(const L of t.hr_samples){let R=null;typeof L=="number"?R=L:L&&typeof L=="object"&&(R=L.hr??L.bpm??L.value),R=Number(R),!isNaN(R)&&R>30&&R<250&&D.push(R)}if(D.length>=5){if(D.length>80){const R=(D.length-1)/79;for(let P=0;P<80;P++){const ee=Math.min(D.length-1,Math.round(P*R));o.push(D[ee])}}else o=D.slice();const L=D.reduce((R,P)=>R+P,0);s=Math.round(L/D.length),e=Math.max(...D)}}const w=o.length===0;if(w){const L=Math.max(50,s-40);for(let R=0;R<24;R++){const P=R/23;let ee;if(P<.15)ee=L+15+(s-L-15)*(P/.15);else if(P<.85){const V=(P-.15)/.7,Z=Math.sin(V*Math.PI*6),te=Math.exp(-Math.pow((V-.72)*8,2));ee=s+Z*9+te*(e-s)}else{const V=(P-.85)/.15;ee=s-5-(s-L-10)*V}o.push(Math.min(e,Math.max(L,ee)))}o[17]=e}const d=Math.max(40,Math.min(...o,s-30)),r=Math.max(e+12,168),f=Math.max(20,r-d),y=o.length,N=360,b=130,u=42,l=14,T=26,a=28,A=N-u-l,m=b-T-a,S=o.map((D,L)=>{const R=u+L/(y-1)*A,P=T+(1-(D-d)/f)*m;return{x:Math.round(R*10)/10,y:Math.round(P*10)/10,hr:Math.round(D)}});let I=`M ${S[0].x} ${S[0].y}`;for(let D=0;D<S.length-1;D++){const L=S[D],R=S[D+1],P=(L.x+R.x)/2;I+=` Q ${L.x} ${L.y}, ${P} ${(L.y+R.y)/2}`}const x=S[S.length-1];I+=` L ${x.x} ${x.y}`;const B=`${I} L ${x.x} ${b-a} L ${S[0].x} ${b-a} Z`,_=Math.round((T+(1-(s-d)/f)*m)*10)/10;let W=0,j=o[0];o.forEach((D,L)=>{D>=j&&(j=D,W=L)});const F=S[W]||S[0],U=w?"OPTICAL SENSOR MODEL":"OPTICAL SENSOR STREAM (GARMIN)",G=`hrGrad_${String(t.id).replace(/[^a-zA-Z0-9]/g,"_")}`,J=Math.round(n/2);return`
<svg viewBox="0 0 ${N} ${b}" style="width:100%; height:auto; overflow:visible; font-family:var(--font-mono);">
<defs>
<linearGradient id="${G}" x1="0" y1="0" x2="0" y2="1">
<stop offset="0%" stop-color="#00F0FF" stop-opacity="0.38"/>
<stop offset="70%" stop-color="#3B82F6" stop-opacity="0.12"/>
<stop offset="100%" stop-color="#8B5CF6" stop-opacity="0.0"/>
</linearGradient>
</defs>

      
<line x1="${u}" y1="${T}" x2="${N-l}" y2="${T}" stroke="rgba(255,255,255,0.06)" stroke-width="1"/>
<line x1="${u}" y1="${_}" x2="${N-l}" y2="${_}" stroke="rgba(56,189,248,0.4)" stroke-dasharray="3,3" stroke-width="1"/>
<line x1="${u}" y1="${b-a}" x2="${N-l}" y2="${b-a}" stroke="rgba(255,255,255,0.08)" stroke-width="1"/>

      
<text x="${u-4}" y="${_+4}" fill="#38bdf8" font-size="12.5" font-weight="700" text-anchor="end">${s}</text>
<text x="${u-4}" y="${T+10}" fill="var(--text-muted)" font-size="12.5" text-anchor="end">${r}</text>
<text x="${u-4}" y="${b-a}" fill="var(--text-muted)" font-size="12.5" text-anchor="end">${d}</text>

      
<path d="${B}" fill="url(#${G})"/>

      
<path d="${I}" fill="none" stroke="#00F0FF" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round" style="filter:drop-shadow(0 0 6px rgba(0,240,255,0.5));"/>

      
<text x="${u+2}" y="${T-8}" fill="${w?"var(--text-muted)":"#00F0FF"}" font-size="12.5" font-weight="800" letter-spacing="0.04em">${U}</text>

      
<text x="${N-l}" y="${_-5}" fill="#38bdf8" font-size="12.5" font-weight="700" text-anchor="end">Avg ${s} bpm</text>

      
<circle cx="${F.x}" cy="${F.y}" r="4" fill="#ef4444" stroke="#fff" stroke-width="1.5" style="filter:drop-shadow(0 0 6px rgba(239,68,68,0.8));"/>
<circle cx="${F.x}" cy="${F.y}" r="7" fill="none" stroke="#ef4444" stroke-width="1" opacity="0.6"/>
<text x="${F.x}" y="${Math.max(14,F.y-8)}" fill="#ef4444" font-size="12.5" font-weight="800" text-anchor="middle">Peak ${e}</text>

      
<text x="${u}" y="${b-6}" fill="var(--text-muted)" font-size="12.5">0:00</text>
<text x="${u+A/2}" y="${b-6}" fill="var(--text-muted)" font-size="12.5" text-anchor="middle">${J}:00</text>
<text x="${N-l}" y="${b-6}" fill="var(--text-muted)" font-size="12.5" text-anchor="end">${n.toFixed(1)}m</text>
</svg>
  `}function generateZoneBarsHtml(t){const{zones:n}=getGarminHrZoneBreakdown(t);return n.map(s=>`
<div style="display:flex; flex-direction:column; gap:2px; margin-bottom:6px;">
<div style="display:flex; justify-content:space-between; font-size:10.5px; line-height:1.2;">
<span style="color:#d4d4d8; font-weight:600;">
<span style="color:${s.color}; font-weight:800;">Z${s.num}</span> ${s.name} <small style="color:var(--text-muted); font-size:9.5px;">(${s.range})</small>
</span>
<span style="color:#fff; font-weight:700; font-family:var(--font-mono); font-variant-numeric:tabular-nums;">
          ${s.durStr} <small style="color:var(--text-muted);">(${s.pct}%)</small>
</span>
</div>
<div style="height:6px; background:rgba(255,255,255,0.06); border-radius:3px; overflow:hidden;">
<div style="height:100%; width:${s.pct}%; background:${s.color}; border-radius:3px; box-shadow:0 0 6px ${s.color}66;"></div>
</div>
</div>
  `).join("")}function generateTeDualGaugesHtml(t){const n=t.aerobicTe??t.aerobic_te,s=t.anaerobicTe??t.anaerobic_te,e=n!=null&&!Number.isNaN(Number(n))?Number(n):0,o=s!=null&&!Number.isNaN(Number(s))?Number(s):0,v=(r,f)=>r>=4.5?{label:"Overreaching",desc:f?"High neuromuscular & PCr fatigue":"Heavy aerobic strain requiring 48h rest",color:"#ef4444"}:r>=3.5?{label:"Highly Improving",desc:f?"Drastically expands glycolytic buffering":"Major stimulus for VO2max expansion",color:"#f59e0b"}:r>=2.5?{label:"Impacting / Building",desc:f?"Improves anaerobic work tolerance":"Stimulates aerobic base & stroke volume",color:"#10b981"}:r>=1.5?{label:"Maintaining Base",desc:f?"Minor anaerobic speed maintenance":"Maintains aerobic fitness & mitochondrial density",color:"#00F0FF"}:{label:"Minor Recovery Stimulus",desc:"Active recovery flush with negligible debt",color:"#38bdf8"},w=v(e,!1),d=v(o,!0);return`
<div style="display:grid; grid-template-columns:1fr 1fr; gap:8px;">
      
<div style="background:rgba(0,0,0,0.3); border:1px solid rgba(255,255,255,0.06); border-radius:8px; padding:8px 10px;">
<div style="display:flex; justify-content:space-between; align-items:baseline; gap:4px;">
<span style="font-size:9.5px; font-weight:800; color:var(--text-muted); text-transform:uppercase; white-space:nowrap; letter-spacing:0.02em;">Aerobic TE</span>
<span style="font-size:15px; font-weight:700; color:${w.color}; font-family:'Space Grotesk',sans-serif; font-variant-numeric:tabular-nums; white-space:nowrap;">${e.toFixed(1)} <small style="font-size:9.5px; color:var(--text-muted); font-weight:500;">/ 5.0</small></span>
</div>
<div style="height:5px; background:rgba(255,255,255,0.08); border-radius:3px; overflow:hidden; margin:5px 0;">
<div style="height:100%; width:${Math.min(100,e/5*100)}%; background:${w.color}; border-radius:3px;"></div>
</div>
<div style="font-size:10.5px; font-weight:700; color:#fff;">${w.label}</div>
<div style="font-size:9.5px; color:var(--text-muted); line-height:1.3; margin-top:2px;">${w.desc}</div>
</div>

      
<div style="background:rgba(0,0,0,0.3); border:1px solid rgba(255,255,255,0.06); border-radius:8px; padding:8px 10px;">
<div style="display:flex; justify-content:space-between; align-items:baseline; gap:4px;">
<span style="font-size:9.5px; font-weight:800; color:var(--text-muted); text-transform:uppercase; white-space:nowrap; letter-spacing:0.02em;">Anaerobic TE</span>
<span style="font-size:15px; font-weight:700; color:${d.color}; font-family:'Space Grotesk',sans-serif; font-variant-numeric:tabular-nums; white-space:nowrap;">${o.toFixed(1)} <small style="font-size:9.5px; color:var(--text-muted); font-weight:500;">/ 5.0</small></span>
</div>
<div style="height:5px; background:rgba(255,255,255,0.08); border-radius:3px; overflow:hidden; margin:5px 0;">
<div style="height:100%; width:${Math.min(100,o/5*100)}%; background:${d.color}; border-radius:3px;"></div>
</div>
<div style="font-size:10.5px; font-weight:700; color:#fff;">${d.label}</div>
<div style="font-size:9.5px; color:var(--text-muted); line-height:1.3; margin-top:2px;">${d.desc}</div>
</div>
</div>
  `}function _parseActivityTimestampMs(t){if(typeof t=="number"&&Number.isFinite(t)&&t>0)return t>1e12?t:t*1e3;if(!t||typeof t!="string")return 0;const n=t.trim();if(!n)return 0;const s=n.includes(" ")&&!n.includes("T")?n.replace(" ","T"):n,e=new Date(s).getTime();return Number.isFinite(e)?e:0}function _formatClockHHMM(t){if(!t||!Number.isFinite(t))return"";const n=new Date(t);return isNaN(n.getTime())?"":`${String(n.getHours()).padStart(2,"0")}:${String(n.getMinutes()).padStart(2,"0")}`}function _coerceSetWeightKg(t){if(typeof t=="number"&&Number.isFinite(t))return t;const n=String(t??"").trim().toLowerCase();if(!n||/^(body(?:weight)?|bw)$/.test(n))return 0;const s=n.replace(/^2\s*[×x]\s*/i,"").replace(/kg$/i,"").trim(),e=parseFloat(s);return Number.isFinite(e)?e:0}const _BARBELL_FULL_BAR_IDS=new Set(["barbell_squat","barbell_bench_press","barbell_rdl","barbell_pendlay_row","barbell_floor_press","barbell_zercher_squat","barbell_z_press","hip_thrust_weighted"]);function _isBarbellExerciseId(t){const n=String(t||"").trim().toLowerCase();return!n||n.startsWith("landmine_")||n.startsWith("kb_")||n.startsWith("db_")?!1:_BARBELL_FULL_BAR_IDS.has(n)}function _resolveEffectiveGarminWeightKg(t,n,s,e=null){return s>0&&t>0&&_isBarbellExerciseId(n)&&(e===null||e>=s)?Math.round((t+s)*10)/10:t}function _parsePulseLogWindowMs(t,n,s){if(!t||typeof t!="string")return{startMs:0,endMs:0};const e=t.trim(),o=e.match(/^(\d{1,2}):(\d{2})$/);if(o&&n&&/^\d{4}-\d{2}-\d{2}$/.test(n)){const[w,d,r]=n.split("-").map(Number);let f=new Date(w,d-1,r,Number(o[1]),Number(o[2]),0,0).getTime();return s>0&&s-f>6*3600*1e3&&(f+=24*3600*1e3),{startMs:f,endMs:f+59999}}const v=_parseActivityTimestampMs(e);return v>0?{startMs:v,endMs:v+59999}:{startMs:0,endMs:0}}function _garminCategoryMatchesPulseEx(t,n){const s=String(t||"").toLowerCase(),e=String(n||"").toLowerCase();if(!s||!e)return 0;const o=[{g:/squat|lunge|split_squat|thruster/,p:/squat|lunge/},{g:/bench|chest_press|floor_press|push_up|pushup|dip/,p:/bench|floor_press|pushup|dip|chest/},{g:/deadlift|rdl|good_morning|hip_hinge|swing/,p:/rdl|deadlift|swing|hinge/},{g:/row|pull_up|pullup|chin_up|lat_pull|curl/,p:/row|pullup|chin|curl/},{g:/shoulder_press|overhead_press|military_press|z_press/,p:/press|z_press|ohp/}];let v=-1,w=-1;return o.forEach((d,r)=>{d.g.test(s)&&v===-1&&(v=r),d.p.test(e)&&w===-1&&(w=r)}),v===-1||w===-1?0:v===w?1:-1}function decodeGarminStrengthSets(t){const n=t&&Array.isArray(t.exercise_sets)?t.exercise_sets:[];if(!n.length)return null;let e=_parseActivityTimestampMs(t.rawDate||t.date);const o=[],v=[];for(let u=0;u<n.length;u++){const l=n[u];if(!l||typeof l!="object")continue;const T=String(l.set_type||l.setType||"").toUpperCase(),a=Number(l.duration||0),A=Math.round(a);if(T==="REST"){A>0&&v.push(A),e>0&&a>0&&(e+=a*1e3);continue}if(T!=="ACTIVE")continue;const m=_parseActivityTimestampMs(l.start_time||l.startTime),S=m>0?m:e,I=S>0&&a>0?S+a*1e3:S;S>0&&(e=I);const x=Number(l.weight||0),B=x>=1e3?Math.round(x/1e3*10)/10:x>0?Math.round(x*10)/10:0,_=l.reps!==void 0&&l.reps!==null?l.reps:l.repetitionCount,W=_!=null&&_!==""&&!isNaN(Number(_))&&Number(_)>=0?Math.round(Number(_)):null;let j=0;u+1<n.length&&n[u+1]&&String(n[u+1].set_type||n[u+1].setType||"").toUpperCase()==="REST"&&(j=Math.round(Number(n[u+1].duration||0))),o.push({setNum:o.length+1,weightKg:B,weightLabel:B>0?`${B}kg`:"Bodyweight",shortWeightLabel:B>0?`${B}kg`:"BW",durationSec:A,reps:W,exerciseId:l.exercise_id?String(l.exercise_id):"",exerciseName:l.exercise_name?String(l.exercise_name).replace(/_/g," "):"",exerciseCategory:l.exercise_category||l.category?String(l.exercise_category||l.category).replace(/_/g," "):"",role:l.role?String(l.role):"",pulseSetNum:l.pulse_set_num!==void 0&&l.pulse_set_num!==null?Number(l.pulse_set_num):null,pulseWeightKg:l.pulse_weight_kg!==void 0&&l.pulse_weight_kg!==null?Number(l.pulse_weight_kg):null,pulseReps:l.pulse_reps!==void 0&&l.pulse_reps!==null?Number(l.pulse_reps):null,pulseTime:l.pulse_time?String(l.pulse_time):"",garminEffectiveWeightKg:l.garmin_effective_weight_kg!==void 0&&l.garmin_effective_weight_kg!==null?Number(l.garmin_effective_weight_kg):null,garminBarOffsetKg:l.garmin_bar_offset_kg!==void 0&&l.garmin_bar_offset_kg!==null?Number(l.garmin_bar_offset_kg):0,weightMismatch:l.weight_mismatch&&typeof l.weight_mismatch=="object"?l.weight_mismatch:null,restAfterSec:j,startMs:S,endMs:I,startClock:S>0?_formatClockHHMM(S):"",endClock:I>0?_formatClockHHMM(I):""})}if(!o.length)return null;const w=o.filter(u=>u.weightKg>0),d=w.length?Math.max(...w.map(u=>u.weightKg)):0,r=d>0?o.filter(u=>u.weightKg===d).length:0,f=v.length?Math.round(v.reduce((u,l)=>u+l,0)/v.length):0,y=o.reduce((u,l)=>u+l.durationSec,0),N=[];o.forEach(u=>{const l=u.weightKg>0?String(u.weightKg):"BW",T=N[N.length-1];T&&T.key===l?(T.count+=1,T.totalDur+=u.durationSec):N.push({key:l,weightKg:u.weightKg,count:1,totalDur:u.durationSec})});const b=N.map((u,l)=>{if(u.weightKg===0)return`${u.count}\xD7BW (${u.totalDur>=60?`${u.totalDur}s core hold`:`${u.totalDur}s`})`;const T=N[l+1];return T&&T.weightKg>0&&u.count<=2&&u.weightKg<=.78*T.weightKg?`${u.count}\xD7${u.weightKg}kg warm-up`:`${u.count}\xD7${u.weightKg}kg`});return{activeSets:o,activeCount:o.length,peakWeightKg:d,peakWeightCount:r,avgRestSec:f,totalTutSec:y,workingSummary:b.join(" \u2022 ")}}window.decodeGarminStrengthSets=decodeGarminStrengthSets;function alignGarminSetsWithPulse(t,n,s={}){const e=decodeGarminStrengthSets(t);if(!e||!e.activeSets.length||!n||!n.details||typeof n.details!="object")return null;const o=typeof isGarminBarbellPlateOnlyEnabled=="function"&&isGarminBarbellPlateOnlyEnabled()?20:0,v=s&&typeof s.barbellPlateOnlyOffsetKg=="number"&&Number.isFinite(s.barbellPlateOnlyOffsetKg)?s.barbellPlateOnlyOffsetKg:o,w=typeof getAllExercises=="function"?getAllExercises():[],d=String(t.rawDate||t.date||n.date||"").match(/\d{4}-\d{2}-\d{2}/),r=d?d[0]:"",f=[],y={};Object.entries(n.details).forEach(([i,p])=>{if(!p||!p.logged)return;const g=String(p.exercise_id||String(i||"").replace(/_(?:wu)?\d+$/,"")||"exercise");if(!y[g]){const ce=w.find(Q=>Q.id===g),ge=ce?ce.name:g.replace(/_/g," ").replace(/\b\w/g,Q=>Q.toUpperCase());y[g]={exId:g,exName:ge,items:[]},f.push(g)}const k=String(i).match(/_wu(\d+)$/),K=!!p.explicit_warmup||!!k,$=String(i).match(/_(\d+)$/),O=Number(p.warmup_num||(k?k[1]:y[g].items.length+1)),ie=K?0:Number(p.set_num||($?$[1]:y[g].items.length+1)),re=K?O:1e3+ie;y[g].items.push({key:i,raw:p,setNum:ie,isExplicitWarmup:K,sortKey:re})});const N=[];let b=0;if(f.forEach(i=>{const p=y[i];p.items.sort((g,k)=>g.sortKey-k.sortKey),p.items.forEach(g=>{const k=g.raw,K=_parsePulseLogWindowMs(k.time,r,b);K.startMs>0&&(b=K.startMs);const $=_coerceSetWeightKg(k.weight),O=k.reps!==void 0&&k.reps!==null&&!isNaN(Number(k.reps))?Math.round(Number(k.reps)):0;N.push({idx:N.length,key:g.key,exerciseId:i,exerciseName:p.exName,setNum:g.setNum,isExplicitWarmup:g.isExplicitWarmup,weightKg:$,weightLabel:$>0?`${$}kg`:"BW",reps:O,timeStr:k.time||"",logMinStartMs:K.startMs,logMinEndMs:K.endMs,isWarmupFlag:!!(k.is_warmup||k.status==="warmup")})})}),!N.length)return null;const u=e.activeSets,l=u.length,T=N.length;function a(i,p){let g=0;if(i.endMs>0&&p.logMinStartMs>0){let $=0;i.endMs<p.logMinStartMs?$=p.logMinStartMs-i.endMs:i.endMs>p.logMinEndMs&&($=i.endMs-p.logMinEndMs);const O=$/1e3;if(O>900)return-1/0;O<=15?g+=55:O<=45?g+=48:O<=90?g+=38:O<=180?g+=24:O<=360?g+=10:g+=-5-(O-360)/30,i.startMs>0&&p.logMinEndMs<i.startMs-3e4&&(g-=6)}else g+=20;const k=_resolveEffectiveGarminWeightKg(i.weightKg,p.exerciseId,v,p.weightKg);if(k===0&&p.weightKg===0)g+=30;else if(k>0&&p.weightKg>0){const $=Math.abs(k-p.weightKg),O=Math.min(k,p.weightKg)/Math.max(k,p.weightKg);$<=.5?g+=40:$<=2.5?g+=26:O>=.85?g+=14:O>=.65?g+=2:g-=28}else g-=15;if(i.reps!==null&&p.reps>0){const $=Math.abs(i.reps-p.reps);$===0?g+=20:$===1?g+=12:$===2?g+=5:$>=5&&(g-=6)}const K=_garminCategoryMatchesPulseEx(`${i.exerciseCategory} ${i.exerciseName}`,p.exerciseId);return K>0?g+=12:K<0&&(g-=8),g}const A=-18,m=Array.from({length:l+1},()=>new Array(T+1).fill(0)),S=Array.from({length:l+1},()=>new Array(T+1).fill(0));for(let i=1;i<=l;i++)m[i][0]=0,S[i][0]=1;for(let i=1;i<=T;i++)m[0][i]=m[0][i-1]+A,S[0][i]=2;for(let i=1;i<=l;i++)for(let p=1;p<=T;p++){const g=m[i-1][p],k=m[i][p-1]+A,K=a(u[i-1],N[p-1]),$=K>0?m[i-1][p-1]+K:-1/0;$>=g&&$>=k?(m[i][p]=$,S[i][p]=3):g>=k?(m[i][p]=g,S[i][p]=1):(m[i][p]=k,S[i][p]=2)}const I=new Array(l).fill(null),x=[];let B=l,_=T;for(;B>0||_>0;){const i=S[B][_];B>0&&_>0&&i===3?(I[B-1]=N[_-1],B--,_--):B>0&&(_===0||i===1)?B--:(x.unshift(N[_-1]),_--)}const W={},j=[];f.forEach(i=>{const p={exerciseId:i,exerciseName:y[i].exName,warmupSets:[],workingSets:[],extraSets:[],firstMatchedIdx:1/0,lastMatchedIdx:-1,workingWeightKg:0,firstPulseIsWarmup:y[i].items[0]?!!(y[i].items[0].raw.is_warmup||y[i].items[0].raw.status==="warmup"):!1};W[i]=p,j.push(p)});const F=u.map((i,p)=>{const g=I[p];if(!g)return{...i,garminIdx:p,role:"unmatched",pulseSet:null,weightMismatch:null,repDelta:null};const k=_resolveEffectiveGarminWeightKg(i.weightKg,g.exerciseId,v,g.weightKg),K=k!==i.weightKg?v:0,$=k>0?`${k}kg`:i.weightLabel,O=k>0?`${k}kg`:i.shortWeightLabel,ie=k>0&&g.weightKg>0&&Math.abs(k-g.weightKg)>2.5?{garminKg:k,rawPlatesKg:i.weightKg,barOffsetKg:K,pulseKg:g.weightKg}:null,re=i.reps!==null&&g.reps>0?i.reps-g.reps:null,ce=g.isExplicitWarmup?"warmup":"working",ge={...i,weightKg:k,weightLabel:$,shortWeightLabel:O,rawWatchWeightKg:i.weightKg,barOffsetKg:K,garminIdx:p,role:ce,exerciseId:g.exerciseId,exerciseName:g.exerciseName,pulseSet:g,weightMismatch:ie,repDelta:re},Q=W[g.exerciseId];return Q&&(g.isExplicitWarmup?Q.warmupSets.push(ge):(Q.workingSets.push(ge),p<Q.firstMatchedIdx&&(Q.firstMatchedIdx=p),p>Q.lastMatchedIdx&&(Q.lastMatchedIdx=p))),ge});j.forEach(i=>{const p=i.workingSets.map(g=>g.weightKg).filter(g=>g>0);if(p.length>0){const g=[...p].sort((k,K)=>k-K);i.workingWeightKg=g[Math.floor(g.length/2)]}else i.workingSets.length>0&&(i.workingWeightKg=i.workingSets[0].pulseSet.weightKg)});const U=[];F.forEach((i,p)=>{if(i.pulseSet)return;const g=j.find(K=>K.workingSets.length>0&&p>K.firstMatchedIdx&&p<K.lastMatchedIdx&&(K.workingWeightKg===0||Math.abs(_resolveEffectiveGarminWeightKg(i.weightKg,K.exerciseId,v,K.workingWeightKg)-K.workingWeightKg)<=2.5));if(g){const K=_resolveEffectiveGarminWeightKg(i.weightKg,g.exerciseId,v,g.workingWeightKg);K!==i.weightKg&&(i.rawWatchWeightKg=i.weightKg,i.barOffsetKg=v,i.weightKg=K,i.weightLabel=`${K}kg`,i.shortWeightLabel=`${K}kg`),i.role="extra_set",i.exerciseId=g.exerciseId,i.exerciseName=g.exerciseName,g.extraSets.push(i);return}const k=j.filter(K=>K.workingSets.length>0&&K.firstMatchedIdx>p).sort((K,$)=>K.firstMatchedIdx-$.firstMatchedIdx)[0];if(k){const K=F.slice(p+1,k.firstMatchedIdx).some(ie=>!!ie.pulseSet),$=_resolveEffectiveGarminWeightKg(i.weightKg,k.exerciseId,v,k.workingWeightKg),O=i.weightKg>0&&k.workingWeightKg>0&&$<=.78*k.workingWeightKg||i.weightKg===0&&k.workingWeightKg>0;if(!K&&O){$!==i.weightKg&&(i.rawWatchWeightKg=i.weightKg,i.barOffsetKg=v,i.weightKg=$,i.weightLabel=`${$}kg`,i.shortWeightLabel=`${$}kg`),i.role="warmup",i.exerciseId=k.exerciseId,i.exerciseName=k.exerciseName,k.warmupSets.push(i);return}}i.role="unmatched",U.push(i)});const G=j.filter(i=>i.warmupSets.length>0||i.workingSets.length>0||i.extraSets.length>0),J=G.map(i=>{const p=i.warmupSets.length,k=i.workingSets.concat(i.extraSets).length,K=i.workingWeightKg>0?`${i.workingWeightKg}kg`:"BW",$=i.workingSets.map(re=>re.pulseSet&&re.pulseSet.reps>0?re.pulseSet.reps:null).filter(re=>re!==null),O=$.length?` (${$.join(",")}r)`:"",ie=[];return p>0&&ie.push(`${p} WU`),k>0&&ie.push(`${k}\xD7${K}${O}`),`${i.exerciseName}: ${ie.join(" + ")}`});F.forEach(i=>{i.pulseSet&&(i.exerciseId=i.pulseSet.exerciseId,i.exerciseName=i.pulseSet.exerciseName)});const D=F.filter(i=>i.role==="working").length,L=F.filter(i=>i.role==="warmup").length,R=F.filter(i=>i.role==="extra_set").length,P=F.some(i=>i.reps!==null),ee=F.reduce((i,p)=>i+(p.reps||0),0),V=Number(t.total_reps||0)>0?Number(t.total_reps):P?ee:null,Z=N.reduce((i,p)=>i+(p.reps||0),0),te=V!==null&&V>Z&&L+R+U.length>0?V-Z:0;return{decoded:e,annotatedSets:F,exerciseGroups:G,unmatchedSets:U,unmatchedPulse:x,matchedCount:D,warmupCount:L,extraCount:R,hasPerSetGarminReps:P,garminTotalReps:V,pulseTotalReps:Z,inferredWarmupReps:te,matchedSummary:J.join(" \u2022 ")}}window.alignGarminSetsWithPulse=alignGarminSetsWithPulse;function _buildAlignedFromBackendEnrichedSets(t,n){if(!n||!Array.isArray(n.activeSets)||!n.activeSets.length||!n.activeSets.some(a=>a.exerciseId&&a.role))return null;const e={},o=[],v=[],w=[];n.activeSets.forEach((a,A)=>{const m=a.exerciseId||"",S=a.exerciseName||(m?m.replace(/_/g," ").replace(/\b\w/g,U=>U.toUpperCase()):""),I=a.role||(m?"working":"unmatched");let x=null,B=null;if(I==="working"&&m){const U=a.pulseReps!==null?a.pulseReps:a.reps!==null?a.reps:0;x={exerciseId:m,exerciseName:S,setNum:a.pulseSetNum||1,weightKg:a.pulseWeightKg!==null?a.pulseWeightKg:a.weightKg,reps:U,timeStr:a.pulseTime||""},a.reps!==null&&U>0&&(B=a.reps-U)}const _=a.weightMismatch?{garminKg:a.weightMismatch.garminKg??a.weightMismatch.garmin_kg,pulseKg:a.weightMismatch.pulseKg??a.weightMismatch.pulse_kg,barOffsetKg:Number(a.weightMismatch.barOffsetKg??a.weightMismatch.bar_offset_kg??0)||0,rawPlatesKg:a.weightMismatch.rawPlatesKg??a.weightMismatch.garmin_raw_plates_kg??null}:null,W=a.garminEffectiveWeightKg!==null&&a.garminEffectiveWeightKg>0?a.garminEffectiveWeightKg:_&&_.garminKg>0?_.garminKg:a.weightKg,j=Number(a.barOffsetKg||a.garminBarOffsetKg||_&&_.barOffsetKg||0)||0,F={...a,weightKg:W,weightLabel:W>0?`${W}kg`:a.weightLabel,shortWeightLabel:W>0?`${W}kg`:a.shortWeightLabel,rawWatchWeightKg:a.weightKg,barOffsetKg:j,garminIdx:A,role:I,exerciseId:m,exerciseName:S,pulseSet:x,repDelta:B,weightMismatch:_};w.push(F),m&&(I==="warmup"||I==="working"||I==="extra_set")?(e[m]||(e[m]={exerciseId:m,exerciseName:S,warmupSets:[],workingSets:[],extraSets:[],workingWeightKg:0},o.push(e[m])),I==="warmup"?e[m].warmupSets.push(F):I==="extra_set"?e[m].extraSets.push(F):e[m].workingSets.push(F)):v.push(F)});const d=o.map(a=>{const A=a.workingSets.map(W=>W.weightKg).filter(W=>W>0).sort((W,j)=>W-j);a.workingWeightKg=A.length?A[Math.floor(A.length/2)]:a.workingSets[0]?.pulseSet?.weightKg||0;const m=a.warmupSets.length,S=a.workingSets.length+a.extraSets.length,I=a.workingWeightKg>0?`${a.workingWeightKg}kg`:"BW",x=a.workingSets.map(W=>W.pulseSet&&W.pulseSet.reps>0?W.pulseSet.reps:null).filter(W=>W!==null),B=x.length?` (${x.join(",")}r)`:"",_=[];return m>0&&_.push(`${m} WU`),S>0&&_.push(`${S}\xD7${I}${B}`),`${a.exerciseName}: ${_.join(" + ")}`}),r=w.filter(a=>a.role==="working").length,f=w.filter(a=>a.role==="warmup").length,y=w.filter(a=>a.role==="extra_set").length,N=w.some(a=>a.reps!==null),b=w.reduce((a,A)=>a+(A.reps||0),0),u=Number(t.total_reps||0)>0?Number(t.total_reps):N?b:null,l=w.reduce((a,A)=>a+(A.pulseSet&&A.pulseSet.reps||0),0),T=u!==null&&u>l&&f+y+v.length>0?u-l:0;return{decoded:n,annotatedSets:w,exerciseGroups:o,unmatchedSets:v,unmatchedPulse:[],matchedCount:r,warmupCount:f,extraCount:y,hasPerSetGarminReps:N,garminTotalReps:u,pulseTotalReps:l,inferredWarmupReps:T,matchedSummary:t.matched_exercises_summary||d.join(" \u2022 ")}}function _isEmptyGhostSessionEntry(t){return!(!t||typeof t!="object"||t.conditioningDrill&&typeof t.conditioningDrill=="object"||Number(t.setsLogged||0)>0||t.details&&typeof t.details=="object"&&Object.values(t.details).some(s=>s&&typeof s=="object"&&s.logged!==!1))}function groupBackToBackActivities(t,n=null){const s=Array.isArray(t)?t.filter(Boolean):[];if(s.length<=1)return s.map(d=>({...d}));const e=s.map((d,r)=>{const f=_parseActivityTimestampMs(d.rawDate||d.date),y=Number(d.durationMin??d.duration_min??0)||0,N=f>0&&y>0?f+y*6e4:f,u=`${d.name||""} ${d.activity_type_key||""}`.toLowerCase().includes("strength"),l=!!(n&&typeof n.get=="function"&&d.id!=null&&n.get(String(d.id)));return{act:d,idx:r,startMs:f,endMs:N,durMin:y,isStrength:u,hasMatch:l}}),o=new Map,v=new Set;e.forEach(d=>{if(!(d.durMin>0&&d.durMin<=15)||d.isStrength||d.hasMatch||!(d.startMs>0))return;const r=e.filter(f=>{if(f.idx===d.idx||f.startMs<=d.startMs||f.durMin<=d.durMin)return!1;const y=(f.startMs-d.endMs)/6e4;return y>=-3&&y<=15}).sort((f,y)=>f.startMs-y.startMs);if(r.length>0){const f=r[0];o.has(f.idx)||o.set(f.idx,[]),o.get(f.idx).push(d.act),v.add(d.idx)}});const w=[];return e.forEach(d=>{if(v.has(d.idx))return;const r={...d.act};if(o.has(d.idx)){const f=o.get(d.idx).slice().sort((y,N)=>_parseActivityTimestampMs(y.rawDate||y.date)-_parseActivityTimestampMs(N.rawDate||N.date));r._pairedWarmups=f}w.push(r)}),w}function renderHistoryList(){const t=document.getElementById("trainViewHistory");if(!t)return;const n=typeof recentActivitiesData<"u"&&Array.isArray(recentActivitiesData)?recentActivitiesData:window.BAKED_LIVE_STATE&&window.BAKED_LIVE_STATE.garmin&&Array.isArray(window.BAKED_LIVE_STATE.garmin.recent_activities)?window.BAKED_LIVE_STATE.garmin.recent_activities:[],s=document.getElementById("btnTrainHistory");s&&(s.innerText=`History (${n.length})`);const e=typeof escapeHtml=="function"?escapeHtml:(r=>String(r??"").replace(/[&<>"']/g,f=>({"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;","'":"&#39;"})[f]));t.innerHTML="";const v=(typeof window<"u"&&window.BAKED_LIVE_STATE&&Array.isArray(window.BAKED_LIVE_STATE.session_history)?window.BAKED_LIVE_STATE.session_history:[]).filter(_isEmptyGhostSessionEntry).length;if(v>0){const r=document.createElement("div");r.style.cssText="margin-bottom:8px; padding:8px 10px; border-radius:10px; background:rgba(245,158,11,0.1); border:1px solid rgba(245,158,11,0.35); display:flex; justify-content:space-between; align-items:center; gap:8px; flex-wrap:wrap;",r.innerHTML=`<span style="font-size:11px; font-weight:700; color:#fde68a;">\u{1F9F9} ${v} empty 0-set session draft${v===1?"":"s"} found</span><button type="button" onclick="pruneEmptyGhostSessions()" style="padding:4px 9px; font-size:10.5px; font-weight:800; border-radius:6px; border:1px solid rgba(245,158,11,0.5); background:rgba(245,158,11,0.2); color:#fde68a; cursor:pointer;">Clean Up</button>`,t.appendChild(r)}const w=typeof buildGarminPulseMatchMap=="function"?buildGarminPulseMatchMap(n):null;groupBackToBackActivities(n,w).forEach(r=>{const f=typeof formatActivityDisplay=="function"?formatActivityDisplay(r):{isToday:!1,displayDate:r.date||""},y=f.isToday,N=f.displayDate,b=w?w.get(String(r.id))||null:typeof getMatchedPulseSessionForGarmin=="function"?getMatchedPulseSessionForGarmin(r,n):null,u=typeof getEgmWorkoutBreakdown=="function"?getEgmWorkoutBreakdown(r,y,b):{recoveryPill:"",primaryTakeaway:"",achievements:[],stressors:[],recoveryProtocol:[]},l=getGarminHrZoneBreakdown(r),T=Array.isArray(r.hr_samples)&&r.hr_samples.length>=5,a=T?"OPTICAL SENSOR STREAM (GARMIN)":"OPTICAL SENSOR MODEL",A=decodeGarminStrengthSets(r),m=A&&b?alignGarminSetsWithPulse(r,b):A?_buildAlignedFromBackendEnrichedSets(r,A):null,S=b?String(b.id||b.client_event_id||""):"",I=b?String(b.dateStr||String(b.date||"").slice(0,10)):"";let x="",B=[];if(b){let z=b.title||"";z||(b.preset==="gym"?z="Option A: Heavy Barbell Strength & Hinge":b.preset==="combat"?z="Option B: Hybrid Work Capacity Circuit":z="Pulse Strength Session");const ne=[r.total_sets?`${r.total_sets} Garmin Sets`:b.setsLogged?`${b.setsLogged} Sets Logged`:"",r.avgHr?`${r.avgHr} bpm HR`:"",r.calories?`${r.calories} kcal`:""].filter(Boolean).join(" \u2022 ");let ae="";if(b.details&&typeof b.details=="object"){const Y={},se=[],fe=typeof getAllExercises=="function"?getAllExercises():[];Object.entries(b.details).forEach(([M,E])=>{if(!E||!E.logged)return;const H=E.exercise_id||String(M||"").replace(/_(?:wu)?\d+$/,"")||"exercise";if(!Y[H]){const be=fe.find(ye=>ye.id===H);Y[H]={exId:H,name:be?be.name:H.replace(/_/g," ").replace(/\b\w/g,ye=>ye.toUpperCase()),sets:[],plainSets:[]},se.push(H)}const X=String(M).match(/_wu(\d+)$/),q=!!E.explicit_warmup||!!X,C=String(M).match(/_(\d+)$/),c=Number(E.warmup_num||(X?X[1]:Y[H].sets.length+1)),le=q?0:Number(E.set_num||(C?C[1]:Y[H].sets.length+1)),oe=q?c:1e3+le,de=E.weight==="Bodyweight"||E.weight==="Body"||E.weight===0||E.weight==="0",ue=de?0:Number(String(E.weight??"").replace(/^2\s*[×x]\s*/i,"").replace(/kg$/i,"")),pe=!de&&E.weight!==void 0&&E.weight!==null&&E.weight!==""?`${E.weight}kg`:de?"BW":"",me=Number(E.reps||0),xe=`${me}r`,he=pe?`${pe} \xD7 ${xe}`:xe;Y[H].sets.push({detailKey:M,sortKey:oe,isExplicitWu:q,wNum:Number.isFinite(ue)?ue:0,rNum:Number.isFinite(me)?me:0,labelStr:he}),Y[H].plainSets.push(q?`WU ${he}`:he)});const h=se.map(M=>Y[M]);B=h.map(M=>`${e(M.name)} (${e(M.plainSets.join(", "))})`),h.length>0&&(ae=`
<div style="margin-top:6px; display:grid; grid-template-columns:repeat(auto-fit, minmax(180px, 1fr)); gap:4px; font-size:10.5px;">
              ${h.map(M=>{M.sets.sort((C,c)=>C.sortKey-c.sortKey);const E=m&&Array.isArray(m.exerciseGroups)?m.exerciseGroups.find(C=>C.exerciseId===M.exId):null,H={};E&&Array.isArray(E.workingSets)&&E.workingSets.forEach(C=>{C.weightMismatch&&C.pulseSet&&C.pulseSet.key&&(H[C.pulseSet.key]=C.weightMismatch.garminKg)});const X=E&&Array.isArray(E.warmupSets)?E.warmupSets.filter(C=>!C.pulseSet).map(C=>{const c=C.weightKg>0?`${C.weightKg}kg`:"BW",le=C.reps!==null?` \xD7 ${C.reps}r`:"";return`<span title="Warm-up recorded on Garmin watch" style="display:inline-flex; align-items:center; gap:2px; font-size:9.5px; font-family:var(--font-mono); font-weight:700; padding:1px 5px; border-radius:4px; background:rgba(245,158,11,0.16); border:1px solid rgba(245,158,11,0.45); color:#fbbf24;">\u{1F525} WU ${e(c)}${e(le)} \u231A</span>`}).join(""):"",q=M.sets.map(C=>{const c=H[C.detailKey]!==void 0?String(H[C.detailKey]):"",le=c!=="",oe=C.isExplicitWu?"background:rgba(245,158,11,0.16); border:1px solid rgba(245,158,11,0.45); color:#fbbf24;":le?"background:rgba(245,158,11,0.14); border:1px solid rgba(245,158,11,0.55); color:#fde68a;":"background:rgba(0,229,255,0.08); border:1px solid rgba(0,229,255,0.22); color:var(--cyan);",de=C.isExplicitWu?"\u{1F525} WU ":"";return`<button type="button" data-sess-id="${e(S)}" data-sess-date="${e(I)}" data-detail-key="${e(C.detailKey)}" data-ex-name="${e(M.name)}" data-weight="${e(C.wNum)}" data-reps="${e(C.rNum)}" data-watch-weight="${e(c)}" onclick="openEditHistorySetModal(this.dataset.sessId, this.dataset.sessDate, this.dataset.detailKey, this.dataset.exName, Number(this.dataset.weight), Number(this.dataset.reps), this.dataset.watchWeight)" title="Tap to edit weight or reps" style="cursor:pointer; font-family:var(--font-mono); font-size:10px; font-weight:700; padding:1px 5px; border-radius:4px; ${oe}">${de}${e(C.labelStr)} \u270E</button>`}).join("");return`
<div style="background:rgba(255,255,255,0.03); border:1px solid rgba(255,255,255,0.06); border-radius:6px; padding:5px 7px;">
<div style="font-weight:700; color:#fff; margin-bottom:4px;">${e(M.name)}</div>
<div style="display:flex; flex-wrap:wrap; gap:4px; align-items:center;">${X}${q}</div>
</div>
              `}).join("")}
</div>
          `)}else if(b.conditioningDrill){const Y=b.conditioningDrill,se=Y.totalSeconds?`${Math.round(Y.totalSeconds/60)}m`:"";ae=`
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
              <button type="button" class="header-pill-btn" data-act-id="${e(r.id)}" onclick="unlinkGarminPulseMatch(this.dataset.actId)" title="Unlink Pulse session from this Garmin recording" style="padding:1px 6px; font-size:9.5px; background:rgba(255,255,255,0.06); border:1px solid rgba(255,255,255,0.14); color:var(--text-secondary); cursor:pointer;">\u2715 Unlink</button>
            </div>
</div>
          ${ae}
</div>
      `}let _="";if(A){const z=A.avgRestSec>0?` \u2022 Avg Rest ${A.avgRestSec}s`:"";let ne="",ae=A.workingSummary,Y="";if(m){const se=[`${m.matchedCount} Matched`];m.warmupCount>0&&se.push(`${m.warmupCount} Warm-up${m.warmupCount===1?"":"s"}`),m.extraCount>0&&se.push(`${m.extraCount} Extra`),ne=`${A.activeCount} Active Sets \u2022 ${se.join(" + ")}${z}`,ae=m.matchedSummary||A.workingSummary;const fe=(c,le="")=>{const oe=c.startClock&&c.endClock?`${c.startClock}\u2013${c.endClock}`:"",de=c.restAfterSec>0?` \u2022 ${c.restAfterSec}s Rest`:"",ue=c.exerciseName||le||c.pulseSet&&c.pulseSet.exerciseName||"";if(c.role==="warmup")return`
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
${b&&pe.key?`<button type="button" data-sess-id="${e(S)}" data-sess-date="${e(I)}" data-detail-key="${e(pe.key)}" data-watch-wt="${e(c.weightMismatch.garminKg)}" data-reps="${e(pe.reps)}" onclick="quickApplyWatchWeightToPulseSet(this.dataset.sessId, this.dataset.sessDate, this.dataset.detailKey, Number(this.dataset.watchWt), Number(this.dataset.reps))" style="cursor:pointer; font-family:var(--font-mono); font-size:9.5px; font-weight:800; padding:2px 6px; border-radius:4px; background:rgba(245,158,11,0.22); border:1px solid rgba(245,158,11,0.55); color:#fde68a;">\u26A1 Use Watch ${e(c.weightMismatch.garminKg)}kg</button>`:""}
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
</div>`}).join(""),M=[];m.exerciseGroups.forEach(c=>{[...c.warmupSets,...c.workingSets,...c.extraSets].forEach(le=>{M.push({...le,_grpName:c.exerciseName})})});const E=M.filter(c=>c.pulseSet&&c.pulseSet.key&&(c.weightMismatch||c.reps!==null&&c.repDelta!==0));let H="";E.length>0&&b&&(typeof window<"u"&&(window._garminDiffRegistry||(window._garminDiffRegistry={}),window._garminDiffRegistry[String(r.id)]={actId:String(r.id),sessionId:S,sessionDate:I,title:r.subTitle||r.sub_title||r.name||sessionName||"Workout",items:E.map(c=>({detailKey:c.pulseSet.key,exerciseName:c.exerciseName||c._grpName||c.pulseSet.exerciseName||c.pulseSet.key,setNum:c.pulseSet.setNum,pulseWeight:Number(c.weightMismatch?c.weightMismatch.pulseKg:c.weightKg||0),watchWeight:Number(c.weightMismatch?c.weightMismatch.garminKg:c.weightKg||0),pulseReps:Number(c.pulseSet.reps||0),watchReps:c.reps!==null?Number(c.reps):Number(c.pulseSet.reps||0)}))}),H=`
<div style="margin-top:6px;">
<button type="button" data-act-id="${e(r.id)}" onclick="openGarminDiffReviewModal(this.dataset.actId)" style="width:100%; padding:6px 10px; border-radius:7px; border:1px solid rgba(245,158,11,0.55); background:rgba(245,158,11,0.16); color:#fde68a; font-size:11px; font-weight:800; cursor:pointer;">\u26A1 Review ${E.length} Watch ${E.length===1?"Diff":"Diffs"} (1-Tap Sync)</button>
</div>`);const X=m.unmatchedSets.length>0?`
<div style="margin-bottom:6px;">
<div style="font-size:10px; font-weight:800; color:var(--text-muted); margin-bottom:4px;">Other Watch Sets</div>
<div style="display:grid; grid-template-columns:repeat(auto-fit, minmax(185px, 1fr)); gap:5px;">
${m.unmatchedSets.map(fe).join("")}
</div>
</div>`:"",q=[];m.garminTotalReps!==null&&q.push(`\u231A ${m.garminTotalReps} Garmin reps`),q.push(`\u{1F4F1} ${m.pulseTotalReps} Pulse reps`),m.inferredWarmupReps>0&&q.push(`\u{1F525} ~${m.inferredWarmupReps} warm-up/unlogged reps`);const C=`
<div style="margin-top:6px; padding:6px 8px; background:rgba(16,185,129,0.08); border:1px solid rgba(16,185,129,0.25); border-radius:6px; font-size:10.5px; color:#d1fae5; font-family:var(--font-mono);">
<strong style="color:#10b981;">\u{1F517} Rep Reconciliation:</strong> ${e(q.join(" \u2022 "))}
</div>`;Y=`${h}${X}${C}${H||""}`}else{const se=A.peakWeightKg>0?`Peak Load ${A.peakWeightKg}kg (${A.peakWeightCount} working ${A.peakWeightCount===1?"set":"sets"})`:"Bodyweight / Core";ne=`${A.activeCount} Active Sets \u2022 ${se}${z}`;const fe=B.length>0?`<div style="margin-top:6px; padding:6px 8px; background:rgba(16,185,129,0.08); border:1px solid rgba(16,185,129,0.25); border-radius:6px; font-size:10.5px; color:#d1fae5;">
<strong style="color:#10b981;">\u{1F517} Pulse Rep Cross-Reference:</strong> ${B.join(" \u2022 ")}
</div>`:"";Y=`
<div style="display:grid; grid-template-columns:repeat(auto-fit, minmax(175px, 1fr)); gap:5px;">
                ${A.activeSets.map(h=>`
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
              ${fe}`}_=`
<div style="margin:6px 0 8px; background:rgba(0,229,255,0.06); border:1px solid rgba(0,229,255,0.24); border-radius:9px; padding:8px 10px;">
          
<div style="font-size:10.5px; font-weight:800; color:var(--cyan); letter-spacing:0.02em;">
            \u231A GARMIN F\u0112NIX 8 SET TELEMETRY: <span style="color:#fff;">${e(ne)}</span>
</div>
<div style="font-size:10px; color:var(--text-muted); margin-top:3px; font-family:var(--font-mono);">
            ${e(ae)}
</div>
          
<details style="margin-top:6px; background:rgba(0,0,0,0.28); border:1px solid rgba(255,255,255,0.07); border-radius:7px; overflow:hidden;">
<summary style="font-size:10.5px; font-weight:700; color:var(--text-secondary); padding:6px 9px; cursor:pointer; list-style:none; display:flex; justify-content:space-between; align-items:center;">
<span>\u{1F52C} View All ${A.activeCount} Garmin Watch Sets &amp; Rest Intervals (${A.totalTutSec}s TUT)</span>
<span style="color:var(--text-muted);">\u25BE</span>
</summary>
<div style="padding:8px 9px; border-top:1px solid rgba(255,255,255,0.06);">
              ${Y}
</div>
</details>
</div>
      `}const W=r.subTitle||r.sub_title||r.name||"Workout",j=/^(cardio|indoor_cardio|cardio_training|hiit|hiit_training|strength|strength_training|fitness_equipment)$/i.test(String(W).trim()),F=!!(r.user_notes&&String(r.user_notes).trim()||!j),U=j&&b&&b.title?`${b.title} (Garmin ${W})`:W,G=r.source==="manual_app_entry",J=!b&&!G&&typeof getUnclaimedPulseSessionsForActivity=="function"?getUnclaimedPulseSessionsForActivity(r,n,w):[],D=J.length>0?`<button type="button" class="header-pill-btn" data-act-id="${e(r.id)}" data-session-key="${e(J[0]._matchKey)}" onclick="linkGarminPulseMatch(this.dataset.actId, this.dataset.sessionKey)" title="Link ${e(J[0].title||"Pulse Workout")}" style="padding:3px 8px; font-size:11px; background:rgba(16,185,129,0.12); border:1px solid rgba(16,185,129,0.35); color:#10b981; cursor:pointer;">\u{1F517} Link Pulse</button>`:"",L=!G&&!F&&!b?`<button type="button" class="header-pill-btn" data-act-id="${e(r.id)}" onclick="openAnnotateModal(this.dataset.actId)" style="padding:3px 8px; font-size:11px; background:rgba(0,229,255,0.12); border:1px solid rgba(0,229,255,0.35); color:var(--primary); cursor:pointer;">\u{1F3F7}\uFE0F Tag Activity</button>`:"",R=G?`<button type="button" class="header-pill-btn" data-act-id="${e(r.id)}" onclick="deleteHistoryActivity(this.dataset.actId)" title="Delete this logged entry" style="padding:3px 8px; font-size:11px; background:rgba(239,68,68,0.12); border:1px solid rgba(239,68,68,0.35); color:#fca5a5; cursor:pointer;">\u{1F5D1} Delete</button>`:"",P=Array.isArray(r._pairedWarmups)?r._pairedWarmups:[],ee=P.reduce((z,ne)=>z+(Number(ne.durationMin??ne.duration_min??0)||0),0),V=P.reduce((z,ne)=>z+(Number(ne.calories||0)||0),0),Z=r.durationMin??r.duration_min??0,te=P.length>0?`${Number((Number(Z||0)+ee).toFixed(1))} min (${Math.round(ee)}m WU + ${Z}m)`:`${Z} min`,i=(Number(r.calories||0)||0)+V,p=P.length>0?`<span style="font-size:10px; font-weight:800; background:rgba(245,158,11,0.14); border:1px solid rgba(245,158,11,0.38); color:#fbbf24; padding:1px 6px; border-radius:4px;">\u{1F525} +${Math.round(ee)}m Warm-Up Paired</span>`:"",g=P.length>0?`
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
      `:"",k=r.avgHr??r.avg_hr??null,K=r.maxHr??r.max_hr??null,$=Number(r.aerobicTe??r.aerobic_te??0),O=Number(r.anaerobicTe??r.anaerobic_te??0),ie=/walk|run|ruck|hike/i.test(`${r.name||""} ${W} ${r.activity_type_key||""}`),re=r.steps?Number(r.steps):ie&&Z?Math.round(Number(Z)*91.5):0,ce=r.distance_miles?Number(r.distance_miles):re>0?Number((re/1810).toFixed(2)):0,ge=ie&&re>0?`<span>\u2022</span><span style="color:var(--cyan); font-weight:700;">\u{1F463} ${re.toLocaleString()} activity steps${ce>0?` (${ce} mi)`:""}</span>`:"",Q=document.createElement("div");Q.className=`history-card ${y?"today-highlight":""}`,Q.style.background=y?"#141a24":"#11141c",Q.style.border=y?"1px solid rgba(0, 229, 255, 0.4)":"1px solid rgba(255,255,255,0.08)",Q.style.borderRadius="14px",Q.style.padding="12px 14px",Q.innerHTML=`
      
<div class="history-top-row" style="display:flex; justify-content:space-between; align-items:flex-start; margin-bottom:6px;">
<div>
<div class="history-title" style="font-size:14px; font-weight:800; color:#fff; display:flex; align-items:center; gap:6px; flex-wrap:wrap;">
            ${e(U)}
            ${p}
</div>
<div class="history-meta-row" style="font-size:11.5px; color:var(--text-muted); margin-top:2px; display:flex; flex-wrap:wrap; gap:6px; align-items:center;">
<span>${e(N)}</span>
<span>\u2022</span>
<span>\u23F1 ${e(te)}</span>
<span>\u2022</span>
<span style="color:var(--primary); font-weight:800;">\u{1F525} ${i} kcal</span>
            ${ge}
</div>
</div>
<div style="display:flex; flex-direction:column; align-items:flex-end; gap:4px;">
          ${y?'<span style="font-size:10px; font-weight:900; color:var(--primary); background:rgba(0,229,255,0.15); border:1px solid rgba(0,229,255,0.3); padding:2px 7px; border-radius:4px; letter-spacing:0.04em;">TODAY</span>':""}
          ${u.recoveryPill}
</div>
</div>

      ${g}
      ${x}
      ${_}

      
<div style="font-size:11.5px; color:#d4d4d8; line-height:1.4; margin:4px 0 8px; padding:6px 10px; background:rgba(255,255,255,0.03); border:1px solid rgba(255,255,255,0.05); border-radius:8px;">
        ${u.primaryTakeaway}
</div>

      
<div class="history-stats-grid" style="display:grid; grid-template-columns:repeat(4, 1fr); gap:4px; background:rgba(0,0,0,0.3); border:1px solid rgba(255,255,255,0.05); border-radius:8px; padding:6px 4px; text-align:center;">
<div>
<div class="hstat-num" style="font-size:13px; font-weight:800; color:var(--primary);">${r.calories||0}</div>
<div class="hstat-lbl" style="font-size:9.5px; color:var(--text-muted); text-transform:uppercase;">Active Burn</div>
</div>
<div>
<div class="hstat-num" style="font-size:13px; font-weight:800; color:#fff;">${k||"--"}<small style="font-size:10px; color:var(--text-muted);">bpm</small></div>
<div class="hstat-lbl" style="font-size:9.5px; color:var(--text-muted); text-transform:uppercase;">Avg HR</div>
</div>
<div>
<div class="hstat-num" style="font-size:13px; font-weight:800; color:#38bdf8;">${K||"--"}<small style="font-size:10px; color:var(--text-muted);">bpm</small></div>
<div class="hstat-lbl" style="font-size:9.5px; color:var(--text-muted); text-transform:uppercase;">Peak HR</div>
</div>
<div>
<div class="hstat-num" style="font-size:13px; font-weight:800; color:#a78bfa;">${$.toFixed(1)} / ${O.toFixed(1)}</div>
<div class="hstat-lbl" style="font-size:9.5px; color:var(--text-muted); text-transform:uppercase;">Aerobic/Anaer</div>
</div>
</div>

      
<div style="margin-top:6px; background:rgba(0,0,0,0.3); border:1px solid rgba(255,255,255,0.05); border-radius:8px; padding:6px 10px;">
<div style="display:flex; justify-content:space-between; align-items:center; font-size:10px; margin-bottom:5px;">
<span style="color:var(--text-muted); font-weight:700; text-transform:uppercase; letter-spacing:0.04em;">Garmin HR Intensity Zones</span>
<span style="color:var(--primary); font-weight:700; font-family:var(--font-mono); font-size:10.5px;">${l.dominantZoneText}</span>
</div>
<div style="display:flex; height:6px; border-radius:3px; overflow:hidden; gap:2px; background:rgba(255,255,255,0.06);">
          ${l.zones.filter(z=>z.pct>0).map(z=>`<div style="height:100%; width:${z.pct}%; background:${z.color}; border-radius:2px; box-shadow:0 0 4px ${z.color}88;" title="Z${z.num}: ${z.durStr} (${z.pct}%)"></div>`).join("")}
</div>
</div>

      
<div class="benefits-toggle-btn" data-act-id="${e(r.id)}" onclick="toggleBenefitAccordion(this.dataset.actId)" style="margin-top:8px; display:flex; justify-content:space-between; align-items:center; background:rgba(255,255,255,0.04); border:1px solid rgba(255,255,255,0.06); padding:8px 12px; border-radius:8px; cursor:pointer; font-size:11.5px; font-weight:700; color:var(--cyan);">
<span>\u{1F52C} View Garmin Telemetry, Charts & Recovery (6 sections)</span>
<span class="accordion-arrow" id="arrow_${e(r.id)}" style="transition:transform 0.2s;">\u25BE</span>
</div>

<div class="benefits-accordion-body" id="benefit_body_${e(r.id)}" style="display:none; flex-direction:column; gap:10px; margin-top:8px; padding:12px; background:rgba(0,0,0,0.45); border:1px solid rgba(255,255,255,0.08); border-radius:12px; font-size:11.5px; line-height:1.45;">
        
        
<div style="background:linear-gradient(180deg, rgba(30,41,59,0.3) 0%, rgba(10,15,29,0.6) 100%); border:1px solid rgba(56,189,248,0.2); border-radius:10px; padding:10px 12px;">
<div style="display:flex; justify-content:space-between; align-items:center; margin-bottom:6px;">
<span style="font-size:11px; font-weight:800; color:#fff; text-transform:uppercase; letter-spacing:0.05em; display:flex; align-items:center; gap:5px;">
<span style="color:var(--primary);">\u{1F4C8}</span> Heart Rate Telemetry Curve
</span>
<span style="font-size:10px; font-weight:700; color:${T?"var(--primary)":"var(--text-muted)"};">${a}</span>
</div>
          ${generateHrSvgChart(r)}
</div>

        
<div style="background:linear-gradient(180deg, rgba(30,41,59,0.3) 0%, rgba(10,15,29,0.6) 100%); border:1px solid rgba(56,189,248,0.2); border-radius:10px; padding:10px 12px;">
<div style="display:flex; justify-content:space-between; align-items:center; margin-bottom:6px;">
<span style="font-size:11px; font-weight:800; color:#fff; text-transform:uppercase; letter-spacing:0.05em; display:flex; align-items:center; gap:5px;">
<span style="color:#f59e0b;">\u{1F4CA}</span> 5-Zone Physiological Intensity
</span>
<span style="font-size:10px; font-weight:700; color:var(--text-muted);">Max HR: 190 bpm</span>
</div>
          ${generateZoneBarsHtml(r)}
</div>

        
<div style="background:linear-gradient(180deg, rgba(30,41,59,0.3) 0%, rgba(10,15,29,0.6) 100%); border:1px solid rgba(56,189,248,0.2); border-radius:10px; padding:10px 12px;">
<div style="display:flex; justify-content:space-between; align-items:center; margin-bottom:8px;">
<span style="font-size:11px; font-weight:800; color:#fff; text-transform:uppercase; letter-spacing:0.05em; display:flex; align-items:center; gap:5px;">
<span style="color:#a78bfa;">\u{1F3AF}</span> Firstbeat Training Effect (TE)
</span>
<span style="font-size:10px; font-weight:700; color:var(--text-muted);">0.0 \u2013 5.0 Scale</span>
</div>
          ${generateTeDualGaugesHtml(r)}
</div>

        
<div style="border-left:2px solid var(--primary); padding-left:8px;">
<div style="font-size:11px; font-weight:800; color:var(--primary); text-transform:uppercase; letter-spacing:0.04em; margin-bottom:4px;">
            \u2713 4. What This Workout Achieved
</div>
<div style="color:#d4d4d8; display:flex; flex-direction:column; gap:4px;">
            ${(u.achievements||[]).map(z=>`<div>${z}</div>`).join("")}
</div>
</div>

        
<div style="border-left:2px solid #f59e0b; padding-left:8px; margin-top:2px;">
<div style="font-size:11px; font-weight:800; color:#f59e0b; text-transform:uppercase; letter-spacing:0.04em; margin-bottom:4px;">
            \u26A0\uFE0F 5. Potential Stressors & Biomechanical Impact
</div>
<div style="color:#d4d4d8; display:flex; flex-direction:column; gap:4px;">
            ${(u.stressors||[]).map(z=>`<div>${z}</div>`).join("")}
</div>
</div>

        
<div style="border-left:2px solid #38bdf8; padding-left:8px; margin-top:2px;">
<div style="font-size:11px; font-weight:800; color:#38bdf8; text-transform:uppercase; letter-spacing:0.04em; margin-bottom:4px;">
            \u{1F6E1}\uFE0F 6. Recommended Recovery Protocol & Window
</div>
<div style="color:#d4d4d8; display:flex; flex-direction:column; gap:4px;">
            ${(u.recoveryProtocol||[]).map(z=>`<div>${z}</div>`).join("")}
</div>
</div>

</div>

<div style="margin-top:8px; display:flex; justify-content:space-between; align-items:center; flex-wrap:wrap; gap:6px;">
<span style="font-size:10.5px; color:var(--text-muted);">${G?"Pulse Logged Entry":"Garmin Telemetry"} \u2022 ID: ${e(r.id)}</span>
<div style="display:flex; align-items:center; gap:6px; flex-wrap:wrap;">
${D}
${L}
${R}
<button class="header-pill-btn" style="padding:3px 8px; font-size:11px; background:rgba(255,255,255,0.04); border:1px solid rgba(255,255,255,0.08); color:var(--text-secondary);" data-act-id="${e(r.id)}" onclick="openAnnotateModal(this.dataset.actId)">
          Annotate Notes \u270E
</button>
</div>
</div>
    `,t.appendChild(Q)})}let _renphoHistoryCache=null,_renphoHistoryFetchedAtMs=0;async function renderRenphoTrendChart(t={}){let n=Array.isArray(_renphoHistoryCache)?_renphoHistoryCache:[];const s=!!(t&&t.force===!0),e=Date.now()-_renphoHistoryFetchedAtMs>300*1e3;if(s||n.length===0||e)try{const h=await(typeof pulseApiFetch=="function"?pulseApiFetch("/api/renpho/history?days=30",{promptAuthOn401:!1}):fetch("/api/renpho/history?days=30"));if(h&&h.ok){const M=await h.json(),E=Array.isArray(M)||M&&Array.isArray(M.history),H=Array.isArray(M)?M:M&&Array.isArray(M.history)?M.history:[];E&&(s||H.length>0||n.length===0)&&(n=H,_renphoHistoryCache=H,_renphoHistoryFetchedAtMs=Date.now(),typeof window<"u"&&(window.PULSE_RENPHO_HISTORY=H))}}catch(h){console.warn("[RenphoChart] Fetch failed, using fallback live state:",h)}try{const h=document.getElementById("bodyAvg7dWeightVal");if(h&&Array.isArray(n)&&n.length>0){const M=n[n.length-1],E=Number(M&&(M["7d_avg_weight"]??M.weight_kg));Number.isFinite(E)&&E>0&&(h.innerText=`7-Day EMA: ${E.toFixed(2)} kg`)}}catch{}let o=document.getElementById("renphoTrendChartContainer");if(!o){o=document.createElement("div"),o.id="renphoTrendChartContainer";const h=document.getElementById("renphoSyncTime"),M=h?h.closest(".card"):document.querySelector("#tab-body .card")||document.querySelector(".card");M?M.appendChild(o):(document.getElementById("tab-today")||document.querySelector("main")||document.body).appendChild(o)}if(!o)return;o.style.marginTop="14px",o.style.paddingTop="12px",o.style.borderTop="1px solid rgba(255,255,255,0.06)";const v=()=>{const h=typeof window<"u"&&window.BAKED_LIVE_STATE?window.BAKED_LIVE_STATE:{},M=h.renpho||h.athlete||(typeof window<"u"?window.athleteProfile:null)||{},E=Number(M.weight_kg),H=Number(M.body_fat_pct),X=Number(M.lean_mass_kg),q=Number.isFinite(E)&&E>0?`Latest reading: ${E.toFixed(2)} kg${Number.isFinite(H)&&H>0?` \u2022 ${H.toFixed(1)}% BF`:""}${Number.isFinite(X)&&X>0?` \u2022 ${X.toFixed(2)} kg LBM`:""}`:"Sync Renpho or log a manual weigh-in to begin tracking.";o.innerHTML=`
<div style="background:rgba(255,255,255,0.03); border:1px dashed rgba(255,255,255,0.14); border-radius:12px; padding:16px; text-align:center;">
<div style="font-size:12px; font-weight:800; color:#e4e4e7; margin-bottom:4px;">Need \u2265 2 weigh-ins to plot 30-day trend</div>
<div style="font-size:11px; color:var(--text-muted);">${q}</div>
</div>`};if(!n||n.length<2){v();return}const w=h=>{const M=h&&h.timestamp!==void 0&&h.timestamp!==null?Number(h.timestamp):NaN;if(Number.isFinite(M)&&M>0)return M<1e11?M*1e3:M;if(h&&h.date_str){const E=new Date(h.date_str).getTime();if(Number.isFinite(E)&&E>0)return E}return 0};n=n.slice().sort((h,M)=>w(h)-w(M));const d=n.map(h=>{const M=w(h)||Date.now(),E=new Date(M),H=isNaN(E.getTime())?"":`${E.getMonth()+1}/${E.getDate()}`;return{ts:M,dateLabel:H,dateStr:h.date_str||H,bf:Number(h.body_fat_pct||0),lm:Number(h.lean_mass_kg||0),wt:Number(h.weight_kg||0)}}).filter(h=>h.bf>5&&h.lm>20);if(d.length<2){v();return}const r=7*86400*1e3;d.forEach((h,M)=>{const E=d.slice(0,M+1).filter(q=>h.ts-q.ts<=r),H=E.reduce((q,C)=>q+C.bf,0)/E.length,X=E.reduce((q,C)=>q+C.lm,0)/E.length;h.maBf=Math.round(H*100)/100,h.maLm=Math.round(X*100)/100});const f=d[0],y=d[d.length-1],b=Math.max(86400*1e3,y.ts-f.ts)/(7*86400*1e3),l=(y.bf-f.bf)/b,T=f.wt&&f.lm?f.wt-f.lm:f.wt*(f.bf/100),m=((y.wt&&y.lm?y.wt-y.lm:y.wt*(y.bf/100))-T)/b,S=`${m<=0?"":"+"}${m.toFixed(2)} kg/wk`,I=`${l<=0?"":"+"}${l.toFixed(2)} %/wk`,x=d.map(h=>h.bf),B=d.map(h=>h.lm),_=Math.min(...x),W=Math.max(...x),j=Math.min(...B),F=Math.max(...B),U=Math.max(.15,(W-_)*.12),G=Math.floor((_-U)*10)/10,J=Math.ceil((W+U)*10)/10,D=Math.max(.4,J-G),L=Math.max(.2,(F-j)*.12),R=Math.floor((j-L)*10)/10,P=Math.ceil((F+L)*10)/10,ee=Math.max(.6,P-R),V=380,Z=180,te=50,i=54,p=24,g=28,k=V-te-i,K=Z-p-g,$=d.map((h,M)=>{const E=Math.round((te+M/Math.max(1,d.length-1)*k)*10)/10,H=Math.round((p+(1-(h.bf-G)/D)*K)*10)/10,X=Math.round((p+(1-(h.maBf-G)/D)*K)*10)/10,q=Math.round((p+(1-(h.lm-R)/ee)*K)*10)/10,C=Math.round((p+(1-(h.maLm-R)/ee)*K)*10)/10;return{...h,x:E,yBf:H,yBfMa:X,yLm:q,yLmMa:C}}),O=h=>{if($.length===1)return`M ${$[0].x} ${$[0][h]}`;let M=`M ${$[0].x} ${$[0][h]}`;for(let H=0;H<$.length-1;H++){const X=$[H],q=$[H+1],C=(X.x+q.x)/2;M+=` Q ${X.x} ${X[h]}, ${C} ${(X[h]+q[h])/2}`}const E=$[$.length-1];return M+=` L ${E.x} ${E[h]}`,M},ie=O("yBf"),re=O("yBfMa"),ce=O("yLm"),ge=O("yLmMa"),Q=`${ie} L ${$[$.length-1].x} ${Z-g} L ${$[0].x} ${Z-g} Z`,z=p,ne=Math.round((p+K*.5)*10)/10,ae=Z-g,Y=d[0].dateLabel||"D-30",se=d[Math.floor(d.length/2)].dateLabel||"D-15",fe=d[d.length-1].dateLabel||"Today";o.innerHTML=`
    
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
          ${S} <small style="color:var(--text-secondary); font-size:9.5px; font-weight:600;">(${I})</small>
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

        
<circle cx="${$[$.length-1].x}" cy="${$[$.length-1].yBf}" r="4" fill="#00F0FF" stroke="#fff" stroke-width="1.5" style="filter:drop-shadow(0 0 6px rgba(0,240,255,0.9));"/>
<circle cx="${$[$.length-1].x}" cy="${$[$.length-1].yLm}" r="4" fill="#10b981" stroke="#fff" stroke-width="1.5" style="filter:drop-shadow(0 0 6px rgba(16,185,129,0.9));"/>

        
<text x="${te}" y="${Z-6}" fill="var(--text-muted)" font-size="12.5">${Y}</text>
<text x="${te+k/2}" y="${Z-6}" fill="var(--text-muted)" font-size="12.5" text-anchor="middle">${se}</text>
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
<span>Min: <strong style="color:#00F0FF;">${_.toFixed(1)}%</strong></span>
<span>Max: <strong style="color:#94a3b8;">${W.toFixed(1)}%</strong></span>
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
  `}let _strengthHistoryCache=null,_strengthHistoryFetchedAtMs=0;async function renderStrengthProgressionChart(t={}){let n=_strengthHistoryCache&&typeof _strengthHistoryCache=="object"?_strengthHistoryCache:{},s={};const e=!!(t&&t.force===!0),o=Object.keys(n).length>0,v=Date.now()-_strengthHistoryFetchedAtMs>300*1e3;if(e||!o||v)try{const x=await(typeof pulseApiFetch=="function"?pulseApiFetch("/api/strength/history?days=30",{promptAuthOn401:!1}):fetch("/api/strength/history?days=30"));if(x&&x.ok){const B=await x.json();n=B&&B.exercises||B||{},_strengthHistoryCache=n,_strengthHistoryFetchedAtMs=Date.now()}}catch(x){console.warn("[StrengthChart] Fetch failed, falling back to baked prescriptions:",x)}s=(typeof window<"u"&&window.BAKED_LIVE_STATE?window.BAKED_LIVE_STATE:{}).strength_prescriptions||(typeof window<"u"?window.strengthPrescriptions:null)||{};const d=typeof getAllExercises=="function"?getAllExercises():[],r=(x,B,_)=>{const W=d.find(J=>J&&J.id===x),j=W?typeof W.getBaseWeight=="function"?W.getBaseWeight():W.targetWeight:NaN,F=W?typeof W.getBaseReps=="function"?W.getBaseReps():W.targetReps:NaN,U=typeof j=="number"&&Number.isFinite(j)&&j>0?j:B,G=typeof F=="number"&&Number.isFinite(F)&&F>0?F:_;return{weight:U,reps:G,e1rm:Number((U*(1+G/30)).toFixed(1))}},f=r("barbell_squat",100,8),y=r("barbell_rdl",70,8),N=r("barbell_floor_press",95,6),b=r("barbell_pendlay_row",85,8),u=[{key:"barbell_squat",name:"Barbell Back Squat",icon:"\u{1F3CB}\uFE0F",family:"Quad & Knee Extensor Power",defaultWeight:f.weight,defaultReps:f.reps,defaultE1rm:f.e1rm},{key:"barbell_rdl",name:"Barbell Romanian Deadlift (RDL)",icon:"\u26A1",family:"Hamstring & Glute Hinge Anchor",defaultWeight:y.weight,defaultReps:y.reps,defaultE1rm:y.e1rm},{key:"barbell_floor_press",name:"Barbell Floor Press",icon:"\u{1F6E1}\uFE0F",family:"Horizontal Push / Strict Triceps Power",defaultWeight:N.weight,defaultReps:N.reps,defaultE1rm:N.e1rm},{key:"barbell_pendlay_row",name:"Barbell Pendlay Row",icon:"\u{1F680}",family:"Explosive Dead-Stop Lat Pull",defaultWeight:b.weight,defaultReps:b.reps,defaultE1rm:b.e1rm}];let l=document.getElementById("strengthProgressionContainer");if(!l){l=document.createElement("div"),l.id="strengthProgressionContainer";const x=document.getElementById("trainViewPrescribed")||document.getElementById("tab-train")||document.getElementById("todayTrainingContainer");x?x.appendChild(l):(document.querySelector("main")||document.body).appendChild(l)}l.style.marginTop="14px",l.style.display="flex",l.style.flexDirection="column",l.style.gap="10px";let T="";const a=(x,B)=>{if(typeof x=="number"&&Number.isFinite(x))return x;if(typeof x=="string"){const W=x.match(/-?\d+(?:\.\d+)?/);if(W)return Number(W[0])}const _=Number(x);return Number.isFinite(_)&&_>0?_:B};for(const x of u){const B=s[x.key]||{},_=n[x.key]||[],W=a(B.weight,x.defaultWeight),j=a(B.reps,x.defaultReps),F=a(B.e1rm,x.defaultE1rm),U=a(B.last_logged_weight??(_.length?_[_.length-1].weight:W),W),G=a(B.last_logged_reps??(_.length?_[_.length-1].reps:j),j),J=a(B.last_e1rm??(_.length?_[_.length-1].e1rm:F),F),D=B.progression_ready===!0||B.status==="progression_ready"||U>W||J>F,L=_.slice(-4);let R,P;if(L.length>=2)R=L.map((p,g)=>({label:g===L.length-1?"Now":`S${g+1}`,val:Number(Number(p.e1rm||F).toFixed(1)),isCurrent:g===L.length-1})),P=R[R.length-1].val.toFixed(1);else{const p=Number(Number(L.length===1?L[0].e1rm||F:D?Math.max(J,F):F).toFixed(1));R=[{label:"Now",val:p,isCurrent:!0}],P=p.toFixed(1)}const ee=Math.min(...R.map(p=>p.val)),V=Math.max(...R.map(p=>p.val)),Z=Math.max(6,V-ee+3),te=R.map(p=>{const g=Math.max(12,Math.round((p.val-(ee-1.5))/Z*36)),k=p.isCurrent&&D,K=k?"background:linear-gradient(180deg, #00F0FF 0%, #10b981 100%); box-shadow:0 0 10px rgba(0,240,255,0.6);":p.isCurrent?"background:#38bdf8;":"background:rgba(255,255,255,0.18);";return`
<div style="display:flex; flex-direction:column; align-items:center; justify-content:flex-end; height:100%; gap:3px;">
<span style="font-size:9.5px; font-weight:800; font-family:var(--font-mono); color:${k?"#00F0FF":p.isCurrent?"#fff":"var(--text-muted)"};">${p.val}</span>
<div style="width:100%; max-width:32px; height:${g}px; ${K} border-radius:3px;"></div>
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
              Prescribed: <span style="color:#e2e8f0; font-weight:700;">${W}kg \xD7 ${j}</span> \u2022 ${x.family}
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
    `}const A=typeof escapeHtml=="function"?escapeHtml:(x=>String(x??"")),m=Number(window.BAKED_LIVE_STATE?.athlete_profile?.weight_kg||window.BAKED_LIVE_STATE?.weight_kg||81)||81,S=computeStrengthMilestones(s,n,m),I=S.length>0?`
<div style="margin-top:8px; padding:9px 11px; background:rgba(255,255,255,0.02); border:1px solid rgba(0,229,255,0.22); border-radius:10px;">
<div style="display:flex; justify-content:space-between; align-items:center; margin-bottom:6px;">
<strong style="font-size:10.5px; color:#fff; letter-spacing:0.06em; text-transform:uppercase;">\u{1F3C6} Strength Standards &amp; PR Milestones</strong>
<span style="font-size:10px; color:var(--text-muted); font-family:var(--font-mono);">@ ${A(m)}kg BW</span>
</div>
<div style="display:grid; grid-template-columns:repeat(2, minmax(0, 1fr)); gap:6px;">
${S.map(x=>`
<div style="background:rgba(0,0,0,0.28); border:1px solid rgba(255,255,255,0.06); border-radius:7px; padding:6px 8px;">
<div style="display:flex; justify-content:space-between; align-items:center; gap:4px; font-size:10px;">
<span style="color:#e2e8f0; font-weight:700;">${A(x.label)}</span>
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
    ${I}
  `}function computeStrengthMilestones(t={},n={},s=81){const e=Math.max(45,Number(s)||81),o=typeof window<"u"&&window.PULSE_ANALYTICS_SUMMARY&&window.PULSE_ANALYTICS_SUMMARY.strength_prs||{},v=(T,a=0,A=8)=>{const m=Array.isArray(n&&n[T])?n[T]:[];let S=Number(o[T]&&o[T].e1rm||0)||0;const I=t&&t[T];if(I&&Number(I.e1rm)>S&&(S=Number(I.e1rm)),I&&Number(I.weight)>0&&Number(I.reps)>0){const x=Number(I.weight)*(1+Number(I.reps)/30);x>S&&(S=x)}return m.forEach(x=>{x&&!x.is_warmup&&Number(x.e1rm)>S&&(S=Number(x.e1rm))}),S<=0&&a>0&&(S=a*(1+A/30)),Math.round(S*10)/10},w=(T,a=6)=>{const A=t&&t[T];let m=A&&Number(A.reps)||0;return(Array.isArray(n&&n[T])?n[T]:[]).forEach(I=>{I&&!I.is_warmup&&Number(I.reps)>m&&(m=Number(I.reps))}),m>0?m:a},d=v("barbell_bench_press",75,8),r=Math.round(e*1/2.5)*2.5,f=v("barbell_squat",100,8),y=Math.round(e*1.25/2.5)*2.5,N=v("barbell_rdl",70,8),b=Math.round(e*1.5/2.5)*2.5,u=w("pull_ups",6),l=12;return[{key:"barbell_bench_press",label:"Bench 1.0\xD7BW",current:d,target:r,currentText:`${d}kg`,targetText:`${r}kg`,pct:Math.round(d/Math.max(1,r)*100)},{key:"barbell_squat",label:"Squat 1.25\xD7BW",current:f,target:y,currentText:`${f}kg`,targetText:`${y}kg`,pct:Math.round(f/Math.max(1,y)*100)},{key:"barbell_rdl",label:"RDL 1.5\xD7BW",current:N,target:b,currentText:`${N}kg`,targetText:`${b}kg`,pct:Math.round(N/Math.max(1,b)*100)},{key:"pull_ups",label:"Pull-Ups",current:u,target:l,currentText:`${u}r`,targetText:`${l}r`,pct:Math.round(u/Math.max(1,l)*100)}]}let _editHistorySetCtx=null;function _ensureEditHistorySetModal(){if(typeof document>"u")return null;let t=document.getElementById("editHistorySetModal");return t||(t=document.createElement("div"),t.id="editHistorySetModal",t.className="modal-overlay",t.setAttribute("role","dialog"),t.setAttribute("aria-modal","true"),t.innerHTML=`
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
</div>`,document.body&&document.body.appendChild(t),t)}function openEditHistorySetModal(t,n,s,e,o,v,w){const d=_ensureEditHistorySetModal();if(!d)return;const r=w!=null&&String(w).trim()!==""&&Number.isFinite(Number(w))?Number(w):null;_editHistorySetCtx={sessionId:String(t||""),sessionDate:String(n||""),detailKey:String(s||""),exName:String(e||"Exercise"),watchWeightKg:r};const f=document.getElementById("editHistSetTitle"),y=document.getElementById("editHistSetSub"),N=document.getElementById("editHistWeightInput"),b=document.getElementById("editHistRepsInput"),u=document.getElementById("editHistWatchHint"),l=document.getElementById("editHistWatchHintText"),T=document.getElementById("btnEditHistUseWatch");f&&(f.innerText=`Edit ${e||"Set"}`),y&&(y.innerText=`${s} \u2022 ${n||"Today"}`),N&&(N.value=String(Number.isFinite(Number(o))?Number(o):0)),b&&(b.value=String(Number.isFinite(Number(v))?Number(v):0)),u&&l&&T&&(r!==null&&r>0?(u.style.display="flex",l.innerText=`Garmin watch recorded ${r}kg`,T.innerText=`Use ${r}kg`):u.style.display="none"),d.classList.add("open")}function closeEditHistorySetModal(){const t=document.getElementById("editHistorySetModal");t&&t.classList.remove("open"),_editHistorySetCtx=null}function stepEditHistorySetModal(t,n){const s=t==="weight"?"editHistWeightInput":"editHistRepsInput",e=document.getElementById(s);if(!e)return;const o=Number(e.value||0),v=t==="weight"?Math.max(0,Math.round((o+Number(n||0))*10)/10):Math.max(0,Math.round(o+Number(n||0)));e.value=String(v),typeof beep=="function"&&beep(520,.04)}function applyWatchWeightInEditModal(){if(!_editHistorySetCtx||_editHistorySetCtx.watchWeightKg===null)return;const t=document.getElementById("editHistWeightInput");t&&(t.value=String(_editHistorySetCtx.watchWeightKg))}function _applyEditedSetLocallyAndRefresh(t,n,s,e){try{const o=localStorage.getItem("pulse_session_history");if(o){const v=JSON.parse(o);if(Array.isArray(v)){let w=!1;v.forEach(d=>{if(!d||!d.details||typeof d.details!="object")return;const r=String(d.id||d.client_event_id||""),f=String(d.date||"").slice(0,10),y=n.sessionId&&r===n.sessionId,N=(!n.sessionId||!r)&&n.sessionDate&&f===n.sessionDate;(y||N||d.details[n.detailKey])&&d.details[n.detailKey]&&(y||!n.sessionId||f===n.sessionDate)&&(Object.assign(d.details[n.detailKey],t&&t.updated_set?t.updated_set:{weight:s,reps:e}),w=!0)}),w&&localStorage.setItem("pulse_session_history",JSON.stringify(v))}}}catch{}t&&t.state?(window.BAKED_LIVE_STATE=t.state,typeof applyLiveStateToDom=="function"?applyLiveStateToDom(t.state):typeof renderHistoryList=="function"&&renderHistoryList()):typeof renderHistoryList=="function"&&renderHistoryList(),typeof renderStrengthProgressionChart=="function"&&renderStrengthProgressionChart({force:!0}),typeof fetchAnalyticsSummary=="function"&&fetchAnalyticsSummary(!0)}async function _submitHistorySetEdit(t,n,s){const o=await(typeof pulseApiFetch=="function"?pulseApiFetch:fetch)("/api/session/edit_set",{method:"POST",headers:{"Content-Type":"application/json"},body:JSON.stringify({session_id:t.sessionId||null,session_date:t.sessionDate||null,detail_key:t.detailKey,weight:n,reps:s}),timeoutMs:8e3,promptAuthOn401:!0});if(!o||!o.ok){let w="Could not save set edit";try{const d=await o.json();d&&d.detail&&(w=d.detail)}catch{}return typeof showToast=="function"&&showToast(`\u26A0\uFE0F ${w}`),!1}const v=await o.json();return _applyEditedSetLocallyAndRefresh(v,t,n,s),typeof beep=="function"&&beep(760,.08),typeof showToast=="function"&&showToast(`\u2713 Updated set to ${n}kg \xD7 ${s}r`),!0}async function saveEditedHistorySet(){if(!_editHistorySetCtx)return;const t=document.getElementById("editHistWeightInput"),n=document.getElementById("editHistRepsInput"),s=Number(t?t.value:0),e=Math.round(Number(n?n.value:0));if(!Number.isFinite(s)||s<0||s>500||!Number.isFinite(e)||e<0||e>200){typeof showToast=="function"&&showToast("Enter valid weight (0\u2013500kg) and reps (0\u2013200)");return}const o=document.getElementById("btnSaveEditedHistorySet");o&&(o.disabled=!0);const v={..._editHistorySetCtx};try{await _submitHistorySetEdit(v,s,e)&&closeEditHistorySetModal()}finally{o&&(o.disabled=!1)}}async function quickApplyWatchWeightToPulseSet(t,n,s,e,o){!s||!Number.isFinite(Number(e))||await _submitHistorySetEdit({sessionId:String(t||""),sessionDate:String(n||""),detailKey:String(s)},Number(e),Math.round(Number(o||0)))}async function deleteHistoryActivity(t){const n=String(t||"").trim();if(!n)return!1;const s=typeof pulseApiFetch=="function"?pulseApiFetch:fetch;try{if(typeof navigator>"u"||navigator.onLine!==!1){const e=await s("/api/session/delete",{method:"POST",headers:{"Content-Type":"application/json"},body:JSON.stringify({activity_id:n}),timeoutMs:8e3,promptAuthOn401:!0});if(e&&e.ok){const o=await e.json();o&&o.state&&(window.BAKED_LIVE_STATE=o.state)}}}catch{}if(typeof recentActivitiesData<"u"&&Array.isArray(recentActivitiesData)){recentActivitiesData=recentActivitiesData.filter(e=>!e||String(e.id||"")!==n);try{localStorage.setItem("pulse_recent_activities",JSON.stringify(recentActivitiesData.slice(0,60)))}catch{}}if(window.BAKED_LIVE_STATE&&window.BAKED_LIVE_STATE.garmin&&["today_activities","recent_activities"].forEach(e=>{Array.isArray(window.BAKED_LIVE_STATE.garmin[e])&&(window.BAKED_LIVE_STATE.garmin[e]=window.BAKED_LIVE_STATE.garmin[e].filter(o=>!o||String(o.id||"")!==n))}),typeof renderHistoryList=="function"&&renderHistoryList(),typeof renderTodayTrainingRecommendations=="function")try{renderTodayTrainingRecommendations()}catch{}return typeof fetchAnalyticsSummary=="function"&&fetchAnalyticsSummary(!0),typeof showToast=="function"&&showToast("\u{1F5D1} Entry deleted from History"),typeof beep=="function"&&beep(640,.06),!0}async function pruneEmptyGhostSessions(){const t=typeof pulseApiFetch=="function"?pulseApiFetch:fetch;let n=0;try{if(typeof navigator>"u"||navigator.onLine!==!1){const s=await t("/api/session/delete",{method:"POST",headers:{"Content-Type":"application/json"},body:JSON.stringify({prune_empty_ghosts:!0}),timeoutMs:8e3,promptAuthOn401:!0});if(s&&s.ok){const e=await s.json();n=Number(e.pruned_ghosts||0),e&&e.state&&(window.BAKED_LIVE_STATE=e.state)}}}catch{}window.BAKED_LIVE_STATE&&Array.isArray(window.BAKED_LIVE_STATE.session_history)&&(window.BAKED_LIVE_STATE.session_history=window.BAKED_LIVE_STATE.session_history.filter(s=>!_isEmptyGhostSessionEntry(s)));try{const s=localStorage.getItem("pulse_session_history");if(s){const e=JSON.parse(s);Array.isArray(e)&&localStorage.setItem("pulse_session_history",JSON.stringify(e.filter(o=>!_isEmptyGhostSessionEntry(o))))}}catch{}return typeof renderHistoryList=="function"&&renderHistoryList(),typeof showToast=="function"&&showToast(`\u{1F9F9} Cleaned up empty 0-set session drafts${n>0?` (${n})`:""}`),typeof beep=="function"&&beep(760,.07),!0}let _activeGarminDiffCtx=null;function openGarminDiffReviewModal(t){const n=typeof window<"u"&&window._garminDiffRegistry?window._garminDiffRegistry[String(t)]:null;if(!n||!Array.isArray(n.items)||n.items.length===0)return;_activeGarminDiffCtx=n;const s=document.getElementById("garminDiffReviewModal"),e=document.getElementById("garminDiffReviewTitle"),o=document.getElementById("garminDiffReviewRows"),v=typeof escapeHtml=="function"?escapeHtml:(w=>String(w??""));e&&(e.innerText=`\u231A ${n.title} \u2014 ${n.items.length} Watch Diffs`),o&&(o.innerHTML=n.items.map((w,d)=>`
<label style="display:flex; justify-content:space-between; align-items:center; gap:8px; padding:8px 10px; background:var(--surface-elevated); border:1px solid var(--border); border-radius:8px; cursor:pointer;">
<div style="display:flex; align-items:center; gap:8px;">
<input type="checkbox" id="garminDiffChk_${d}" checked style="width:16px; height:16px;" />
<div>
<div style="font-size:12px; font-weight:700; color:#fff;">${v(w.exerciseName)} \u2022 Set ${v(w.setNum)}</div>
<div style="font-size:10.5px; color:var(--text-muted); font-family:var(--font-mono);">App ${w.pulseWeight}kg \xD7 ${w.pulseReps}r \u2192 <strong style="color:#fbbf24;">Watch ${w.watchWeight}kg \xD7 ${w.watchReps}r</strong></div>
</div>
</div>
</label>
    `).join("")),s&&s.classList.add("open")}function closeGarminDiffReviewModal(){const t=document.getElementById("garminDiffReviewModal");t&&t.classList.remove("open")}async function applyGarminDiffReview(){if(!_activeGarminDiffCtx||!Array.isArray(_activeGarminDiffCtx.items))return!1;const t=[];if(_activeGarminDiffCtx.items.forEach((s,e)=>{const o=document.getElementById(`garminDiffChk_${e}`);(!o||o.checked)&&t.push({detail_key:s.detailKey,weight:s.watchWeight,reps:s.watchReps})}),t.length===0)return closeGarminDiffReviewModal(),!1;const n=document.getElementById("btnApplyGarminDiffs");n&&(n.disabled=!0,n.innerText="Syncing...");try{const e=await(typeof pulseApiFetch=="function"?pulseApiFetch:fetch)("/api/session/reconcile_garmin",{method:"POST",headers:{"Content-Type":"application/json"},body:JSON.stringify({session_id:_activeGarminDiffCtx.sessionId,session_date:_activeGarminDiffCtx.sessionDate,updates:t}),timeoutMs:1e4,promptAuthOn401:!0});if(e&&e.ok){const o=await e.json();return o&&o.state&&(window.BAKED_LIVE_STATE=o.state,typeof applyLiveStateToDom=="function"&&applyLiveStateToDom(o.state)),closeGarminDiffReviewModal(),typeof renderHistoryList=="function"&&renderHistoryList(),typeof showToast=="function"&&showToast(`\u2713 Reconciled ${o.updated_count||t.length} watch sets`),!0}}catch(s){console.warn("[GarminDiff] reconcile failed:",s),typeof showToast=="function"&&showToast("\u26A0\uFE0F Could not reconcile watch diffs")}finally{n&&(n.disabled=!1,n.innerText="Apply Selected Watch Sets")}return!1}typeof window<"u"&&(window.getGarminHrZoneBreakdown=getGarminHrZoneBreakdown,window.generateHrSvgChart=generateHrSvgChart,window.generateZoneBarsHtml=generateZoneBarsHtml,window.generateTeDualGaugesHtml=generateTeDualGaugesHtml,window.groupBackToBackActivities=groupBackToBackActivities,window.renderHistoryList=renderHistoryList,window.deleteHistoryActivity=deleteHistoryActivity,window.pruneEmptyGhostSessions=pruneEmptyGhostSessions,window.renderRenphoTrendChart=renderRenphoTrendChart,window.renderStrengthProgressionChart=renderStrengthProgressionChart,window.computeStrengthMilestones=computeStrengthMilestones,window.openEditHistorySetModal=openEditHistorySetModal,window.closeEditHistorySetModal=closeEditHistorySetModal,window.stepEditHistorySetModal=stepEditHistorySetModal,window.applyWatchWeightInEditModal=applyWatchWeightInEditModal,window.saveEditedHistorySet=saveEditedHistorySet,window.quickApplyWatchWeightToPulseSet=quickApplyWatchWeightToPulseSet,window.openGarminDiffReviewModal=openGarminDiffReviewModal,window.closeGarminDiffReviewModal=closeGarminDiffReviewModal,window.applyGarminDiffReview=applyGarminDiffReview);let _pulseChartsInitInFlight=!1;function initPulseCharts(){if(!_pulseChartsInitInFlight){_pulseChartsInitInFlight=!0;try{try{typeof renderRenphoTrendChart=="function"&&renderRenphoTrendChart()}catch(t){console.warn("[PulseCharts] renderRenphoTrendChart init warning:",t)}try{typeof renderStrengthProgressionChart=="function"&&renderStrengthProgressionChart()}catch(t){console.warn("[PulseCharts] renderStrengthProgressionChart init warning:",t)}}finally{_pulseChartsInitInFlight=!1}}}typeof document<"u"&&(document.readyState==="loading"?document.addEventListener("DOMContentLoaded",()=>initPulseCharts(),{once:!0}):initPulseCharts());
