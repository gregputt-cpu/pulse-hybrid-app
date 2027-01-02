(function(){let l=[],S=!1,C=null,A=!1,y=!1,p=null,b=null,I=!1,E=!1;const k=[{label:"Assess today's workout",text:"Give me an assessment of today's workout based on the exercises and heart rate data."},{label:"Train or rest today?",text:"Should I train hard, go easy, or rest today based on my live vitals and autonomic status?"},{label:"Review my macros",text:"How are my calories and macros looking today, and what should I eat next?"},{label:"Missing resilience days?",text:"Which days are missing from my Resilience Gauge in the last week?"}];function u(t){return typeof escapeHtml=="function"?escapeHtml(t):String(t??"").replace(/[&<>"']/g,e=>({"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;","'":"&#39;"})[e])}function M(t){const n=u(String(t??"")).replace(/\*\*([^*]+)\*\*/g,"<strong>$1</strong>").split(/\r?\n/),a=[];for(let i=0;i<n.length;i++){const c=n[i];/^\s*-\s+/.test(c)?a.push(`<div class="coach-msg-bullet">\u2022 ${c.replace(/^\s*-\s+/,"")}</div>`):c.trim()===""?a.push('<div class="coach-msg-gap"></div>'):a.push(`<div>${c}</div>`)}return a.join("")}function v(t,e){return typeof authFetch=="function"?authFetch(t,e):fetch(t,e)}function h(t){typeof showToast=="function"&&showToast(t)}function x(){return typeof window>"u"?!1:!!((window.SpeechRecognition||window.webkitSpeechRecognition||null)&&window.isSecureContext!==!1)}function T(){const t=typeof document<"u"?document.getElementById("todayCoachChatSlot"):null;if(!t)return;if(E&&document.getElementById("coachChatMessages")){w();return}const e=k.map((a,i)=>`<button type="button" class="coach-quick-chip" onclick="sendCoachQuickPrompt(${i})">${u(a.label)}</button>`).join("");t.innerHTML=`
      <div class="card coach-chat-card" id="coachChatCard">
        <div class="coach-chat-header">
          <div class="coach-chat-title-wrap">
            <span class="coach-chat-dot"></span>
            <div>
              <div class="coach-chat-title">PULSE Performance Coach</div>
              <div class="coach-chat-sub">Live Garmin, Fuel, Resilience &amp; Autonomic context</div>
            </div>
          </div>
          <div class="coach-chat-header-actions">
            <span id="coachChatStatusPill" class="coach-status-pill">Checking\u2026</span>
            <button type="button" class="coach-clear-btn" onclick="clearCoachChatHistory()" title="Clear chat history">Clear</button>
          </div>
        </div>

        <div class="coach-quick-chips" id="coachQuickChips">${e}</div>

        <div class="coach-chat-thread" id="coachChatMessages" aria-live="polite"></div>

        <div id="coachPhotoPreviewBar" class="coach-photo-preview" style="display:none;"></div>

        <div class="coach-composer">
          <input type="file" id="coachChatPhotoInput" accept="image/*" style="display:none;" onchange="handleCoachChatPhotoSelect(event)">
          <button type="button" class="coach-tool-btn" id="btnCoachChatPhoto" onclick="document.getElementById('coachChatPhotoInput')?.click()" title="Attach photo (e.g. food label)" aria-label="Attach photo">\u{1F4F7}</button>
          <button type="button" class="coach-tool-btn" id="btnCoachChatVoice" onclick="toggleCoachChatVoice()" title="Voice dictation" aria-label="Voice dictation">\u{1F3A4}</button>
          <textarea id="coachChatInput" class="coach-chat-input" rows="1" maxlength="3000" placeholder="Ask about your workout, HR trace, macros, elbow\u2026"></textarea>
          <button type="button" class="coach-send-btn" id="btnCoachChatSend" onclick="sendCoachChatMessage()">Send</button>
        </div>
      </div>
    `;const o=document.getElementById("coachChatInput");o&&!o._coachBound&&(o._coachBound=!0,o.addEventListener("keydown",a=>{a.key==="Enter"&&!a.shiftKey&&!a.isComposing&&(a.preventDefault(),P())}),o.addEventListener("input",()=>{o.style.height="auto",o.style.height=`${Math.min(110,Math.max(38,o.scrollHeight||38))}px`}));const n=document.getElementById("btnCoachChatVoice");n&&!x()&&(n.disabled=!0,n.setAttribute("aria-disabled","true"),n.title="Voice dictation unavailable on this browser"),E=!0,w(),m()}function w(){const t=typeof document<"u"?document.getElementById("coachChatStatusPill"):null;t&&(S?(t.textContent="AI Ready",t.className="coach-status-pill is-ready",t.title=C?`Connected (${C})`:"Gemini AI ready"):(t.textContent="Add GEMINI_API_KEY",t.className="coach-status-pill is-pending",t.title="Set GEMINI_API_KEY in Railway Variables to enable live AI replies & photo analysis"))}function R(t,e){const n=(t&&t.applied_actions&&typeof t.applied_actions=="object"?t.applied_actions:{})[e.id]||null,a=!!n,i=u(e.title||e.action_type||"Apply Change"),c=u(e.summary||""),s=u(t.id),r=u(e.id);if(a){const d=n.summary?` \u2014 ${u(n.summary)}`:"";return`
        <div class="coach-action-card is-applied">
          <div class="coach-action-info">
            <div class="coach-action-title">${i}</div>
            <div class="coach-action-summary">\u2713 Applied${d}</div>
          </div>
          <span class="coach-action-badge">\u2713 Applied</span>
        </div>
      `}return`
      <div class="coach-action-card">
        <div class="coach-action-info">
          <div class="coach-action-title">${i}</div>
          <div class="coach-action-summary">${c}</div>
        </div>
        <button type="button" class="coach-action-apply-btn" data-msg-id="${s}" data-act-id="${r}" onclick="applyCoachChatAction('${s}', '${r}')">Apply</button>
      </div>
    `}function m(){const t=typeof document<"u"?document.getElementById("coachChatMessages"):null;if(!t)return;if(!l.length&&!y){t.innerHTML=`
        <div class="coach-empty-state">
          Ask about today's workout, HR recovery, fasting, elbow irritation, broken MyNetDiary labels, or missing Resilience Gauge days. Attach a photo or use the mic anytime.
        </div>
      `;return}const e=l.map(o=>{const n=o.role==="user",a=n?"coach-msg coach-msg-user":"coach-msg coach-msg-assistant",i=o.has_image?`<div class="coach-msg-photo-badge">\u{1F4F7} Photo attached${o.image_mime?` (${u(o.image_mime.replace("image/","").toUpperCase())})`:""}</div>`:"",c=!n&&Array.isArray(o.proposed_actions)&&o.proposed_actions.length?`<div class="coach-action-list">${o.proposed_actions.map(d=>R(o,d)).join("")}</div>`:"",s=o.created_at?String(o.created_at).slice(11,16):"",r=n?s?`You \u2022 ${s}`:"You":o.engine==="ai"?`Coach AI${s?` \u2022 ${s}`:""}`:`Live Snapshot${s?` \u2022 ${s}`:""}`;return`
        <div class="${a}">
          <div class="coach-msg-meta">${u(r)}</div>
          ${i}
          <div class="coach-msg-body">${M(o.content)}</div>
          ${c}
        </div>
      `});y&&e.push(`
        <div class="coach-msg coach-msg-assistant coach-msg-typing">
          <div class="coach-msg-meta">Coach</div>
          <div class="coach-msg-body">Analyzing live telemetry\u2026</div>
        </div>
      `),t.innerHTML=e.join("");try{t.scrollTop=t.scrollHeight}catch{}}function $(){const t=typeof document<"u"?document.getElementById("coachPhotoPreviewBar"):null;if(!t)return;if(!p){t.style.display="none",t.innerHTML="";return}const e=u(p.name||"Attached photo"),o=p.previewUrl?`<img src="${p.previewUrl}" alt="Preview" class="coach-photo-thumb">`:"<span>\u{1F4F7}</span>";t.style.display="flex",t.innerHTML=`
      ${o}
      <span class="coach-photo-name">${e}</span>
      <button type="button" class="coach-photo-remove" onclick="clearCoachChatPhoto()" aria-label="Remove photo">\u2715</button>
    `}function _(){p=null;const t=typeof document<"u"?document.getElementById("coachChatPhotoInput"):null;t&&(t.value=""),$()}function H(t){const e=t&&t.target&&t.target.files?t.target.files[0]:null;if(!e)return;if(!/^image\//i.test(String(e.type||""))){h("Please select an image file (JPEG, PNG, or WebP)."),_();return}const o=new FileReader;o.onload=function(){const n=String(o.result||"");if(typeof Image>"u"||typeof document>"u"||!document.createElement){p={base64:n.includes(",")?n.split(",")[1]:n,mime:e.type||"image/jpeg",previewUrl:n,name:e.name||"photo.jpg"},$();return}const a=new Image;a.onload=function(){try{let c=a.naturalWidth||a.width||800,s=a.naturalHeight||a.height||800;(c>1280||s>1280)&&(c>=s?(s=Math.round(s*1280/c),c=1280):(c=Math.round(c*1280/s),s=1280));const r=document.createElement("canvas");r.width=c,r.height=s,r.getContext("2d").drawImage(a,0,0,c,s);const f=r.toDataURL("image/jpeg",.82);p={base64:f.split(",")[1],mime:"image/jpeg",previewUrl:f,name:e.name||"photo.jpg"}}catch{p={base64:n.includes(",")?n.split(",")[1]:n,mime:e.type||"image/jpeg",previewUrl:n,name:e.name||"photo.jpg"}}$()},a.onerror=function(){h("Could not read that image."),_()},a.src=n},o.readAsDataURL(e)}function g(){if(I=!1,b){try{b.stop()}catch{}b=null}const t=typeof document<"u"?document.getElementById("btnCoachChatVoice"):null;t&&(t.classList.remove("is-listening"),t.setAttribute("aria-pressed","false"))}function D(){if(I){g();return}if(!x()){h("Voice dictation is not supported on this browser.");return}const t=window.SpeechRecognition||window.webkitSpeechRecognition,e=new t;e.lang="en-GB",e.interimResults=!1,e.maxAlternatives=1,b=e,I=!0;const o=document.getElementById("btnCoachChatVoice");o&&(o.classList.add("is-listening"),o.setAttribute("aria-pressed","true")),e.onresult=n=>{const a=n&&n.results&&n.results[0]&&n.results[0][0]?String(n.results[0][0].transcript||"").trim():"",i=document.getElementById("coachChatInput");i&&a&&(i.value=i.value?`${i.value.trim()} ${a}`:a,i.dispatchEvent(new Event("input")))},e.onerror=()=>{g()},e.onend=()=>{g()};try{e.start()}catch{g()}}async function B(t=!1){if(A&&!t)return l;try{const e=await v("/api/coach/chat/history?limit=40",{method:"GET"});if(!e||!e.ok)return l;const o=await e.json();S=!!o.ai_configured,C=o.model_id||null,l=Array.isArray(o.messages)?o.messages:[],A=!0,w(),m()}catch{}return l}async function P(t=null){if(y)return null;g();const e=typeof document<"u"?document.getElementById("coachChatInput"):null,n=String(t!==null?t:e?e.value:"").trim();if(!n)return h("Type or dictate a message first."),null;const a=p,i={message:n};a&&a.base64&&a.mime&&(i.image_base64=a.base64,i.image_mime=a.mime);const c=`temp_u_${Date.now()}`;l.push({id:c,created_at:new Date().toISOString(),role:"user",content:n,has_image:!!a,image_mime:a?a.mime:null,proposed_actions:[],applied_actions:{}}),y=!0,e&&t===null&&(e.value="",e.style.height="38px"),_();const s=typeof document<"u"?document.getElementById("btnCoachChatSend"):null;s&&(s.disabled=!0),m();try{const r=await v("/api/coach/chat/send",{method:"POST",headers:{"Content-Type":"application/json"},body:JSON.stringify(i),timeoutMs:45e3}),d=r?await r.json().catch(()=>({})):{};return!r||!r.ok?(l=l.filter(f=>f.id!==c),h(d.detail||"Could not reach Coach Chat."),null):(S=!!d.ai_configured,C=d.model_id||null,l=l.filter(f=>f.id!==c),d.user_message&&l.push(d.user_message),d.assistant_message&&l.push(d.assistant_message),A=!0,w(),d)}catch{return l=l.filter(d=>d.id!==c),h("Network error sending Coach message."),null}finally{y=!1,s&&(s.disabled=!1),m()}}function L(t){const e=k[Number(t)];return e?P(e.text):null}async function j(t,e){if(!t||!e)return null;const o=i=>typeof CSS<"u"&&CSS.escape?CSS.escape(i):String(i).replace(/["\\]/g,"\\$&"),n=`.coach-action-apply-btn[data-msg-id="${o(t)}"][data-act-id="${o(e)}"]`,a=typeof document<"u"&&document.querySelector?document.querySelector(n):null;a&&(a.disabled=!0,a.textContent="Applying\u2026");try{const i=await v("/api/coach/chat/apply-action",{method:"POST",headers:{"Content-Type":"application/json"},body:JSON.stringify({message_id:t,action_id:e})}),c=i?await i.json().catch(()=>({})):{};if(!i||!i.ok)return a&&(a.disabled=!1,a.textContent="Apply"),h(c.detail||"Could not apply action."),null;if(c.message&&c.message.id){const s=l.findIndex(r=>r.id===c.message.id);s>=0&&(l[s]=c.message)}if(m(),c.state&&typeof window<"u"){window.BAKED_LIVE_STATE=c.state;try{typeof applyLiveStateToDom=="function"&&applyLiveStateToDom(c.state),typeof renderMyNetDiaryEngine=="function"&&renderMyNetDiaryEngine(),typeof renderTodayTrainingRecommendations=="function"&&renderTodayTrainingRecommendations(),typeof fetchAnalyticsSummary=="function"&&fetchAnalyticsSummary(),typeof fetchResilienceData=="function"&&fetchResilienceData()}catch{}}return h(c.summary?`\u2713 ${c.summary}`:"\u2713 Change applied"),c}catch{return a&&(a.disabled=!1,a.textContent="Apply"),h("Network error applying action."),null}}async function U(){try{const t=await v("/api/coach/chat/clear",{method:"POST"});return!t||!t.ok?(h("Could not clear chat history."),!1):(l=[],m(),h("Coach chat cleared."),!0)}catch{return h("Network error clearing chat."),!1}}function V(){T(),B(!1)}typeof window<"u"&&(window.initCoachChatUi=V,window.loadCoachChatHistory=B,window.sendCoachChatMessage=P,window.applyCoachChatAction=j,window.clearCoachChatHistory=U,window.toggleCoachChatVoice=D,window.handleCoachChatPhotoSelect=H,window.clearCoachChatPhoto=_,window.sendCoachQuickPrompt=L)})();
