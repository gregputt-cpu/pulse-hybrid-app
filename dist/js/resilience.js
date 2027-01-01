(function(){"use strict";const Le="pulse_resilience_offline_db",R="checkin_queue",oe="pulse_resilience_offline_queue_v1",ge="pulse_resilience_checkins_cache_v1";let f="",E=null,v={},L="",x=!1,ae=null,k={},re=!1,_="",$=null,P=!1,U=null,M=30,O="hrv_overnight",ce=null,le=!1,H="",z=null,de=!1,we=!1,J="";function l(e){return typeof escapeHtml=="function"?escapeHtml(e):String(e??"").replace(/[&<>"']/g,i=>({"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;","'":"&#39;"})[i])}function W(){return typeof window<"u"&&Array.isArray(window.RESILIENCE_METRICS)?window.RESILIENCE_METRICS:[]}function be(e){if(typeof window<"u"&&typeof window.getResilienceBand=="function")return window.getResilienceBand(e);const i=Number(e);return i<=12?{key:"steady",label:"Steady"}:i<=19?{key:"building",label:"Building"}:{key:"high_strain",label:"High Strain"}}function Oe(e){if(typeof window<"u"&&typeof window.getResiliencePillTone=="function")return window.getResiliencePillTone(e);const i=Number(e);return i<=2?"steady":i===3?"building":"high_strain"}function w(){try{const e=Intl.DateTimeFormat().resolvedOptions().timeZone;if(e&&typeof e=="string")return e}catch{}return"Europe/London"}function _e(e,i){const t=String(e||"").split("-").map(Number);return t.length!==3||t.some(s=>!Number.isFinite(s))?e:new Date(Date.UTC(t[0],t[1]-1,t[2]+Number(i||0))).toISOString().slice(0,10)}function V(e=new Date,i=w()){const t=e instanceof Date&&!isNaN(e.getTime())?e:new Date;try{const s=new Intl.DateTimeFormat("en-GB",{timeZone:i,year:"numeric",month:"2-digit",day:"2-digit",hour:"2-digit",hourCycle:"h23"}).formatToParts(t),o={};s.forEach(h=>{o[h.type]=h.value});const a=`${o.year}-${o.month}-${o.day}`,r=Number(o.hour);return{dateStr:a,hour:Number.isFinite(r)?r%24:t.getHours()}}catch{const s=o=>String(o).padStart(2,"0");return{dateStr:`${t.getFullYear()}-${s(t.getMonth()+1)}-${s(t.getDate())}`,hour:t.getHours()}}}function ve(e=new Date,i=w()){const{dateStr:t,hour:n}=V(e,i),s=_e(t,-1),o=n>=0&&n<=3;return{defaultDate:o?s:t,isLateNight:o,todayDate:t,yesterdayDate:s}}function X(){try{const e=localStorage.getItem(oe);if(e){const i=JSON.parse(e);if(Array.isArray(i))return i.filter(Boolean)}}catch{}return[]}function ue(e){try{!e||e.length===0?localStorage.removeItem(oe):localStorage.setItem(oe,JSON.stringify(e))}catch{}}function Z(){return new Promise((e,i)=>{if(typeof indexedDB>"u"){i(new Error("IndexedDB unavailable"));return}try{const t=indexedDB.open(Le,1);t.onupgradeneeded=()=>{const n=t.result;n.objectStoreNames.contains(R)||n.createObjectStore(R,{keyPath:"checkin_date"})},t.onsuccess=()=>e(t.result),t.onerror=()=>i(t.error||new Error("IndexedDB open failed"))}catch(t){i(t)}})}async function ee(e,i){const t={checkin_date:String(e),payload:i,attempts:0,queued_at:Date.now(),next_retry_at:Date.now()};try{const n=await Z();return await new Promise((s,o)=>{const a=n.transaction(R,"readwrite");a.objectStore(R).put(t),a.oncomplete=()=>s(),a.onerror=()=>o(a.error)}),n&&typeof n.close=="function"&&n.close(),t}catch{const s=X().filter(o=>o.checkin_date!==t.checkin_date);return s.push(t),ue(s),t}}async function $e(){try{const e=await Z(),i=await new Promise((t,n)=>{const o=e.transaction(R,"readonly").objectStore(R).getAll();o.onsuccess=()=>t(Array.isArray(o.result)?o.result:[]),o.onerror=()=>n(o.error)});return e&&typeof e.close=="function"&&e.close(),i}catch{return X()}}async function q(e){const i=String(e);try{const t=await Z();await new Promise((n,s)=>{const o=t.transaction(R,"readwrite");o.objectStore(R).delete(i),o.oncomplete=()=>n(),o.onerror=()=>s(o.error)}),t&&typeof t.close=="function"&&t.close()}catch{const n=X().filter(s=>s.checkin_date!==i);ue(n)}}async function ke(e){try{const i=await Z();await new Promise((t,n)=>{const s=i.transaction(R,"readwrite");s.objectStore(R).put(e),s.oncomplete=()=>t(),s.onerror=()=>n(s.error)}),i&&typeof i.close=="function"&&i.close()}catch{const t=X().filter(n=>n.checkin_date!==e.checkin_date);t.push(e),ue(t)}}function je(){try{const e=localStorage.getItem(ge);if(e){const i=JSON.parse(e);if(i&&typeof i=="object"&&!Array.isArray(i))return i}}catch{}return{}}function Se(e){if(!(!e||!e.checkin_date)){k[e.checkin_date]=e;try{localStorage.setItem(ge,JSON.stringify(k))}catch{}}}function A(e,i={}){const t=w(),n=Object.assign({"X-Timezone":t},i.headers||{}),s=Object.assign({},i,{headers:n});return typeof pulseApiFetch=="function"?pulseApiFetch(e,s):fetch(e,s)}function te(e){const i=W();v={},i.forEach(t=>{const n=e&&e[t.key]!==void 0&&e[t.key]!==null?Number(e[t.key]):1;v[t.key]=n>=1&&n<=5?n:1}),L=e&&e.short_note?String(e.short_note):"",x=!!(e&&e.unlogged_episode_flag),ae=e||null}function I(){E=ve(new Date,w()),f||(f=E.defaultDate,k=je(),te(k[f]||null))}function Qe(){return W().reduce((i,t)=>i+(Number(v[t.key])||1),0)}function G(e){!e||!e.checkin_date||(Se(e),f===e.checkin_date&&(te(e),b()))}function pe(e){z&&(clearTimeout(z),z=null),z=setTimeout(()=>{z=null,ie()},e)}async function ie(e=!1){if(de||typeof navigator<"u"&&navigator.onLine===!1)return;const i=await $e();if(!i||i.length===0)return;de=!0;const t=Date.now();let n=null;try{for(const s of i){if(!e&&s.next_retry_at&&s.next_retry_at>t){const o=s.next_retry_at-t;n=n===null?o:Math.min(n,o);continue}try{const o=encodeURIComponent(w()),a=await A(`/api/v1/resilience/checkins/${encodeURIComponent(s.checkin_date)}?tz=${o}`,{method:"PUT",headers:{"Content-Type":"application/json"},body:JSON.stringify(s.payload),timeoutMs:8e3,promptAuthOn401:!1});if(a&&a.ok){const r=await a.json();await q(s.checkin_date),G(r),_="Synced",b(),K()}else if(a&&a.status===409){const r=await a.json().catch(()=>({}));await q(s.checkin_date),r&&r.server_record&&G(r.server_record),_="Updated from server",typeof showToast=="function"&&showToast("Check-in updated with newer server record")}else if(a&&a.status>=400&&a.status<500&&a.status!==401&&a.status!==408&&a.status!==429)await q(s.checkin_date);else{const r=Number(s.attempts||0)+1,h=Math.min(6e4,2e3*Math.pow(2,r-1));await ke({...s,attempts:r,next_retry_at:Date.now()+h}),n=n===null?h:Math.min(n,h)}}catch{const a=Number(s.attempts||0)+1,r=Math.min(6e4,2e3*Math.pow(2,a-1));await ke({...s,attempts:a,next_retry_at:Date.now()+r}),n=n===null?r:Math.min(n,r)}}}finally{de=!1}n!==null&&pe(n)}async function Pe(){I();const e=w(),i=E.todayDate,t=_e(i,-14);try{const n=await A(`/api/v1/resilience/checkins?from=${encodeURIComponent(t)}&to=${encodeURIComponent(i)}&tz=${encodeURIComponent(e)}`,{method:"GET",timeoutMs:8e3,promptAuthOn401:!1});if(n&&n.ok){const s=await n.json();(Array.isArray(s.checkins)?s.checkins:[]).forEach(a=>Se(a)),k[f]&&te(k[f]),b(),typeof window<"u"&&typeof window.renderResilienceReminderBanner=="function"&&window.renderResilienceReminderBanner()}}catch{}}function Ce(e){I();const i=String(e||"").slice(0,10);/^\d{4}-\d{2}-\d{2}$/.test(i)&&(f=i,_="",te(k[f]||null),b())}function Ue(e,i){I();const t=Number(i);!Number.isInteger(t)||t<1||t>5||(v[e]=t,_="",b(),typeof pulseHaptic=="function"&&pulseHaptic(10))}function He(e){x=!!e,_="",b()}function ze(e){L=String(e||"").slice(0,140);const i=document.getElementById("resilienceNoteCounter");i&&(i.textContent=`${L.length}/140`)}function Re(e){we=!0,J=e||f;const i=document.getElementById("resilienceQuickEpisodeSheet");if(!i)return;const t=w(),n=V(new Date,t),s=a=>String(a).padStart(2,"0"),o=J===n.dateStr?`${s(n.hour)}:${s(new Date().getMinutes())}`:"21:00";i.innerHTML=`
      <div class="resilience-sheet-card" role="document">
        <div class="resilience-sheet-header">
          <div>
            <h3 class="resilience-sheet-title">Quick-log episode time &amp; duration?</h3>
            <p class="resilience-sheet-sub">Log for ${l(J)} or dismiss to keep a lightweight flag.</p>
          </div>
          <button type="button" class="resilience-sheet-close" onclick="dismissQuickEpisodeSheet()" aria-label="Dismiss quick-log sheet">\u2715</button>
        </div>
        <div class="resilience-sheet-fields">
          <label class="resilience-field-label" for="resilienceQuickEpTime">
            <span>Onset time</span>
            <input id="resilienceQuickEpTime" type="time" value="${l(o)}" class="resilience-input" />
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
    `,i.classList.add("open"),i.setAttribute("aria-hidden","false")}function Ee(){we=!1;const e=document.getElementById("resilienceQuickEpisodeSheet");e&&(e.classList.remove("open"),e.setAttribute("aria-hidden","true"))}async function Ve(){const e=document.getElementById("resilienceQuickEpTime"),i=document.getElementById("resilienceQuickEpDuration"),t=document.getElementById("resilienceQuickEpNotes"),n=e?String(e.value||"").trim():"",s=i?String(i.value||"").trim():"",o=t?String(t.value||"").trim():"",a=J||f,r=w(),h={onset_time:n||void 0,duration_mins:s!==""?Number(s):void 0,notes:o||void 0,client_event_id:`res_ep_${a}_${Date.now()}`};try{const g=await A(`/api/v1/resilience/checkins/${encodeURIComponent(a)}/quick-log-episode?tz=${encodeURIComponent(r)}`,{method:"POST",headers:{"Content-Type":"application/json"},body:JSON.stringify(h),timeoutMs:8e3});if(g&&g.ok){const S=await g.json();if(S&&S.checkin&&G(S.checkin),Ee(),typeof fetchAnalyticsSummary=="function")try{fetchAnalyticsSummary(!0)}catch{}K(),typeof showToast=="function"&&showToast("Episode logged & linked to check-in")}else typeof showToast=="function"&&showToast("Could not log episode \u2014 please try again")}catch{typeof showToast=="function"&&showToast("Offline \u2014 episode could not be logged")}}async function qe(){if(re)return null;I(),re=!0;const e=f,i=w(),t=k[e]||ae||null,n=Number(t&&t.linked_episode_count)||0,s=n===0&&!!x,o={broken_sleep:Number(v.broken_sleep||1),deep_fatigue:Number(v.deep_fatigue||1),push_through_urge:Number(v.push_through_urge||1),mask_withdrawal:Number(v.mask_withdrawal||1),brain_fog_edge:Number(v.brain_fog_edge||1),inner_critic:Number(v.inner_critic||1),unlogged_episode_flag:n>0?!1:!!x,short_note:String(L||"").trim()||null,client_updated_at:new Date().toISOString()};try{if(typeof navigator<"u"&&navigator.onLine===!1)return await ee(e,o),_="Queued offline",b(),typeof showToast=="function"&&showToast("Saved offline \u2014 will sync automatically"),{offline:!0};const a=await A(`/api/v1/resilience/checkins/${encodeURIComponent(e)}?tz=${encodeURIComponent(i)}`,{method:"PUT",headers:{"Content-Type":"application/json"},body:JSON.stringify(o),timeoutMs:8e3});if(a&&a.ok){const r=await a.json();return await q(e),G(r),_="Saved",b(),K(),typeof window<"u"&&typeof window.renderResilienceReminderBanner=="function"&&window.renderResilienceReminderBanner(),s?Re(e):typeof showToast=="function"&&showToast(`Evening check-in saved (${r.pressure_score}/30 \xB7 ${r.band_label})`),r}if(a&&a.status===409){const r=await a.json().catch(()=>({}));return await q(e),r&&r.server_record&&G(r.server_record),_="Updated from server",b(),typeof window<"u"&&typeof window.renderResilienceReminderBanner=="function"&&window.renderResilienceReminderBanner(),typeof showToast=="function"&&showToast("Newer record found on server \u2014 hydrated latest values"),r}if(a&&a.status===422){const r=await a.json().catch(()=>({}));return _="Check fields",b(),typeof showToast=="function"&&showToast(r.detail||"Validation error"),null}return await ee(e,o),_="Queued offline",pe(2e3),b(),typeof window<"u"&&typeof window.renderResilienceReminderBanner=="function"&&window.renderResilienceReminderBanner(),{queued:!0}}catch{return await ee(e,o),_="Queued offline",pe(2e3),b(),typeof window<"u"&&typeof window.renderResilienceReminderBanner=="function"&&window.renderResilienceReminderBanner(),{queued:!0}}finally{re=!1}}function b(){const e=document.getElementById("resilienceCheckinSlot");if(!e)return;I();const i=W(),t=Qe(),n=be(t),s=k[f]||ae||null,o=Number(s&&s.linked_episode_count)||0,a=f===E.yesterdayDate,r=a?E.todayDate:E.yesterdayDate,h=a?"Switch to Today":"Log Yesterday",g=f===E.todayDate?`Today \xB7 ${f}`:f===E.yesterdayDate?`Yesterday \xB7 ${f}`:f,S=i.map(m=>{const D=Number(v[m.key]||1),C=[1,2,3,4,5].map(p=>{const N=p===D,F=Oe(p);return`<button type="button" class="${N?`resilience-pill is-active tone-${F}`:"resilience-pill"}" aria-pressed="${N?"true":"false"}" aria-label="${l(m.label)} ${p} of 5" onclick="setResilienceMetric('${l(m.key)}', ${p})">${p}</button>`}).join("");return`
        <div class="resilience-metric-row">
          <div class="resilience-metric-head">
            <span class="resilience-metric-label">${l(m.label)}</span>
          </div>
          <div class="resilience-pill-group" role="group" aria-label="${l(m.label)}">
            ${C}
          </div>
          <div class="resilience-metric-anchors">
            <span>1: ${l(m.low_label)}</span>
            <span>5: ${l(m.high_label)}</span>
          </div>
        </div>
      `}).join(""),d=o>0?`<div class="resilience-episode-linked" role="status">Linked to ${o} logged episode${o===1?"":"s"}</div>`:`
        <div class="resilience-episode-toggle-row">
          <span class="resilience-metric-label">Episode today?</span>
          <div class="resilience-yn-group" role="group" aria-label="Episode occurred today">
            <button type="button" class="resilience-yn-btn ${x?"":"is-active"}" aria-pressed="${x?"false":"true"}" onclick="setResilienceEpisodeToggle(false)">No</button>
            <button type="button" class="resilience-yn-btn ${x?"is-active is-yes":""}" aria-pressed="${x?"true":"false"}" onclick="setResilienceEpisodeToggle(true)">Yes</button>
          </div>
        </div>
      `;e.innerHTML=`
      <section class="resilience-card" aria-label="Daily Resilience Check-In">
        <div class="resilience-card-header">
          <div class="resilience-card-title-wrap">
            <div class="resilience-card-kicker">EVENING RESILIENCE GAUGE</div>
            <div class="resilience-date-row">
              <span class="resilience-date-chip">${l(g)}</span>
              <button type="button" class="resilience-date-toggle-btn" onclick="selectResilienceCheckinDate('${l(r)}')">${l(h)}</button>
            </div>
          </div>
          <div class="resilience-score-wrap">
            <span class="resilience-score-value">${t} / 30</span>
            <span class="resilience-band-badge tone-${l(n.key)}">${l(n.label)}</span>
          </div>
        </div>

        <div class="resilience-metrics-list">
          ${S}
        </div>

        <div class="resilience-episode-section">
          ${d}
        </div>

        <div class="resilience-note-section">
          <div class="resilience-note-head">
            <label for="resilienceShortNote" class="resilience-note-label">Short context note (optional)</label>
            <span id="resilienceNoteCounter" class="resilience-note-counter">${L.length}/140</span>
          </div>
          <input id="resilienceShortNote" type="text" maxlength="140" value="${l(L)}" oninput="updateResilienceShortNote(this.value)" placeholder="Sleep disruption, workload, travel..." class="resilience-input" />
        </div>

        <div class="resilience-card-footer">
          <button type="button" class="resilience-btn-link" onclick="openClinicalSummary()">Clinical Summary \u2192</button>
          <div class="resilience-save-wrap">
            ${_?`<span class="resilience-save-status">${l(_)}</span>`:""}
            <button type="button" id="btnSaveResilienceCheckin" class="resilience-btn-primary" onclick="saveResilienceCheckin()">Save Check-In</button>
          </div>
        </div>
      </section>
    `}async function K(e=null){const i=w(),t=e||V(new Date,i).dateStr;try{const n=await A(`/api/v1/resilience/deload-status?date=${encodeURIComponent(t)}&tz=${encodeURIComponent(i)}`,{method:"GET",timeoutMs:6e3,promptAuthOn401:!1});if(n&&n.ok)return $=await n.json(),Y(),$}catch{}return Y(),$}function Y(){const e=document.getElementById("resilienceDeloadBannerSlot");if(!e)return;if(!$||!$.deload_suggested||$.deload_overridden){e.innerHTML="",e.style.display="none";return}const i=$.yesterday_pressure_score,t=i!=null?`Strain elevated (${i}/30). Recovery session suggested\u2014your call.`:"Recent strain or episode logged. Recovery session suggested\u2014your call.";e.style.display="block",e.innerHTML=`
      <div class="resilience-deload-banner" role="region" aria-label="Recovery suggestion">
        <div class="resilience-deload-copy">
          <span class="resilience-deload-text">${l(t)}</span>
          ${P?'<span class="resilience-deload-active-pill">Recovery view active</span>':""}
        </div>
        <div class="resilience-deload-actions">
          <button type="button" class="resilience-btn-deload" onclick="useResilienceDeload()">Use Deload</button>
          <button type="button" class="resilience-btn-override" onclick="overrideResilienceDeload()">Train as Planned</button>
        </div>
      </div>
    `}function Ge(){typeof currentArchetypeKey<"u"&&currentArchetypeKey&&currentArchetypeKey!=="option_c"?U=currentArchetypeKey:U||(U="option_a"),P=!0,typeof window<"u"&&(window._userManualArchetype=!0),typeof loadDailyArchetype=="function"&&loadDailyArchetype("option_c"),Y(),typeof showToast=="function"&&showToast("Recovery / mobility session loaded")}async function Ke(){const e=w(),i=$&&$.workout_date||V(new Date,e).dateStr;$&&($.deload_overridden=!0);const t=P;P=!1,Y(),t&&U&&typeof loadDailyArchetype=="function"&&loadDailyArchetype(U);try{await A("/api/v1/resilience/deload-override",{method:"POST",headers:{"Content-Type":"application/json"},body:JSON.stringify({workout_date:i}),timeoutMs:6e3,promptAuthOn401:!1})}catch{}}function Te(e,i="hrv_overnight"){const t=Array.isArray(e&&e.daily_series)?e.daily_series:[],n=620,s=240,o=38,a=40,r=24,h=34,g=n-o-a,S=s-r-h,d=Math.max(1,t.length),m=c=>d===1?o+g/2:o+c/(d-1)*g,D=c=>r+(30-Number(c))/24*S,C=i==="avg_stress"?"avg_stress":"hrv_overnight",p=t.map(c=>c[C]).filter(c=>c!=null&&Number.isFinite(Number(c))).map(Number);let N=C==="avg_stress"?0:20,F=100;if(p.length>0){const c=Math.min(...p),u=Math.max(...p);C==="hrv_overnight"?(N=Math.max(0,Math.floor((c-8)/5)*5),F=Math.max(N+20,Math.ceil((u+8)/5)*5)):(N=0,F=Math.max(100,Math.ceil(u/10)*10))}const he=c=>r+(F-Number(c))/Math.max(1,F-N)*S,it=[6,12,20,30].map(c=>{const u=D(c).toFixed(1);return`<line x1="${o}" y1="${u}" x2="${n-a}" y2="${u}" class="resilience-chart-grid-line" /><text x="${o-6}" y="${Number(u)+3}" text-anchor="end" class="resilience-chart-axis-text">${c}</text>`}).join(""),nt=[N,Math.round((N+F)/2),F].map(c=>{const u=he(c).toFixed(1);return`<text x="${n-a+6}" y="${Number(u)+3}" text-anchor="start" class="resilience-chart-axis-text">${c}</text>`}).join(""),Be=Math.max(8,Math.min(18,g/d)),st=t.map((c,u)=>{if(!c.episode_occurred)return"";const y=m(u),T=(y-Be/2).toFixed(1),B=`${y.toFixed(1)},${(r+1).toFixed(1)} ${(y-4.5).toFixed(1)},${(r-8).toFixed(1)} ${(y+4.5).toFixed(1)},${(r-8).toFixed(1)}`;return`
        <rect x="${T}" y="${r}" width="${Be.toFixed(1)}" height="${S}" fill="url(#resilienceEpisodeHatch)" class="resilience-chart-episode-band" />
        <polygon points="${B}" class="resilience-chart-episode-marker" />
      `}).join(""),me=[];let j=[];const Me=[];t.forEach((c,u)=>{if(c.pressure_score===null||c.pressure_score===void 0){j.length>0&&(me.push(j),j=[]);return}const y=m(u),T=D(c.pressure_score);j.push(`${y.toFixed(1)},${T.toFixed(1)}`);const B=be(c.pressure_score).key;Me.push(`<circle cx="${y.toFixed(1)}" cy="${T.toFixed(1)}" r="3.6" class="resilience-chart-point tone-${B}"><title>${l(c.date)}: ${c.pressure_score}/30 (${l(c.band_label)})</title></circle>`)}),j.length>0&&me.push(j);const Ae=me.map(c=>c.map((u,y)=>`${y===0?"M":"L"}${u}`).join(" ")).join(" "),ye=[];let Q=[];const Ie=[];t.forEach((c,u)=>{const y=c[C];if(y==null||!Number.isFinite(Number(y))){Q.length>0&&(ye.push(Q),Q=[]);return}const T=m(u),B=he(y);Q.push(`${T.toFixed(1)},${B.toFixed(1)}`);const at=`${T.toFixed(1)},${(B-4).toFixed(1)} ${(T+4).toFixed(1)},${B.toFixed(1)} ${T.toFixed(1)},${(B+4).toFixed(1)} ${(T-4).toFixed(1)},${B.toFixed(1)}`;Ie.push(`<polygon points="${at}" class="resilience-chart-garmin-marker mode-${C}"><title>${l(c.date)}: ${Number(y).toFixed(1)}</title></polygon>`)}),Q.length>0&&ye.push(Q);const Fe=ye.map(c=>c.map((u,y)=>`${y===0?"M":"L"}${u}`).join(" ")).join(" "),ot=Array.from(new Set([0,Math.floor((d-1)/2),d-1])).map(c=>{const u=t[c];if(!u)return"";const y=c===0?"start":c===d-1?"end":"middle";return`<text x="${m(c).toFixed(1)}" y="${s-10}" text-anchor="${y}" class="resilience-chart-axis-text">${l(String(u.date||"").slice(5))}</text>`}).join("");return`
      <svg viewBox="0 0 ${n} ${s}" class="resilience-chart-svg" role="img" aria-label="Resilience Pressure Score and Garmin Biometric Dual-Axis Chart">
        <defs>
          <pattern id="resilienceEpisodeHatch" width="6" height="6" patternTransform="rotate(45 0 0)" patternUnits="userSpaceOnUse">
            <rect width="6" height="6" class="resilience-chart-episode-bg" />
            <line x1="0" y1="0" x2="0" y2="6" stroke-width="2" class="resilience-chart-episode-stripe" />
          </pattern>
        </defs>
        ${st}
        ${it}
        ${nt}
        ${Fe?`<path d="${Fe}" fill="none" stroke-dasharray="5 4" stroke-width="2" class="resilience-chart-garmin-line mode-${C}" />`:""}
        ${Ae?`<path d="${Ae}" fill="none" stroke-width="2.4" class="resilience-chart-pressure-line" />`:""}
        ${Ie.join("")}
        ${Me.join("")}
        ${ot}
      </svg>
    `}function xe(e,i=""){return e==null||!Number.isFinite(Number(e))?"--":`${Number(e).toFixed(1)}${i}`}function Ye(e,i=""){if(e==null||!Number.isFinite(Number(e)))return"--";const t=Number(e);return t>0?`+${t.toFixed(1)}${i}`:`${t.toFixed(1)}${i}`}function ne(){const e=document.getElementById("clinicalSummaryContainer");if(!e)return;const t=`
      <div class="resilience-clinical-header">
        <div class="resilience-clinical-title-row">
          <button type="button" class="resilience-btn-secondary resilience-no-print" onclick="closeClinicalSummary()">\u2190 Back</button>
          <div>
            <h2 class="resilience-clinical-title">Clinical Summary</h2>
            <p class="resilience-clinical-sub">Non-diagnostic resilience &amp; Garmin biometric correlation report</p>
          </div>
        </div>
        <div class="resilience-range-group resilience-no-print" role="group" aria-label="Date range">
          ${[14,30,60].map(d=>{const m=d===M;return`<button type="button" class="resilience-range-btn ${m?"is-active":""}" aria-pressed="${m?"true":"false"}" onclick="setClinicalSummaryDays(${d})">${d}d</button>`}).join("")}
        </div>
      </div>
    `;if(le){e.innerHTML=`${t}<div class="resilience-card">Loading clinical summary...</div>`;return}if(H){e.innerHTML=`${t}<div class="resilience-card">${l(H)}</div>`;return}const n=ce;if(!n){e.innerHTML=`${t}<div class="resilience-card">No resilience summary loaded yet.</div>`;return}const s=n.pre_episode_analysis||{};let o="";if(s.status==="no_episodes")o='<p class="resilience-empty-copy">No episode days logged in this period. Baseline check-ins remain available for review.</p>';else if(s.status==="insufficient_data")o=`<p class="resilience-empty-copy">Insufficient check-ins for 72h comparison yet (need at least 2 pre-episode days [currently ${s.pre_episode_days_count||0}] and 3 baseline days [currently ${s.baseline_days_count||0}]).</p>`;else{const d=s.pre_episode_avg||{},m=s.baseline_avg||{},D=s.deltas||{},C=[{label:"Composite Pressure (6\u201330)",key:"pressure_score",unit:""},...W().map(p=>({label:p.label,key:p.key,unit:"/5"})),{label:"Garmin Overnight HRV",key:"hrv_overnight",unit:" ms"},{label:"Garmin Avg Stress",key:"avg_stress",unit:""}];o=`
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
              ${C.map(p=>`
                <tr>
                  <td>${l(p.label)}</td>
                  <td>${l(xe(d[p.key],p.unit))}</td>
                  <td>${l(xe(m[p.key],p.unit))}</td>
                  <td>${l(Ye(D[p.key],p.unit))}</td>
                </tr>
              `).join("")}
            </tbody>
          </table>
        </div>
      `}const a=Array.isArray(n.top_strain_drivers)?n.top_strain_drivers:[],r=n.deload_stats||{},h=Array.isArray(n.episode_log)?n.episode_log:[],g=`
      <div class="resilience-chart-controls resilience-no-print" role="group" aria-label="Garmin overlay metric">
        <button type="button" class="resilience-range-btn ${O==="hrv_overnight"?"is-active":""}" onclick="setClinicalChartMetric('hrv_overnight')">HRV (ms)</button>
        <button type="button" class="resilience-range-btn ${O==="avg_stress"?"is-active":""}" onclick="setClinicalChartMetric('avg_stress')">Avg Stress</button>
      </div>
    `,S=O==="avg_stress"?"Garmin Avg Stress (dashed + diamond)":"Garmin Overnight HRV (dashed + diamond)";e.innerHTML=`
      ${t}

      <div class="resilience-card">
        <div class="resilience-section-head">
          <div>
            <h3 class="resilience-section-title">Pressure &amp; Biometric Timeline (${l(n.from_date)} to ${l(n.to_date)})</h3>
            <p class="resilience-section-sub">Skipped days appear as clean breaks.</p>
          </div>
          ${g}
        </div>
        ${Te(n,O)}
        <div class="resilience-chart-legend" aria-label="Chart legend">
          <span class="resilience-legend-item"><span class="resilience-legend-swatch is-solid"></span> Pressure Score (solid + circle)</span>
          <span class="resilience-legend-item"><span class="resilience-legend-swatch is-dashed mode-${l(O)}"></span> ${l(S)}</span>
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
          ${a.map(d=>`
            <div class="resilience-driver-row">
              <span class="resilience-driver-name">${l(d.label)}</span>
              <span class="resilience-driver-count">${Number(d.high_days_count||0)} high-strain day(s) (4\u20135)</span>
            </div>
          `).join("")}
        </div>
        <div class="resilience-deload-summary">
          <span>Deloads suggested: <strong>${Number(r.suggested_count||0)}</strong></span>
          <span>Trained as planned: <strong>${Number(r.overridden_count||0)}</strong></span>
        </div>
      </div>

      <div class="resilience-card">
        <h3 class="resilience-section-title">Episode Log (${h.length})</h3>
        ${h.length===0?'<p class="resilience-empty-copy">No episodes recorded in this range.</p>':`<ul class="resilience-episode-log-list">${h.map(d=>{const m=d.pressure_score!==null&&d.pressure_score!==void 0?`${d.pressure_score}/30 (${d.band_label})`:"No check-in",D=d.short_note||d.episode_notes||"";return`
                <li class="resilience-episode-log-item">
                  <div class="resilience-episode-log-head">
                    <strong>${l(d.date)}</strong>
                    <span>${l(m)}</span>
                  </div>
                  ${D?`<div class="resilience-episode-log-note">${l(D)}</div>`:""}
                </li>
              `}).join("")}</ul>`}
      </div>

      <div class="resilience-export-bar resilience-no-print">
        <button type="button" class="resilience-btn-primary" onclick="downloadClinicalExport('pdf')">Export PDF (For Therapist)</button>
        <button type="button" class="resilience-btn-secondary" onclick="downloadClinicalExport('csv')">Export CSV</button>
        <button type="button" class="resilience-btn-secondary" onclick="window.print()">Print</button>
      </div>
    `}async function De(e=M){M=[14,30,60].includes(Number(e))?Number(e):30,le=!0,H="",ne();const i=w();try{const t=await A(`/api/v1/resilience/clinical-summary?days=${M}&tz=${encodeURIComponent(i)}`,{method:"GET",timeoutMs:1e4});t&&t.ok?ce=await t.json():H="Could not load clinical summary."}catch{H="Offline \u2014 unable to load clinical summary."}finally{le=!1,ne()}}function Je(e){De(e)}function We(e){O=e==="avg_stress"?"avg_stress":"hrv_overnight",ne()}function fe(e=M,i=!0){if(typeof switchTab=="function")switchTab("clinical-summary");else{document.querySelectorAll(".tab-panel").forEach(n=>n.classList.remove("active"));const t=document.getElementById("tab-clinical-summary");t&&t.classList.add("active")}if(i&&typeof history<"u"&&typeof history.pushState=="function"&&typeof window<"u"&&window.location&&window.location.pathname!=="/clinical-summary")try{history.pushState({view:"clinical-summary"},"","/clinical-summary")}catch{}return De(e)}function Xe(){if(typeof history<"u"&&typeof history.replaceState=="function"&&typeof window<"u"&&window.location&&window.location.pathname==="/clinical-summary")try{history.replaceState({},"","/")}catch{}typeof switchTab=="function"&&switchTab("today")}async function Ze(e){const i=e==="csv"?"csv":"pdf",t=w(),n=`/api/v1/resilience/clinical-summary/export?days=${M}&format=${i}&tz=${encodeURIComponent(t)}`;try{const s=await A(n,{method:"GET",timeoutMs:15e3});if(!s||!s.ok){typeof showToast=="function"&&showToast(`Export ${i.toUpperCase()} failed`);return}const o=await s.blob(),r=`pulse-clinical-summary-${V(new Date,t).dateStr}.${i}`,h=URL.createObjectURL(o),g=document.createElement("a");g.href=h,g.download=r,document.body.appendChild(g),g.click(),g.remove(),setTimeout(()=>URL.revokeObjectURL(h),2500)}catch{typeof showToast=="function"&&showToast("Offline \u2014 export unavailable")}}function et(){return I(),!!k[E.defaultDate]}let se=null;function tt(){if(I(),typeof switchTab=="function")try{switchTab("today")}catch{}if(typeof switchTodayView=="function")try{switchTodayView("action")}catch{}if(Ce(E.defaultDate),typeof document>"u")return;const e=document.getElementById("resilienceCheckinSlot");if(!e)return;if(typeof e.scrollIntoView=="function")try{e.scrollIntoView({behavior:"smooth",block:"center"})}catch{}const i=(typeof e.querySelector=="function"?e.querySelector(".resilience-card"):null)||e;i&&i.classList&&(i.classList.add("resilience-card-highlight"),se&&clearTimeout(se),se=setTimeout(()=>{i&&i.classList&&i.classList.remove("resilience-card-highlight"),se=null},2600))}function Ne(){I(),b(),ie(!0),Pe(),K(),typeof window<"u"&&window.location&&window.location.pathname==="/clinical-summary"&&fe(M,!1)}typeof window<"u"&&(window.getBrowserTimeZone=w,window.getSmartDefaultCheckinDate=ve,window.selectResilienceCheckinDate=Ce,window.setResilienceMetric=Ue,window.setResilienceEpisodeToggle=He,window.updateResilienceShortNote=ze,window.saveResilienceCheckin=qe,window.renderResilienceCheckinCard=b,window.openQuickEpisodeSheet=Re,window.dismissQuickEpisodeSheet=Ee,window.submitQuickEpisodeSheet=Ve,window.flushResilienceQueue=ie,window.enqueueResilienceCheckin=ee,window.getQueuedResilienceCheckins=$e,window.refreshWorkoutDeloadBanner=K,window.renderWorkoutDeloadBanner=Y,window.useResilienceDeload=Ge,window.overrideResilienceDeload=Ke,window.openClinicalSummary=fe,window.closeClinicalSummary=Xe,window.setClinicalSummaryDays=Je,window.setClinicalChartMetric=We,window.downloadClinicalExport=Ze,window.buildClinicalSummaryChartSvg=Te,window.renderClinicalSummaryView=ne,window.isTodayResilienceLogged=et,window.focusResilienceCheckinCard=tt,window._getResilienceDebugState=()=>({selectedDate:f,draftMetrics:{...v},draftNote:L,draftEpisodeToggle:x,cachedCheckinsByDate:{...k},deloadStatus:$,deloadAppliedToday:P,clinicalSummaryData:ce}),window.addEventListener("online",()=>{ie(!0)}),window.addEventListener("popstate",()=>{window.location&&window.location.pathname==="/clinical-summary"&&fe(M,!1)}),typeof document<"u"&&(document.readyState==="loading"?document.addEventListener("DOMContentLoaded",Ne):Ne()))})();
