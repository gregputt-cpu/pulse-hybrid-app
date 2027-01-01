(function(){"use strict";const Le="pulse_resilience_offline_db",D="checkin_queue",ae="pulse_resilience_offline_queue_v1",re="pulse_resilience_checkins_cache_v1";let h="",_e=!1,w=null,k={},L="",T=!1,ce=null,b={},le=!1,$="",S=null,P=!1,U=null,B=30,O="hrv_overnight",de=null,ue=!1,H="",z=null,pe=!1,ve=!1,J="";function d(e){return typeof escapeHtml=="function"?escapeHtml(e):String(e??"").replace(/[&<>"']/g,i=>({"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;","'":"&#39;"})[i])}function W(){return typeof window<"u"&&Array.isArray(window.RESILIENCE_METRICS)?window.RESILIENCE_METRICS:[]}function $e(e){if(typeof window<"u"&&typeof window.getResilienceBand=="function")return window.getResilienceBand(e);const i=Number(e);return i<=12?{key:"steady",label:"Steady"}:i<=19?{key:"building",label:"Building"}:{key:"high_strain",label:"High Strain"}}function Oe(e){if(typeof window<"u"&&typeof window.getResiliencePillTone=="function")return window.getResiliencePillTone(e);const i=Number(e);return i<=2?"steady":i===3?"building":"high_strain"}function _(){try{const e=Intl.DateTimeFormat().resolvedOptions().timeZone;if(e&&typeof e=="string")return e}catch{}return"Europe/London"}function ke(e,i){const t=String(e||"").split("-").map(Number);return t.length!==3||t.some(s=>!Number.isFinite(s))?e:new Date(Date.UTC(t[0],t[1]-1,t[2]+Number(i||0))).toISOString().slice(0,10)}function q(e=new Date,i=_()){const t=e instanceof Date&&!isNaN(e.getTime())?e:new Date;try{const s=new Intl.DateTimeFormat("en-GB",{timeZone:i,year:"numeric",month:"2-digit",day:"2-digit",hour:"2-digit",hourCycle:"h23"}).formatToParts(t),o={};s.forEach(p=>{o[p.type]=p.value});const a=`${o.year}-${o.month}-${o.day}`,r=Number(o.hour);return{dateStr:a,hour:Number.isFinite(r)?r%24:t.getHours()}}catch{const s=o=>String(o).padStart(2,"0");return{dateStr:`${t.getFullYear()}-${s(t.getMonth()+1)}-${s(t.getDate())}`,hour:t.getHours()}}}function X(e=new Date,i=_(),t=null){const{dateStr:n,hour:s}=q(e,i),o=ke(n,-1),a=s>=0&&s<=3,r=t?!t[o]:!0,p=s>=4&&s<12&&r;return{defaultDate:a||p?o:n,isLateNight:a,isMorningCatchup:p,todayDate:n,yesterdayDate:o}}function Z(){try{const e=localStorage.getItem(ae);if(e){const i=JSON.parse(e);if(Array.isArray(i))return i.filter(Boolean)}}catch{}return[]}function fe(e){try{!e||e.length===0?localStorage.removeItem(ae):localStorage.setItem(ae,JSON.stringify(e))}catch{}}function ee(){return new Promise((e,i)=>{if(typeof indexedDB>"u"){i(new Error("IndexedDB unavailable"));return}try{const t=indexedDB.open(Le,1);t.onupgradeneeded=()=>{const n=t.result;n.objectStoreNames.contains(D)||n.createObjectStore(D,{keyPath:"checkin_date"})},t.onsuccess=()=>e(t.result),t.onerror=()=>i(t.error||new Error("IndexedDB open failed"))}catch(t){i(t)}})}async function te(e,i){const t={checkin_date:String(e),payload:i,attempts:0,queued_at:Date.now(),next_retry_at:Date.now()};try{const n=await ee();return await new Promise((s,o)=>{const a=n.transaction(D,"readwrite");a.objectStore(D).put(t),a.oncomplete=()=>s(),a.onerror=()=>o(a.error)}),n&&typeof n.close=="function"&&n.close(),t}catch{const s=Z().filter(o=>o.checkin_date!==t.checkin_date);return s.push(t),fe(s),t}}async function he(){try{const e=await ee(),i=await new Promise((t,n)=>{const o=e.transaction(D,"readonly").objectStore(D).getAll();o.onsuccess=()=>t(Array.isArray(o.result)?o.result:[]),o.onerror=()=>n(o.error)});return e&&typeof e.close=="function"&&e.close(),i}catch{return Z()}}async function V(e){const i=String(e);try{const t=await ee();await new Promise((n,s)=>{const o=t.transaction(D,"readwrite");o.objectStore(D).delete(i),o.oncomplete=()=>n(),o.onerror=()=>s(o.error)}),t&&typeof t.close=="function"&&t.close()}catch{const n=Z().filter(s=>s.checkin_date!==i);fe(n)}}async function Se(e){try{const i=await ee();await new Promise((t,n)=>{const s=i.transaction(D,"readwrite");s.objectStore(D).put(e),s.oncomplete=()=>t(),s.onerror=()=>n(s.error)}),i&&typeof i.close=="function"&&i.close()}catch{const t=Z().filter(n=>n.checkin_date!==e.checkin_date);t.push(e),fe(t)}}function je(){try{const e=localStorage.getItem(re);if(e){const i=JSON.parse(e);if(i&&typeof i=="object"&&!Array.isArray(i))return i}}catch{}return{}}function Qe(e){if(!(!e||!e.checkin_date)){b[e.checkin_date]=e;try{localStorage.setItem(re,JSON.stringify(b))}catch{}}}function A(e,i={}){const t=_(),n=Object.assign({"X-Timezone":t},i.headers||{}),s=Object.assign({},i,{headers:n});return typeof pulseApiFetch=="function"?pulseApiFetch(e,s):fetch(e,s)}function ie(e){const i=W();k={},i.forEach(t=>{const n=e&&e[t.key]!==void 0&&e[t.key]!==null?Number(e[t.key]):1;k[t.key]=n>=1&&n<=5?n:1}),L=e&&e.short_note?String(e.short_note):"",T=!!(e&&e.unlogged_episode_flag),ce=e||null}function I(){h?w=X(new Date,_(),b):(b=je(),w=X(new Date,_(),b),h=w.defaultDate,ie(b[h]||null))}function Pe(){return W().reduce((i,t)=>i+(Number(k[t.key])||1),0)}function G(e){!e||!e.checkin_date||(Qe(e),h===e.checkin_date&&(ie(e),v()))}function ye(e){z&&(clearTimeout(z),z=null),z=setTimeout(()=>{z=null,ne()},e)}async function ne(e=!1){if(pe||typeof navigator<"u"&&navigator.onLine===!1)return;const i=await he();if(!i||i.length===0)return;pe=!0;const t=Date.now();let n=null;try{for(const s of i){if(!e&&s.next_retry_at&&s.next_retry_at>t){const o=s.next_retry_at-t;n=n===null?o:Math.min(n,o);continue}try{const o=encodeURIComponent(_()),a=await A(`/api/v1/resilience/checkins/${encodeURIComponent(s.checkin_date)}?tz=${o}`,{method:"PUT",headers:{"Content-Type":"application/json"},body:JSON.stringify(s.payload),timeoutMs:8e3,promptAuthOn401:!1});if(a&&a.ok){const r=await a.json();await V(s.checkin_date),G(r),$="Synced",v(),K()}else if(a&&a.status===409){const r=await a.json().catch(()=>({}));await V(s.checkin_date),r&&r.server_record&&G(r.server_record),$="Updated from server",typeof showToast=="function"&&showToast("Check-in updated with newer server record")}else if(a&&a.status>=400&&a.status<500&&a.status!==401&&a.status!==408&&a.status!==429)await V(s.checkin_date);else{const r=Number(s.attempts||0)+1,p=Math.min(6e4,2e3*Math.pow(2,r-1));await Se({...s,attempts:r,next_retry_at:Date.now()+p}),n=n===null?p:Math.min(n,p)}}catch{const a=Number(s.attempts||0)+1,r=Math.min(6e4,2e3*Math.pow(2,a-1));await Se({...s,attempts:a,next_retry_at:Date.now()+r}),n=n===null?r:Math.min(n,r)}}}finally{pe=!1}n!==null&&ye(n)}async function Ue(){I();const e=_(),i=w.todayDate,t=ke(i,-14);try{const n=await A(`/api/v1/resilience/checkins?from=${encodeURIComponent(t)}&to=${encodeURIComponent(i)}&tz=${encodeURIComponent(e)}`,{method:"GET",timeoutMs:8e3,promptAuthOn401:!1});if(n&&n.ok){const s=await n.json(),o=Array.isArray(s.checkins)?s.checkins:[],a=new Set;o.forEach(l=>{l&&l.checkin_date&&(a.add(l.checkin_date),b[l.checkin_date]=l)});const r=await he().catch(()=>[]),p=new Set((r||[]).map(l=>l&&l.checkin_date).filter(Boolean));Object.keys(b).forEach(l=>{l>=t&&l<=i&&!a.has(l)&&!p.has(l)&&delete b[l]});try{localStorage.setItem(re,JSON.stringify(b))}catch{}w=X(new Date,e,b),_e||(h=w.defaultDate),ie(b[h]||null),v(),typeof window<"u"&&typeof window.renderResilienceReminderBanner=="function"&&window.renderResilienceReminderBanner()}}catch{}}function Ce(e,i=!0){I();const t=String(e||"").slice(0,10);/^\d{4}-\d{2}-\d{2}$/.test(t)&&(i&&(_e=!0),h=t,$="",ie(b[h]||null),v())}function He(e,i){I();const t=Number(i);!Number.isInteger(t)||t<1||t>5||(k[e]=t,$="",v(),typeof pulseHaptic=="function"&&pulseHaptic(10))}function ze(e){T=!!e,$="",v()}function qe(e){L=String(e||"").slice(0,140);const i=document.getElementById("resilienceNoteCounter");i&&(i.textContent=`${L.length}/140`)}function Re(e){ve=!0,J=e||h;const i=document.getElementById("resilienceQuickEpisodeSheet");if(!i)return;const t=_(),n=q(new Date,t),s=a=>String(a).padStart(2,"0"),o=J===n.dateStr?`${s(n.hour)}:${s(new Date().getMinutes())}`:"21:00";i.innerHTML=`
      <div class="resilience-sheet-card" role="document">
        <div class="resilience-sheet-header">
          <div>
            <h3 class="resilience-sheet-title">Quick-log episode time &amp; duration?</h3>
            <p class="resilience-sheet-sub">Log for ${d(J)} or dismiss to keep a lightweight flag.</p>
          </div>
          <button type="button" class="resilience-sheet-close" onclick="dismissQuickEpisodeSheet()" aria-label="Dismiss quick-log sheet">\u2715</button>
        </div>
        <div class="resilience-sheet-fields">
          <label class="resilience-field-label" for="resilienceQuickEpTime">
            <span>Onset time</span>
            <input id="resilienceQuickEpTime" type="time" value="${d(o)}" class="resilience-input" />
          </label>
          <label class="resilience-field-label" for="resilienceQuickEpDuration">
            <span>Duration (minutes, optional)</span>
            <input id="resilienceQuickEpDuration" type="number" min="0" max="1440" placeholder="e.g. 15" class="resilience-input" />
          </label>
          <label class="resilience-field-label" for="resilienceQuickEpNotes">
            <span>Episode notes (optional)</span>
            <input id="resilienceQuickEpNotes" type="text" maxlength="200" placeholder="Brief context" class="resilience-input" />
          </label>
        </div>
        <div class="resilience-sheet-actions">
          <button type="button" class="resilience-btn-secondary" onclick="dismissQuickEpisodeSheet()">Dismiss</button>
          <button type="button" class="resilience-btn-primary" id="btnSubmitQuickEpisode" onclick="submitQuickEpisodeSheet()">Save Episode</button>
        </div>
      </div>
    `,i.classList.add("open"),i.setAttribute("aria-hidden","false")}function De(){ve=!1;const e=document.getElementById("resilienceQuickEpisodeSheet");e&&(e.classList.remove("open"),e.setAttribute("aria-hidden","true"))}async function Ve(){const e=document.getElementById("resilienceQuickEpTime"),i=document.getElementById("resilienceQuickEpDuration"),t=document.getElementById("resilienceQuickEpNotes"),n=e?String(e.value||"").trim():"",s=i?String(i.value||"").trim():"",o=t?String(t.value||"").trim():"",a=J||h,r=_(),p={onset_time:n||void 0,duration_mins:s!==""?Number(s):void 0,notes:o||void 0,client_event_id:`res_ep_${a}_${Date.now()}`};try{const l=await A(`/api/v1/resilience/checkins/${encodeURIComponent(a)}/quick-log-episode?tz=${encodeURIComponent(r)}`,{method:"POST",headers:{"Content-Type":"application/json"},body:JSON.stringify(p),timeoutMs:8e3});if(l&&l.ok){const C=await l.json();if(C&&C.checkin&&G(C.checkin),De(),typeof fetchAnalyticsSummary=="function")try{fetchAnalyticsSummary(!0)}catch{}K(),typeof showToast=="function"&&showToast("Episode logged & linked to check-in")}else typeof showToast=="function"&&showToast("Could not log episode \u2014 please try again")}catch{typeof showToast=="function"&&showToast("Offline \u2014 episode could not be logged")}}async function Ge(){if(le)return null;I(),le=!0;const e=h,i=_(),t=b[e]||ce||null,n=Number(t&&t.linked_episode_count)||0,s=n===0&&!!T,o={broken_sleep:Number(k.broken_sleep||1),deep_fatigue:Number(k.deep_fatigue||1),push_through_urge:Number(k.push_through_urge||1),mask_withdrawal:Number(k.mask_withdrawal||1),brain_fog_edge:Number(k.brain_fog_edge||1),inner_critic:Number(k.inner_critic||1),unlogged_episode_flag:n>0?!1:!!T,short_note:String(L||"").trim()||null,client_updated_at:new Date().toISOString()};try{if(typeof navigator<"u"&&navigator.onLine===!1)return await te(e,o),$="Queued offline",v(),typeof showToast=="function"&&showToast("Saved offline \u2014 will sync automatically"),{offline:!0};const a=await A(`/api/v1/resilience/checkins/${encodeURIComponent(e)}?tz=${encodeURIComponent(i)}`,{method:"PUT",headers:{"Content-Type":"application/json"},body:JSON.stringify(o),timeoutMs:8e3});if(a&&a.ok){const r=await a.json();return await V(e),G(r),$="Saved",v(),K(),typeof window<"u"&&typeof window.renderResilienceReminderBanner=="function"&&window.renderResilienceReminderBanner(),s?Re(e):typeof showToast=="function"&&showToast(`Evening check-in saved (${r.pressure_score}/30 \xB7 ${r.band_label})`),r}if(a&&a.status===409){const r=await a.json().catch(()=>({}));return await V(e),r&&r.server_record&&G(r.server_record),$="Updated from server",v(),typeof window<"u"&&typeof window.renderResilienceReminderBanner=="function"&&window.renderResilienceReminderBanner(),typeof showToast=="function"&&showToast("Newer record found on server \u2014 hydrated latest values"),r}if(a&&a.status===422){const r=await a.json().catch(()=>({}));return $="Check fields",v(),typeof showToast=="function"&&showToast(r.detail||"Validation error"),null}return await te(e,o),$="Queued offline",ye(2e3),v(),typeof window<"u"&&typeof window.renderResilienceReminderBanner=="function"&&window.renderResilienceReminderBanner(),{queued:!0}}catch{return await te(e,o),$="Queued offline",ye(2e3),v(),typeof window<"u"&&typeof window.renderResilienceReminderBanner=="function"&&window.renderResilienceReminderBanner(),{queued:!0}}finally{le=!1}}function v(){const e=document.getElementById("resilienceCheckinSlot");if(!e)return;I();const i=W(),t=Pe(),n=$e(t),s=b[h]||ce||null,o=Number(s&&s.linked_episode_count)||0,a=h===w.yesterdayDate,r=a?w.todayDate:w.yesterdayDate,p=a?"Switch to Today":"Log Yesterday",l=h===w.todayDate?`Today \xB7 ${h}`:h===w.yesterdayDate?w.isMorningCatchup?`Yesterday \xB7 ${h} \xB7 Morning catch-up`:`Yesterday \xB7 ${h}`:h,C=i.map(m=>{const x=Number(k[m.key]||1),R=[1,2,3,4,5].map(y=>{const N=y===x,F=Oe(y);return`<button type="button" class="${N?`resilience-pill is-active tone-${F}`:"resilience-pill"}" aria-pressed="${N?"true":"false"}" aria-label="${d(m.label)} ${y} of 5" onclick="setResilienceMetric('${d(m.key)}', ${y})">${y}</button>`}).join("");return`
        <div class="resilience-metric-row">
          <div class="resilience-metric-head">
            <span class="resilience-metric-label">${d(m.label)}</span>
          </div>
          <div class="resilience-pill-group" role="group" aria-label="${d(m.label)}">
            ${R}
          </div>
          <div class="resilience-metric-anchors">
            <span>1: ${d(m.low_label)}</span>
            <span>5: ${d(m.high_label)}</span>
          </div>
        </div>
      `}).join(""),u=o>0?`<div class="resilience-episode-linked" role="status">Linked to ${o} logged episode${o===1?"":"s"}</div>`:`
        <div class="resilience-episode-toggle-row">
          <span class="resilience-metric-label">Episode today?</span>
          <div class="resilience-yn-group" role="group" aria-label="Episode occurred today">
            <button type="button" class="resilience-yn-btn ${T?"":"is-active"}" aria-pressed="${T?"false":"true"}" onclick="setResilienceEpisodeToggle(false)">No</button>
            <button type="button" class="resilience-yn-btn ${T?"is-active is-yes":""}" aria-pressed="${T?"true":"false"}" onclick="setResilienceEpisodeToggle(true)">Yes</button>
          </div>
        </div>
      `;e.innerHTML=`
      <section class="resilience-card" aria-label="Daily Resilience Check-In">
        <div class="resilience-card-header">
          <div class="resilience-card-title-wrap">
            <div class="resilience-card-kicker">EVENING RESILIENCE GAUGE</div>
            <div class="resilience-date-row">
              <span class="resilience-date-chip">${d(l)}</span>
              <button type="button" class="resilience-date-toggle-btn" onclick="selectResilienceCheckinDate('${d(r)}')">${d(p)}</button>
            </div>
          </div>
          <div class="resilience-score-wrap">
            <span class="resilience-score-value">${t} / 30</span>
            <span class="resilience-band-badge tone-${d(n.key)}">${d(n.label)}</span>
          </div>
        </div>

        <div class="resilience-metrics-list">
          ${C}
        </div>

        <div class="resilience-episode-section">
          ${u}
        </div>

        <div class="resilience-note-section">
          <div class="resilience-note-head">
            <label for="resilienceShortNote" class="resilience-note-label">Short context note (optional)</label>
            <span id="resilienceNoteCounter" class="resilience-note-counter">${L.length}/140</span>
          </div>
          <input id="resilienceShortNote" type="text" maxlength="140" value="${d(L)}" oninput="updateResilienceShortNote(this.value)" placeholder="Sleep disruption, workload, travel..." class="resilience-input" />
        </div>

        <div class="resilience-card-footer">
          <button type="button" class="resilience-btn-link" onclick="openClinicalSummary()">Clinical Summary \u2192</button>
          <div class="resilience-save-wrap">
            ${$?`<span class="resilience-save-status">${d($)}</span>`:""}
            <button type="button" id="btnSaveResilienceCheckin" class="resilience-btn-primary" onclick="saveResilienceCheckin()">Save Check-In</button>
          </div>
        </div>
      </section>
    `}async function K(e=null){const i=_(),t=e||q(new Date,i).dateStr;try{const n=await A(`/api/v1/resilience/deload-status?date=${encodeURIComponent(t)}&tz=${encodeURIComponent(i)}`,{method:"GET",timeoutMs:6e3,promptAuthOn401:!1});if(n&&n.ok)return S=await n.json(),Y(),S}catch{}return Y(),S}function Y(){const e=document.getElementById("resilienceDeloadBannerSlot");if(!e)return;if(!S||!S.deload_suggested||S.deload_overridden){e.innerHTML="",e.style.display="none";return}const i=S.yesterday_pressure_score,t=i!=null?`Strain elevated (${i}/30). Recovery session suggested\u2014your call.`:"Recent strain or episode logged. Recovery session suggested\u2014your call.";e.style.display="block",e.innerHTML=`
      <div class="resilience-deload-banner" role="region" aria-label="Recovery suggestion">
        <div class="resilience-deload-copy">
          <span class="resilience-deload-text">${d(t)}</span>
          ${P?'<span class="resilience-deload-active-pill">Recovery view active</span>':""}
        </div>
        <div class="resilience-deload-actions">
          <button type="button" class="resilience-btn-deload" onclick="useResilienceDeload()">Use Deload</button>
          <button type="button" class="resilience-btn-override" onclick="overrideResilienceDeload()">Train as Planned</button>
        </div>
      </div>
    `}function Ke(){typeof currentArchetypeKey<"u"&&currentArchetypeKey&&currentArchetypeKey!=="option_c"?U=currentArchetypeKey:U||(U="option_a"),P=!0,typeof window<"u"&&(window._userManualArchetype=!0),typeof loadDailyArchetype=="function"&&loadDailyArchetype("option_c"),Y(),typeof showToast=="function"&&showToast("Recovery / mobility session loaded")}async function Ye(){const e=_(),i=S&&S.workout_date||q(new Date,e).dateStr;S&&(S.deload_overridden=!0);const t=P;P=!1,Y(),t&&U&&typeof loadDailyArchetype=="function"&&loadDailyArchetype(U);try{await A("/api/v1/resilience/deload-override",{method:"POST",headers:{"Content-Type":"application/json"},body:JSON.stringify({workout_date:i}),timeoutMs:6e3,promptAuthOn401:!1})}catch{}}function Ee(e,i="hrv_overnight"){const t=Array.isArray(e&&e.daily_series)?e.daily_series:[],n=620,s=240,o=38,a=40,r=24,p=34,l=n-o-a,C=s-r-p,u=Math.max(1,t.length),m=c=>u===1?o+l/2:o+c/(u-1)*l,x=c=>r+(30-Number(c))/24*C,R=i==="avg_stress"?"avg_stress":"hrv_overnight",y=t.map(c=>c[R]).filter(c=>c!=null&&Number.isFinite(Number(c))).map(Number);let N=R==="avg_stress"?0:20,F=100;if(y.length>0){const c=Math.min(...y),f=Math.max(...y);R==="hrv_overnight"?(N=Math.max(0,Math.floor((c-8)/5)*5),F=Math.max(N+20,Math.ceil((f+8)/5)*5)):(N=0,F=Math.max(100,Math.ceil(f/10)*10))}const ge=c=>r+(F-Number(c))/Math.max(1,F-N)*C,nt=[6,12,20,30].map(c=>{const f=x(c).toFixed(1);return`<line x1="${o}" y1="${f}" x2="${n-a}" y2="${f}" class="resilience-chart-grid-line" /><text x="${o-6}" y="${Number(f)+3}" text-anchor="end" class="resilience-chart-axis-text">${c}</text>`}).join(""),st=[N,Math.round((N+F)/2),F].map(c=>{const f=ge(c).toFixed(1);return`<text x="${n-a+6}" y="${Number(f)+3}" text-anchor="start" class="resilience-chart-axis-text">${c}</text>`}).join(""),Me=Math.max(8,Math.min(18,l/u)),ot=t.map((c,f)=>{if(!c.episode_occurred)return"";const g=m(f),E=(g-Me/2).toFixed(1),M=`${g.toFixed(1)},${(r+1).toFixed(1)} ${(g-4.5).toFixed(1)},${(r-8).toFixed(1)} ${(g+4.5).toFixed(1)},${(r-8).toFixed(1)}`;return`
        <rect x="${E}" y="${r}" width="${Me.toFixed(1)}" height="${C}" fill="url(#resilienceEpisodeHatch)" class="resilience-chart-episode-band" />
        <polygon points="${M}" class="resilience-chart-episode-marker" />
      `}).join(""),we=[];let j=[];const Be=[];t.forEach((c,f)=>{if(c.pressure_score===null||c.pressure_score===void 0){j.length>0&&(we.push(j),j=[]);return}const g=m(f),E=x(c.pressure_score);j.push(`${g.toFixed(1)},${E.toFixed(1)}`);const M=$e(c.pressure_score).key;Be.push(`<circle cx="${g.toFixed(1)}" cy="${E.toFixed(1)}" r="3.6" class="resilience-chart-point tone-${M}"><title>${d(c.date)}: ${c.pressure_score}/30 (${d(c.band_label)})</title></circle>`)}),j.length>0&&we.push(j);const Ae=we.map(c=>c.map((f,g)=>`${g===0?"M":"L"}${f}`).join(" ")).join(" "),be=[];let Q=[];const Ie=[];t.forEach((c,f)=>{const g=c[R];if(g==null||!Number.isFinite(Number(g))){Q.length>0&&(be.push(Q),Q=[]);return}const E=m(f),M=ge(g);Q.push(`${E.toFixed(1)},${M.toFixed(1)}`);const rt=`${E.toFixed(1)},${(M-4).toFixed(1)} ${(E+4).toFixed(1)},${M.toFixed(1)} ${E.toFixed(1)},${(M+4).toFixed(1)} ${(E-4).toFixed(1)},${M.toFixed(1)}`;Ie.push(`<polygon points="${rt}" class="resilience-chart-garmin-marker mode-${R}"><title>${d(c.date)}: ${Number(g).toFixed(1)}</title></polygon>`)}),Q.length>0&&be.push(Q);const Fe=be.map(c=>c.map((f,g)=>`${g===0?"M":"L"}${f}`).join(" ")).join(" "),at=Array.from(new Set([0,Math.floor((u-1)/2),u-1])).map(c=>{const f=t[c];if(!f)return"";const g=c===0?"start":c===u-1?"end":"middle";return`<text x="${m(c).toFixed(1)}" y="${s-10}" text-anchor="${g}" class="resilience-chart-axis-text">${d(String(f.date||"").slice(5))}</text>`}).join("");return`
      <svg viewBox="0 0 ${n} ${s}" class="resilience-chart-svg" role="img" aria-label="Resilience Pressure Score and Garmin Biometric Dual-Axis Chart">
        <defs>
          <pattern id="resilienceEpisodeHatch" width="6" height="6" patternTransform="rotate(45 0 0)" patternUnits="userSpaceOnUse">
            <rect width="6" height="6" class="resilience-chart-episode-bg" />
            <line x1="0" y1="0" x2="0" y2="6" stroke-width="2" class="resilience-chart-episode-stripe" />
          </pattern>
        </defs>
        ${ot}
        ${nt}
        ${st}
        ${Fe?`<path d="${Fe}" fill="none" stroke-dasharray="5 4" stroke-width="2" class="resilience-chart-garmin-line mode-${R}" />`:""}
        ${Ae?`<path d="${Ae}" fill="none" stroke-width="2.4" class="resilience-chart-pressure-line" />`:""}
        ${Ie.join("")}
        ${Be.join("")}
        ${at}
      </svg>
    `}function Te(e,i=""){return e==null||!Number.isFinite(Number(e))?"--":`${Number(e).toFixed(1)}${i}`}function Je(e,i=""){if(e==null||!Number.isFinite(Number(e)))return"--";const t=Number(e);return t>0?`+${t.toFixed(1)}${i}`:`${t.toFixed(1)}${i}`}function se(){const e=document.getElementById("clinicalSummaryContainer");if(!e)return;const t=`
      <div class="resilience-clinical-header">
        <div class="resilience-clinical-title-row">
          <button type="button" class="resilience-btn-secondary resilience-no-print" onclick="closeClinicalSummary()">\u2190 Back</button>
          <div>
            <h2 class="resilience-clinical-title">Clinical Summary</h2>
            <p class="resilience-clinical-sub">Non-diagnostic resilience &amp; Garmin biometric correlation report</p>
          </div>
        </div>
        <div class="resilience-range-group resilience-no-print" role="group" aria-label="Date range">
          ${[14,30,60].map(u=>{const m=u===B;return`<button type="button" class="resilience-range-btn ${m?"is-active":""}" aria-pressed="${m?"true":"false"}" onclick="setClinicalSummaryDays(${u})">${u}d</button>`}).join("")}
        </div>
      </div>
    `;if(ue){e.innerHTML=`${t}<div class="resilience-card">Loading clinical summary...</div>`;return}if(H){e.innerHTML=`${t}<div class="resilience-card">${d(H)}</div>`;return}const n=de;if(!n){e.innerHTML=`${t}<div class="resilience-card">No resilience summary loaded yet.</div>`;return}const s=n.pre_episode_analysis||{};let o="";if(s.status==="no_episodes")o='<p class="resilience-empty-copy">No episode days logged in this period. Baseline check-ins remain available for review.</p>';else if(s.status==="insufficient_data")o=`<p class="resilience-empty-copy">Insufficient check-ins for 72h comparison yet (need at least 2 pre-episode days [currently ${s.pre_episode_days_count||0}] and 3 baseline days [currently ${s.baseline_days_count||0}]).</p>`;else{const u=s.pre_episode_avg||{},m=s.baseline_avg||{},x=s.deltas||{},R=[{label:"Composite Pressure (6\u201330)",key:"pressure_score",unit:""},...W().map(y=>({label:y.label,key:y.key,unit:"/5"})),{label:"Garmin Overnight HRV",key:"hrv_overnight",unit:" ms"},{label:"Garmin Avg Stress",key:"avg_stress",unit:""}];o=`
        <div class="resilience-table-wrap">
          <table class="resilience-table">
            <thead>
              <tr>
                <th>Metric</th>
                <th>72h Pre-Episode (n=${s.pre_episode_days_count||0})</th>
                <th>Baseline (n=${s.baseline_days_count||0})</th>
                <th>Delta</th>
              </tr>
            </thead>
            <tbody>
              ${R.map(y=>`
                <tr>
                  <td>${d(y.label)}</td>
                  <td>${d(Te(u[y.key],y.unit))}</td>
                  <td>${d(Te(m[y.key],y.unit))}</td>
                  <td>${d(Je(x[y.key],y.unit))}</td>
                </tr>
              `).join("")}
            </tbody>
          </table>
        </div>
      `}const a=Array.isArray(n.top_strain_drivers)?n.top_strain_drivers:[],r=n.deload_stats||{},p=Array.isArray(n.episode_log)?n.episode_log:[],l=`
      <div class="resilience-chart-controls resilience-no-print" role="group" aria-label="Garmin overlay metric">
        <button type="button" class="resilience-range-btn ${O==="hrv_overnight"?"is-active":""}" onclick="setClinicalChartMetric('hrv_overnight')">HRV (ms)</button>
        <button type="button" class="resilience-range-btn ${O==="avg_stress"?"is-active":""}" onclick="setClinicalChartMetric('avg_stress')">Avg Stress</button>
      </div>
    `,C=O==="avg_stress"?"Garmin Avg Stress (dashed + diamond)":"Garmin Overnight HRV (dashed + diamond)";e.innerHTML=`
      ${t}

      <div class="resilience-card">
        <div class="resilience-section-head">
          <div>
            <h3 class="resilience-section-title">Pressure &amp; Biometric Timeline (${d(n.from_date)} to ${d(n.to_date)})</h3>
            <p class="resilience-section-sub">Skipped days appear as clean breaks.</p>
          </div>
          ${l}
        </div>
        ${Ee(n,O)}
        <div class="resilience-chart-legend" aria-label="Chart legend">
          <span class="resilience-legend-item"><span class="resilience-legend-swatch is-solid"></span> Pressure Score (solid + circle)</span>
          <span class="resilience-legend-item"><span class="resilience-legend-swatch is-dashed mode-${d(O)}"></span> ${d(C)}</span>
          <span class="resilience-legend-item"><span class="resilience-legend-swatch is-hatched"></span> Episode Day (hatched + triangle)</span>
        </div>
      </div>

      <div class="resilience-card">
        <h3 class="resilience-section-title">72-Hour Pre-Episode Pattern</h3>
        ${o}
      </div>

      <div class="resilience-card">
        <h3 class="resilience-section-title">Top Strain Drivers &amp; Deload Overrides</h3>
        <div class="resilience-drivers-list">
          ${a.map(u=>`
            <div class="resilience-driver-row">
              <span class="resilience-driver-name">${d(u.label)}</span>
              <span class="resilience-driver-count">${Number(u.high_days_count||0)} high-strain day(s) (4\u20135)</span>
            </div>
          `).join("")}
        </div>
        <div class="resilience-deload-summary">
          <span>Deloads suggested: <strong>${Number(r.suggested_count||0)}</strong></span>
          <span>Trained as planned: <strong>${Number(r.overridden_count||0)}</strong></span>
        </div>
      </div>

      <div class="resilience-card">
        <h3 class="resilience-section-title">Episode Log (${p.length})</h3>
        ${p.length===0?'<p class="resilience-empty-copy">No episodes recorded in this range.</p>':`<ul class="resilience-episode-log-list">${p.map(u=>{const m=u.pressure_score!==null&&u.pressure_score!==void 0?`${u.pressure_score}/30 (${u.band_label})`:"No check-in",x=u.short_note||u.episode_notes||"";return`
                <li class="resilience-episode-log-item">
                  <div class="resilience-episode-log-head">
                    <strong>${d(u.date)}</strong>
                    <span>${d(m)}</span>
                  </div>
                  ${x?`<div class="resilience-episode-log-note">${d(x)}</div>`:""}
                </li>
              `}).join("")}</ul>`}
      </div>

      <div class="resilience-export-bar resilience-no-print">
        <button type="button" class="resilience-btn-primary" onclick="downloadClinicalExport('pdf')">Export PDF (For Therapist)</button>
        <button type="button" class="resilience-btn-secondary" onclick="downloadClinicalExport('csv')">Export CSV</button>
        <button type="button" class="resilience-btn-secondary" onclick="window.print()">Print</button>
      </div>
    `}async function xe(e=B){B=[14,30,60].includes(Number(e))?Number(e):30,ue=!0,H="",se();const i=_();try{const t=await A(`/api/v1/resilience/clinical-summary?days=${B}&tz=${encodeURIComponent(i)}`,{method:"GET",timeoutMs:1e4});t&&t.ok?de=await t.json():H="Could not load clinical summary."}catch{H="Offline \u2014 unable to load clinical summary."}finally{ue=!1,se()}}function We(e){xe(e)}function Xe(e){O=e==="avg_stress"?"avg_stress":"hrv_overnight",se()}function me(e=B,i=!0){if(typeof switchTab=="function")switchTab("clinical-summary");else{document.querySelectorAll(".tab-panel").forEach(n=>n.classList.remove("active"));const t=document.getElementById("tab-clinical-summary");t&&t.classList.add("active")}if(i&&typeof history<"u"&&typeof history.pushState=="function"&&typeof window<"u"&&window.location&&window.location.pathname!=="/clinical-summary")try{history.pushState({view:"clinical-summary"},"","/clinical-summary")}catch{}return xe(e)}function Ze(){if(typeof history<"u"&&typeof history.replaceState=="function"&&typeof window<"u"&&window.location&&window.location.pathname==="/clinical-summary")try{history.replaceState({},"","/")}catch{}typeof switchTab=="function"&&switchTab("today")}async function et(e){const i=e==="csv"?"csv":"pdf",t=_(),n=`/api/v1/resilience/clinical-summary/export?days=${B}&format=${i}&tz=${encodeURIComponent(t)}`;try{const s=await A(n,{method:"GET",timeoutMs:15e3});if(!s||!s.ok){typeof showToast=="function"&&showToast(`Export ${i.toUpperCase()} failed`);return}const o=await s.blob(),r=`pulse-clinical-summary-${q(new Date,t).dateStr}.${i}`,p=URL.createObjectURL(o),l=document.createElement("a");l.href=p,l.download=r,document.body.appendChild(l),l.click(),l.remove(),setTimeout(()=>URL.revokeObjectURL(p),2500)}catch{typeof showToast=="function"&&showToast("Offline \u2014 export unavailable")}}function tt(){I();const e=w.isLateNight?w.yesterdayDate:w.todayDate;return!!b[e]}let oe=null;function it(){if(I(),typeof switchTab=="function")try{switchTab("today")}catch{}if(typeof switchTodayView=="function")try{switchTodayView("action")}catch{}const e=w.isLateNight?w.yesterdayDate:w.todayDate;if(Ce(e,!1),typeof document>"u")return;const i=document.getElementById("resilienceCheckinSlot");if(!i)return;if(typeof i.scrollIntoView=="function")try{i.scrollIntoView({behavior:"smooth",block:"center"})}catch{}const t=(typeof i.querySelector=="function"?i.querySelector(".resilience-card"):null)||i;t&&t.classList&&(t.classList.add("resilience-card-highlight"),oe&&clearTimeout(oe),oe=setTimeout(()=>{t&&t.classList&&t.classList.remove("resilience-card-highlight"),oe=null},2600))}function Ne(){I(),v(),ne(!0),Ue(),K(),typeof window<"u"&&window.location&&window.location.pathname==="/clinical-summary"&&me(B,!1)}typeof window<"u"&&(window.getBrowserTimeZone=_,window.getSmartDefaultCheckinDate=X,window.selectResilienceCheckinDate=Ce,window.setResilienceMetric=He,window.setResilienceEpisodeToggle=ze,window.updateResilienceShortNote=qe,window.saveResilienceCheckin=Ge,window.renderResilienceCheckinCard=v,window.openQuickEpisodeSheet=Re,window.dismissQuickEpisodeSheet=De,window.submitQuickEpisodeSheet=Ve,window.flushResilienceQueue=ne,window.enqueueResilienceCheckin=te,window.getQueuedResilienceCheckins=he,window.refreshWorkoutDeloadBanner=K,window.renderWorkoutDeloadBanner=Y,window.useResilienceDeload=Ke,window.overrideResilienceDeload=Ye,window.openClinicalSummary=me,window.closeClinicalSummary=Ze,window.setClinicalSummaryDays=We,window.setClinicalChartMetric=Xe,window.downloadClinicalExport=et,window.buildClinicalSummaryChartSvg=Ee,window.renderClinicalSummaryView=se,window.isTodayResilienceLogged=tt,window.focusResilienceCheckinCard=it,window._getResilienceDebugState=()=>({selectedDate:h,draftMetrics:{...k},draftNote:L,draftEpisodeToggle:T,cachedCheckinsByDate:{...b},deloadStatus:S,deloadAppliedToday:P,clinicalSummaryData:de}),window.addEventListener("online",()=>{ne(!0)}),window.addEventListener("popstate",()=>{window.location&&window.location.pathname==="/clinical-summary"&&me(B,!1)}),typeof document<"u"&&(document.readyState==="loading"?document.addEventListener("DOMContentLoaded",Ne):Ne()))})();
