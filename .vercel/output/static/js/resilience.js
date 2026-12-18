(function(){"use strict";const Fe="pulse_resilience_offline_db",C="checkin_queue",se="pulse_resilience_offline_queue_v1",ye="pulse_resilience_checkins_cache_v1";let h="",M=null,v={},I="",D=!1,oe=null,E={},ae=!1,_="",$=null,P=!1,U=null,A=30,O="hrv_overnight",re=null,ce=!1,H="",z=null,le=!1,ge=!1,J="";function l(e){return typeof escapeHtml=="function"?escapeHtml(e):String(e??"").replace(/[&<>"']/g,i=>({"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;","'":"&#39;"})[i])}function W(){return typeof window<"u"&&Array.isArray(window.RESILIENCE_METRICS)?window.RESILIENCE_METRICS:[]}function be(e){if(typeof window<"u"&&typeof window.getResilienceBand=="function")return window.getResilienceBand(e);const i=Number(e);return i<=12?{key:"steady",label:"Steady"}:i<=19?{key:"building",label:"Building"}:{key:"high_strain",label:"High Strain"}}function Ie(e){if(typeof window<"u"&&typeof window.getResiliencePillTone=="function")return window.getResiliencePillTone(e);const i=Number(e);return i<=2?"steady":i===3?"building":"high_strain"}function b(){try{const e=Intl.DateTimeFormat().resolvedOptions().timeZone;if(e&&typeof e=="string")return e}catch{}return"Europe/London"}function we(e,i){const t=String(e||"").split("-").map(Number);return t.length!==3||t.some(s=>!Number.isFinite(s))?e:new Date(Date.UTC(t[0],t[1]-1,t[2]+Number(i||0))).toISOString().slice(0,10)}function G(e=new Date,i=b()){const t=e instanceof Date&&!isNaN(e.getTime())?e:new Date;try{const s=new Intl.DateTimeFormat("en-GB",{timeZone:i,year:"numeric",month:"2-digit",day:"2-digit",hour:"2-digit",hourCycle:"h23"}).formatToParts(t),o={};s.forEach(f=>{o[f.type]=f.value});const a=`${o.year}-${o.month}-${o.day}`,r=Number(o.hour);return{dateStr:a,hour:Number.isFinite(r)?r%24:t.getHours()}}catch{const s=o=>String(o).padStart(2,"0");return{dateStr:`${t.getFullYear()}-${s(t.getMonth()+1)}-${s(t.getDate())}`,hour:t.getHours()}}}function _e(e=new Date,i=b()){const{dateStr:t,hour:n}=G(e,i),s=we(t,-1),o=n>=0&&n<=3;return{defaultDate:o?s:t,isLateNight:o,todayDate:t,yesterdayDate:s}}function X(){try{const e=localStorage.getItem(se);if(e){const i=JSON.parse(e);if(Array.isArray(i))return i.filter(Boolean)}}catch{}return[]}function de(e){try{!e||e.length===0?localStorage.removeItem(se):localStorage.setItem(se,JSON.stringify(e))}catch{}}function Z(){return new Promise((e,i)=>{if(typeof indexedDB>"u"){i(new Error("IndexedDB unavailable"));return}try{const t=indexedDB.open(Fe,1);t.onupgradeneeded=()=>{const n=t.result;n.objectStoreNames.contains(C)||n.createObjectStore(C,{keyPath:"checkin_date"})},t.onsuccess=()=>e(t.result),t.onerror=()=>i(t.error||new Error("IndexedDB open failed"))}catch(t){i(t)}})}async function ee(e,i){const t={checkin_date:String(e),payload:i,attempts:0,queued_at:Date.now(),next_retry_at:Date.now()};try{const n=await Z();return await new Promise((s,o)=>{const a=n.transaction(C,"readwrite");a.objectStore(C).put(t),a.oncomplete=()=>s(),a.onerror=()=>o(a.error)}),n&&typeof n.close=="function"&&n.close(),t}catch{const s=X().filter(o=>o.checkin_date!==t.checkin_date);return s.push(t),de(s),t}}async function ve(){try{const e=await Z(),i=await new Promise((t,n)=>{const o=e.transaction(C,"readonly").objectStore(C).getAll();o.onsuccess=()=>t(Array.isArray(o.result)?o.result:[]),o.onerror=()=>n(o.error)});return e&&typeof e.close=="function"&&e.close(),i}catch{return X()}}async function K(e){const i=String(e);try{const t=await Z();await new Promise((n,s)=>{const o=t.transaction(C,"readwrite");o.objectStore(C).delete(i),o.oncomplete=()=>n(),o.onerror=()=>s(o.error)}),t&&typeof t.close=="function"&&t.close()}catch{const n=X().filter(s=>s.checkin_date!==i);de(n)}}async function $e(e){try{const i=await Z();await new Promise((t,n)=>{const s=i.transaction(C,"readwrite");s.objectStore(C).put(e),s.oncomplete=()=>t(),s.onerror=()=>n(s.error)}),i&&typeof i.close=="function"&&i.close()}catch{const t=X().filter(n=>n.checkin_date!==e.checkin_date);t.push(e),de(t)}}function Oe(){try{const e=localStorage.getItem(ye);if(e){const i=JSON.parse(e);if(i&&typeof i=="object"&&!Array.isArray(i))return i}}catch{}return{}}function ke(e){if(!(!e||!e.checkin_date)){E[e.checkin_date]=e;try{localStorage.setItem(ye,JSON.stringify(E))}catch{}}}function B(e,i={}){const t=b(),n=Object.assign({"X-Timezone":t},i.headers||{}),s=Object.assign({},i,{headers:n});return typeof pulseApiFetch=="function"?pulseApiFetch(e,s):fetch(e,s)}function te(e){const i=W();v={},i.forEach(t=>{const n=e&&e[t.key]!==void 0&&e[t.key]!==null?Number(e[t.key]):1;v[t.key]=n>=1&&n<=5?n:1}),I=e&&e.short_note?String(e.short_note):"",D=!!(e&&e.unlogged_episode_flag),oe=e||null}function L(){M=_e(new Date,b()),h||(h=M.defaultDate,E=Oe(),te(E[h]||null))}function Le(){return W().reduce((i,t)=>i+(Number(v[t.key])||1),0)}function q(e){!e||!e.checkin_date||(ke(e),h===e.checkin_date&&(te(e),w()))}function ue(e){z&&(clearTimeout(z),z=null),z=setTimeout(()=>{z=null,ie()},e)}async function ie(e=!1){if(le||typeof navigator<"u"&&navigator.onLine===!1)return;const i=await ve();if(!i||i.length===0)return;le=!0;const t=Date.now();let n=null;try{for(const s of i){if(!e&&s.next_retry_at&&s.next_retry_at>t){const o=s.next_retry_at-t;n=n===null?o:Math.min(n,o);continue}try{const o=encodeURIComponent(b()),a=await B(`/api/v1/resilience/checkins/${encodeURIComponent(s.checkin_date)}?tz=${o}`,{method:"PUT",headers:{"Content-Type":"application/json"},body:JSON.stringify(s.payload),timeoutMs:8e3,promptAuthOn401:!1});if(a&&a.ok){const r=await a.json();await K(s.checkin_date),q(r),_="Synced",w(),Y()}else if(a&&a.status===409){const r=await a.json().catch(()=>({}));await K(s.checkin_date),r&&r.server_record&&q(r.server_record),_="Updated from server",typeof showToast=="function"&&showToast("Check-in updated with newer server record")}else if(a&&a.status>=400&&a.status<500&&a.status!==401&&a.status!==408&&a.status!==429)await K(s.checkin_date);else{const r=Number(s.attempts||0)+1,f=Math.min(6e4,2e3*Math.pow(2,r-1));await $e({...s,attempts:r,next_retry_at:Date.now()+f}),n=n===null?f:Math.min(n,f)}}catch{const a=Number(s.attempts||0)+1,r=Math.min(6e4,2e3*Math.pow(2,a-1));await $e({...s,attempts:a,next_retry_at:Date.now()+r}),n=n===null?r:Math.min(n,r)}}}finally{le=!1}n!==null&&ue(n)}async function je(){L();const e=b(),i=M.todayDate,t=we(i,-14);try{const n=await B(`/api/v1/resilience/checkins?from=${encodeURIComponent(t)}&to=${encodeURIComponent(i)}&tz=${encodeURIComponent(e)}`,{method:"GET",timeoutMs:8e3,promptAuthOn401:!1});if(n&&n.ok){const s=await n.json();(Array.isArray(s.checkins)?s.checkins:[]).forEach(a=>ke(a)),E[h]&&te(E[h]),w()}}catch{}}function Qe(e){L();const i=String(e||"").slice(0,10);/^\d{4}-\d{2}-\d{2}$/.test(i)&&(h=i,_="",te(E[h]||null),w())}function Pe(e,i){L();const t=Number(i);!Number.isInteger(t)||t<1||t>5||(v[e]=t,_="",w(),typeof pulseHaptic=="function"&&pulseHaptic(10))}function Ue(e){D=!!e,_="",w()}function He(e){I=String(e||"").slice(0,140);const i=document.getElementById("resilienceNoteCounter");i&&(i.textContent=`${I.length}/140`)}function Se(e){ge=!0,J=e||h;const i=document.getElementById("resilienceQuickEpisodeSheet");if(!i)return;const t=b(),n=G(new Date,t),s=a=>String(a).padStart(2,"0"),o=J===n.dateStr?`${s(n.hour)}:${s(new Date().getMinutes())}`:"21:00";i.innerHTML=`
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
    `,i.classList.add("open"),i.setAttribute("aria-hidden","false")}function Ce(){ge=!1;const e=document.getElementById("resilienceQuickEpisodeSheet");e&&(e.classList.remove("open"),e.setAttribute("aria-hidden","true"))}async function ze(){const e=document.getElementById("resilienceQuickEpTime"),i=document.getElementById("resilienceQuickEpDuration"),t=document.getElementById("resilienceQuickEpNotes"),n=e?String(e.value||"").trim():"",s=i?String(i.value||"").trim():"",o=t?String(t.value||"").trim():"",a=J||h,r=b(),f={onset_time:n||void 0,duration_mins:s!==""?Number(s):void 0,notes:o||void 0,client_event_id:`res_ep_${a}_${Date.now()}`};try{const g=await B(`/api/v1/resilience/checkins/${encodeURIComponent(a)}/quick-log-episode?tz=${encodeURIComponent(r)}`,{method:"POST",headers:{"Content-Type":"application/json"},body:JSON.stringify(f),timeoutMs:8e3});if(g&&g.ok){const k=await g.json();if(k&&k.checkin&&q(k.checkin),Ce(),typeof fetchAnalyticsSummary=="function")try{fetchAnalyticsSummary(!0)}catch{}Y(),typeof showToast=="function"&&showToast("Episode logged & linked to check-in")}else typeof showToast=="function"&&showToast("Could not log episode \u2014 please try again")}catch{typeof showToast=="function"&&showToast("Offline \u2014 episode could not be logged")}}async function Ge(){if(ae)return null;L(),ae=!0;const e=h,i=b(),t=E[e]||oe||null,n=Number(t&&t.linked_episode_count)||0,s=n===0&&!!D,o={broken_sleep:Number(v.broken_sleep||1),deep_fatigue:Number(v.deep_fatigue||1),push_through_urge:Number(v.push_through_urge||1),mask_withdrawal:Number(v.mask_withdrawal||1),brain_fog_edge:Number(v.brain_fog_edge||1),inner_critic:Number(v.inner_critic||1),unlogged_episode_flag:n>0?!1:!!D,short_note:String(I||"").trim()||null,client_updated_at:new Date().toISOString()};try{if(typeof navigator<"u"&&navigator.onLine===!1)return await ee(e,o),_="Queued offline",w(),typeof showToast=="function"&&showToast("Saved offline \u2014 will sync automatically"),{offline:!0};const a=await B(`/api/v1/resilience/checkins/${encodeURIComponent(e)}?tz=${encodeURIComponent(i)}`,{method:"PUT",headers:{"Content-Type":"application/json"},body:JSON.stringify(o),timeoutMs:8e3});if(a&&a.ok){const r=await a.json();return await K(e),q(r),_="Saved",w(),Y(),s?Se(e):typeof showToast=="function"&&showToast(`Evening check-in saved (${r.pressure_score}/30 \xB7 ${r.band_label})`),r}if(a&&a.status===409){const r=await a.json().catch(()=>({}));return await K(e),r&&r.server_record&&q(r.server_record),_="Updated from server",w(),typeof showToast=="function"&&showToast("Newer record found on server \u2014 hydrated latest values"),r}if(a&&a.status===422){const r=await a.json().catch(()=>({}));return _="Check fields",w(),typeof showToast=="function"&&showToast(r.detail||"Validation error"),null}return await ee(e,o),_="Queued offline",ue(2e3),w(),{queued:!0}}catch{return await ee(e,o),_="Queued offline",ue(2e3),w(),{queued:!0}}finally{ae=!1}}function w(){const e=document.getElementById("resilienceCheckinSlot");if(!e)return;L();const i=W(),t=Le(),n=be(t),s=E[h]||oe||null,o=Number(s&&s.linked_episode_count)||0,a=h===M.yesterdayDate,r=a?M.todayDate:M.yesterdayDate,f=a?"Switch to Today":"Log Yesterday",g=h===M.todayDate?`Today \xB7 ${h}`:h===M.yesterdayDate?`Yesterday \xB7 ${h}`:h,k=i.map(m=>{const T=Number(v[m.key]||1),S=[1,2,3,4,5].map(p=>{const R=p===T,F=Ie(p);return`<button type="button" class="${R?`resilience-pill is-active tone-${F}`:"resilience-pill"}" aria-pressed="${R?"true":"false"}" aria-label="${l(m.label)} ${p} of 5" onclick="setResilienceMetric('${l(m.key)}', ${p})">${p}</button>`}).join("");return`
        <div class="resilience-metric-row">
          <div class="resilience-metric-head">
            <span class="resilience-metric-label">${l(m.label)}</span>
          </div>
          <div class="resilience-pill-group" role="group" aria-label="${l(m.label)}">
            ${S}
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
            <button type="button" class="resilience-yn-btn ${D?"":"is-active"}" aria-pressed="${D?"false":"true"}" onclick="setResilienceEpisodeToggle(false)">No</button>
            <button type="button" class="resilience-yn-btn ${D?"is-active is-yes":""}" aria-pressed="${D?"true":"false"}" onclick="setResilienceEpisodeToggle(true)">Yes</button>
          </div>
        </div>
      `;e.innerHTML=`
      <section class="resilience-card" aria-label="Daily Resilience Check-In">
        <div class="resilience-card-header">
          <div class="resilience-card-title-wrap">
            <div class="resilience-card-kicker">EVENING RESILIENCE GAUGE</div>
            <div class="resilience-date-row">
              <span class="resilience-date-chip">${l(g)}</span>
              <button type="button" class="resilience-date-toggle-btn" onclick="selectResilienceCheckinDate('${l(r)}')">${l(f)}</button>
            </div>
          </div>
          <div class="resilience-score-wrap">
            <span class="resilience-score-value">${t} / 30</span>
            <span class="resilience-band-badge tone-${l(n.key)}">${l(n.label)}</span>
          </div>
        </div>

        <div class="resilience-metrics-list">
          ${k}
        </div>

        <div class="resilience-episode-section">
          ${d}
        </div>

        <div class="resilience-note-section">
          <div class="resilience-note-head">
            <label for="resilienceShortNote" class="resilience-note-label">Short context note (optional)</label>
            <span id="resilienceNoteCounter" class="resilience-note-counter">${I.length}/140</span>
          </div>
          <input id="resilienceShortNote" type="text" maxlength="140" value="${l(I)}" oninput="updateResilienceShortNote(this.value)" placeholder="Sleep disruption, workload, travel..." class="resilience-input" />
        </div>

        <div class="resilience-card-footer">
          <button type="button" class="resilience-btn-link" onclick="openClinicalSummary()">Clinical Summary \u2192</button>
          <div class="resilience-save-wrap">
            ${_?`<span class="resilience-save-status">${l(_)}</span>`:""}
            <button type="button" id="btnSaveResilienceCheckin" class="resilience-btn-primary" onclick="saveResilienceCheckin()">Save Check-In</button>
          </div>
        </div>
      </section>
    `}async function Y(e=null){const i=b(),t=e||G(new Date,i).dateStr;try{const n=await B(`/api/v1/resilience/deload-status?date=${encodeURIComponent(t)}&tz=${encodeURIComponent(i)}`,{method:"GET",timeoutMs:6e3,promptAuthOn401:!1});if(n&&n.ok)return $=await n.json(),V(),$}catch{}return V(),$}function V(){const e=document.getElementById("resilienceDeloadBannerSlot");if(!e)return;if(!$||!$.deload_suggested||$.deload_overridden){e.innerHTML="",e.style.display="none";return}const i=$.yesterday_pressure_score,t=i!=null?`Strain elevated (${i}/30). Recovery session suggested\u2014your call.`:"Recent strain or episode logged. Recovery session suggested\u2014your call.";e.style.display="block",e.innerHTML=`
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
    `}function Ke(){typeof currentArchetypeKey<"u"&&currentArchetypeKey&&currentArchetypeKey!=="option_c"?U=currentArchetypeKey:U||(U="option_a"),P=!0,typeof window<"u"&&(window._userManualArchetype=!0),typeof loadDailyArchetype=="function"&&loadDailyArchetype("option_c"),V(),typeof showToast=="function"&&showToast("Recovery / mobility session loaded")}async function qe(){const e=b(),i=$&&$.workout_date||G(new Date,e).dateStr;$&&($.deload_overridden=!0);const t=P;P=!1,V(),t&&U&&typeof loadDailyArchetype=="function"&&loadDailyArchetype(U);try{await B("/api/v1/resilience/deload-override",{method:"POST",headers:{"Content-Type":"application/json"},body:JSON.stringify({workout_date:i}),timeoutMs:6e3,promptAuthOn401:!1})}catch{}}function Ee(e,i="hrv_overnight"){const t=Array.isArray(e&&e.daily_series)?e.daily_series:[],n=620,s=240,o=38,a=40,r=24,f=34,g=n-o-a,k=s-r-f,d=Math.max(1,t.length),m=c=>d===1?o+g/2:o+c/(d-1)*g,T=c=>r+(30-Number(c))/24*k,S=i==="avg_stress"?"avg_stress":"hrv_overnight",p=t.map(c=>c[S]).filter(c=>c!=null&&Number.isFinite(Number(c))).map(Number);let R=S==="avg_stress"?0:20,F=100;if(p.length>0){const c=Math.min(...p),u=Math.max(...p);S==="hrv_overnight"?(R=Math.max(0,Math.floor((c-8)/5)*5),F=Math.max(R+20,Math.ceil((u+8)/5)*5)):(R=0,F=Math.max(100,Math.ceil(u/10)*10))}const he=c=>r+(F-Number(c))/Math.max(1,F-R)*k,Ze=[6,12,20,30].map(c=>{const u=T(c).toFixed(1);return`<line x1="${o}" y1="${u}" x2="${n-a}" y2="${u}" class="resilience-chart-grid-line" /><text x="${o-6}" y="${Number(u)+3}" text-anchor="end" class="resilience-chart-axis-text">${c}</text>`}).join(""),et=[R,Math.round((R+F)/2),F].map(c=>{const u=he(c).toFixed(1);return`<text x="${n-a+6}" y="${Number(u)+3}" text-anchor="start" class="resilience-chart-axis-text">${c}</text>`}).join(""),Re=Math.max(8,Math.min(18,g/d)),tt=t.map((c,u)=>{if(!c.episode_occurred)return"";const y=m(u),x=(y-Re/2).toFixed(1),N=`${y.toFixed(1)},${(r+1).toFixed(1)} ${(y-4.5).toFixed(1)},${(r-8).toFixed(1)} ${(y+4.5).toFixed(1)},${(r-8).toFixed(1)}`;return`
        <rect x="${x}" y="${r}" width="${Re.toFixed(1)}" height="${k}" fill="url(#resilienceEpisodeHatch)" class="resilience-chart-episode-band" />
        <polygon points="${N}" class="resilience-chart-episode-marker" />
      `}).join(""),fe=[];let j=[];const Ne=[];t.forEach((c,u)=>{if(c.pressure_score===null||c.pressure_score===void 0){j.length>0&&(fe.push(j),j=[]);return}const y=m(u),x=T(c.pressure_score);j.push(`${y.toFixed(1)},${x.toFixed(1)}`);const N=be(c.pressure_score).key;Ne.push(`<circle cx="${y.toFixed(1)}" cy="${x.toFixed(1)}" r="3.6" class="resilience-chart-point tone-${N}"><title>${l(c.date)}: ${c.pressure_score}/30 (${l(c.band_label)})</title></circle>`)}),j.length>0&&fe.push(j);const Me=fe.map(c=>c.map((u,y)=>`${y===0?"M":"L"}${u}`).join(" ")).join(" "),me=[];let Q=[];const Ae=[];t.forEach((c,u)=>{const y=c[S];if(y==null||!Number.isFinite(Number(y))){Q.length>0&&(me.push(Q),Q=[]);return}const x=m(u),N=he(y);Q.push(`${x.toFixed(1)},${N.toFixed(1)}`);const nt=`${x.toFixed(1)},${(N-4).toFixed(1)} ${(x+4).toFixed(1)},${N.toFixed(1)} ${x.toFixed(1)},${(N+4).toFixed(1)} ${(x-4).toFixed(1)},${N.toFixed(1)}`;Ae.push(`<polygon points="${nt}" class="resilience-chart-garmin-marker mode-${S}"><title>${l(c.date)}: ${Number(y).toFixed(1)}</title></polygon>`)}),Q.length>0&&me.push(Q);const Be=me.map(c=>c.map((u,y)=>`${y===0?"M":"L"}${u}`).join(" ")).join(" "),it=Array.from(new Set([0,Math.floor((d-1)/2),d-1])).map(c=>{const u=t[c];if(!u)return"";const y=c===0?"start":c===d-1?"end":"middle";return`<text x="${m(c).toFixed(1)}" y="${s-10}" text-anchor="${y}" class="resilience-chart-axis-text">${l(String(u.date||"").slice(5))}</text>`}).join("");return`
      <svg viewBox="0 0 ${n} ${s}" class="resilience-chart-svg" role="img" aria-label="Resilience Pressure Score and Garmin Biometric Dual-Axis Chart">
        <defs>
          <pattern id="resilienceEpisodeHatch" width="6" height="6" patternTransform="rotate(45 0 0)" patternUnits="userSpaceOnUse">
            <rect width="6" height="6" class="resilience-chart-episode-bg" />
            <line x1="0" y1="0" x2="0" y2="6" stroke-width="2" class="resilience-chart-episode-stripe" />
          </pattern>
        </defs>
        ${tt}
        ${Ze}
        ${et}
        ${Be?`<path d="${Be}" fill="none" stroke-dasharray="5 4" stroke-width="2" class="resilience-chart-garmin-line mode-${S}" />`:""}
        ${Me?`<path d="${Me}" fill="none" stroke-width="2.4" class="resilience-chart-pressure-line" />`:""}
        ${Ae.join("")}
        ${Ne.join("")}
        ${it}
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
          ${[14,30,60].map(d=>{const m=d===A;return`<button type="button" class="resilience-range-btn ${m?"is-active":""}" aria-pressed="${m?"true":"false"}" onclick="setClinicalSummaryDays(${d})">${d}d</button>`}).join("")}
        </div>
      </div>
    `;if(ce){e.innerHTML=`${t}<div class="resilience-card">Loading clinical summary...</div>`;return}if(H){e.innerHTML=`${t}<div class="resilience-card">${l(H)}</div>`;return}const n=re;if(!n){e.innerHTML=`${t}<div class="resilience-card">No resilience summary loaded yet.</div>`;return}const s=n.pre_episode_analysis||{};let o="";if(s.status==="no_episodes")o='<p class="resilience-empty-copy">No episode days logged in this period. Baseline check-ins remain available for review.</p>';else if(s.status==="insufficient_data")o=`<p class="resilience-empty-copy">Insufficient check-ins for 72h comparison yet (need at least 2 pre-episode days [currently ${s.pre_episode_days_count||0}] and 3 baseline days [currently ${s.baseline_days_count||0}]).</p>`;else{const d=s.pre_episode_avg||{},m=s.baseline_avg||{},T=s.deltas||{},S=[{label:"Composite Pressure (6\u201330)",key:"pressure_score",unit:""},...W().map(p=>({label:p.label,key:p.key,unit:"/5"})),{label:"Garmin Overnight HRV",key:"hrv_overnight",unit:" ms"},{label:"Garmin Avg Stress",key:"avg_stress",unit:""}];o=`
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
              ${S.map(p=>`
                <tr>
                  <td>${l(p.label)}</td>
                  <td>${l(xe(d[p.key],p.unit))}</td>
                  <td>${l(xe(m[p.key],p.unit))}</td>
                  <td>${l(Ye(T[p.key],p.unit))}</td>
                </tr>
              `).join("")}
            </tbody>
          </table>
        </div>
      `}const a=Array.isArray(n.top_strain_drivers)?n.top_strain_drivers:[],r=n.deload_stats||{},f=Array.isArray(n.episode_log)?n.episode_log:[],g=`
      <div class="resilience-chart-controls resilience-no-print" role="group" aria-label="Garmin overlay metric">
        <button type="button" class="resilience-range-btn ${O==="hrv_overnight"?"is-active":""}" onclick="setClinicalChartMetric('hrv_overnight')">HRV (ms)</button>
        <button type="button" class="resilience-range-btn ${O==="avg_stress"?"is-active":""}" onclick="setClinicalChartMetric('avg_stress')">Avg Stress</button>
      </div>
    `,k=O==="avg_stress"?"Garmin Avg Stress (dashed + diamond)":"Garmin Overnight HRV (dashed + diamond)";e.innerHTML=`
      ${t}

      <div class="resilience-card">
        <div class="resilience-section-head">
          <div>
            <h3 class="resilience-section-title">Pressure &amp; Biometric Timeline (${l(n.from_date)} to ${l(n.to_date)})</h3>
            <p class="resilience-section-sub">Skipped days appear as clean breaks.</p>
          </div>
          ${g}
        </div>
        ${Ee(n,O)}
        <div class="resilience-chart-legend" aria-label="Chart legend">
          <span class="resilience-legend-item"><span class="resilience-legend-swatch is-solid"></span> Pressure Score (solid + circle)</span>
          <span class="resilience-legend-item"><span class="resilience-legend-swatch is-dashed mode-${l(O)}"></span> ${l(k)}</span>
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
        <h3 class="resilience-section-title">Episode Log (${f.length})</h3>
        ${f.length===0?'<p class="resilience-empty-copy">No episodes recorded in this range.</p>':`<ul class="resilience-episode-log-list">${f.map(d=>{const m=d.pressure_score!==null&&d.pressure_score!==void 0?`${d.pressure_score}/30 (${d.band_label})`:"No check-in",T=d.short_note||d.episode_notes||"";return`
                <li class="resilience-episode-log-item">
                  <div class="resilience-episode-log-head">
                    <strong>${l(d.date)}</strong>
                    <span>${l(m)}</span>
                  </div>
                  ${T?`<div class="resilience-episode-log-note">${l(T)}</div>`:""}
                </li>
              `}).join("")}</ul>`}
      </div>

      <div class="resilience-export-bar resilience-no-print">
        <button type="button" class="resilience-btn-primary" onclick="downloadClinicalExport('pdf')">Export PDF (For Therapist)</button>
        <button type="button" class="resilience-btn-secondary" onclick="downloadClinicalExport('csv')">Export CSV</button>
        <button type="button" class="resilience-btn-secondary" onclick="window.print()">Print</button>
      </div>
    `}async function De(e=A){A=[14,30,60].includes(Number(e))?Number(e):30,ce=!0,H="",ne();const i=b();try{const t=await B(`/api/v1/resilience/clinical-summary?days=${A}&tz=${encodeURIComponent(i)}`,{method:"GET",timeoutMs:1e4});t&&t.ok?re=await t.json():H="Could not load clinical summary."}catch{H="Offline \u2014 unable to load clinical summary."}finally{ce=!1,ne()}}function Ve(e){De(e)}function Je(e){O=e==="avg_stress"?"avg_stress":"hrv_overnight",ne()}function pe(e=A,i=!0){if(typeof switchTab=="function")switchTab("clinical-summary");else{document.querySelectorAll(".tab-panel").forEach(n=>n.classList.remove("active"));const t=document.getElementById("tab-clinical-summary");t&&t.classList.add("active")}if(i&&typeof history<"u"&&typeof history.pushState=="function"&&typeof window<"u"&&window.location&&window.location.pathname!=="/clinical-summary")try{history.pushState({view:"clinical-summary"},"","/clinical-summary")}catch{}return De(e)}function We(){if(typeof history<"u"&&typeof history.replaceState=="function"&&typeof window<"u"&&window.location&&window.location.pathname==="/clinical-summary")try{history.replaceState({},"","/")}catch{}typeof switchTab=="function"&&switchTab("today")}async function Xe(e){const i=e==="csv"?"csv":"pdf",t=b(),n=`/api/v1/resilience/clinical-summary/export?days=${A}&format=${i}&tz=${encodeURIComponent(t)}`;try{const s=await B(n,{method:"GET",timeoutMs:15e3});if(!s||!s.ok){typeof showToast=="function"&&showToast(`Export ${i.toUpperCase()} failed`);return}const o=await s.blob(),r=`pulse-clinical-summary-${G(new Date,t).dateStr}.${i}`,f=URL.createObjectURL(o),g=document.createElement("a");g.href=f,g.download=r,document.body.appendChild(g),g.click(),g.remove(),setTimeout(()=>URL.revokeObjectURL(f),2500)}catch{typeof showToast=="function"&&showToast("Offline \u2014 export unavailable")}}function Te(){L(),w(),ie(!0),je(),Y(),typeof window<"u"&&window.location&&window.location.pathname==="/clinical-summary"&&pe(A,!1)}typeof window<"u"&&(window.getBrowserTimeZone=b,window.getSmartDefaultCheckinDate=_e,window.selectResilienceCheckinDate=Qe,window.setResilienceMetric=Pe,window.setResilienceEpisodeToggle=Ue,window.updateResilienceShortNote=He,window.saveResilienceCheckin=Ge,window.renderResilienceCheckinCard=w,window.openQuickEpisodeSheet=Se,window.dismissQuickEpisodeSheet=Ce,window.submitQuickEpisodeSheet=ze,window.flushResilienceQueue=ie,window.enqueueResilienceCheckin=ee,window.getQueuedResilienceCheckins=ve,window.refreshWorkoutDeloadBanner=Y,window.renderWorkoutDeloadBanner=V,window.useResilienceDeload=Ke,window.overrideResilienceDeload=qe,window.openClinicalSummary=pe,window.closeClinicalSummary=We,window.setClinicalSummaryDays=Ve,window.setClinicalChartMetric=Je,window.downloadClinicalExport=Xe,window.buildClinicalSummaryChartSvg=Ee,window.renderClinicalSummaryView=ne,window._getResilienceDebugState=()=>({selectedDate:h,draftMetrics:{...v},draftNote:I,draftEpisodeToggle:D,cachedCheckinsByDate:{...E},deloadStatus:$,deloadAppliedToday:P,clinicalSummaryData:re}),window.addEventListener("online",()=>{ie(!0)}),window.addEventListener("popstate",()=>{window.location&&window.location.pathname==="/clinical-summary"&&pe(A,!1)}),typeof document<"u"&&(document.readyState==="loading"?document.addEventListener("DOMContentLoaded",Te):Te()))})();
