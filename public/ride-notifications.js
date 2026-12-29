(() => {
  "use strict";
  if (window.JLRideNotifications) return;
  const signedRoles = new Set(["customer","driver","dispatcher"]);
  let audio, lastSound=0, role="", rooms={}, first=true, busy=false, setting=false, key="", subscribed=false, registration=null, registrationTask=null, eligible=false, error="";
  let muted=false;try{muted=localStorage.getItem("jl-sound-muted")==="true";}catch{}
  const ios=/iPad|iPhone|iPod/.test(navigator.userAgent)||(navigator.platform==="MacIntel"&&navigator.maxTouchPoints>1);
  const installed=()=>matchMedia("(display-mode: standalone)").matches||navigator.standalone===true;
  const pushSupported=()=>("serviceWorker" in navigator)&&("PushManager" in window)&&("Notification" in window)&&(!ios||installed());
  const unlock=()=>{
    try {
      if(muted)return;
      if (!audio) {const Audio=window.AudioContext||window.webkitAudioContext;if(Audio)audio=new Audio();}
      if(audio?.state==="suspended")audio.resume().then(updateDOM).catch(()=>{});
    }catch{}
  };
  document.addEventListener("pointerdown", e=>{if(!e.target.closest?.("[data-jl-sound-button]"))unlock();},{passive:true});
  document.addEventListener("keydown",e=>{if(!e.target.closest?.("[data-jl-sound-button]"))unlock();});
  function playSound(){
    if(muted||document.hidden||!audio||audio.state!=="running"||Date.now()-lastSound<1000)return;
    lastSound=Date.now();
    try{
      const t=audio.currentTime;
      for(const [i,hz] of [880,1175].entries()){
        const osc=audio.createOscillator(), gain=audio.createGain(), start=t+i*.095;
        osc.type="sine";osc.frequency.value=hz;
        gain.gain.setValueAtTime(.001,start);gain.gain.exponentialRampToValueAtTime(.16,start+.014);gain.gain.exponentialRampToValueAtTime(.001,start+.135);
        osc.connect(gain);gain.connect(audio.destination);osc.start(start);osc.stop(start+.14);
      }
    }catch{}
  }
  window.JLRideNotifications={playSound,unlock};
  function currentRole(){
    const element=[...document.querySelectorAll("[data-jl-role]")].find(el=>el.getClientRects().length&&signedRoles.has(el.dataset.jlRole));
    return element?.dataset.jlRole||"";
  }
  function activeRoom(){return document.querySelector("[data-jl-open-room]")?.dataset.jlOpenRoom||"";}
  function register(){
    if(!pushSupported())return Promise.resolve(null);
    if(!registrationTask)registrationTask=navigator.serviceWorker.register("/ride-push-sw.js",{scope:"/"}).then(()=>navigator.serviceWorker.ready).then(r=>(registration=r)).catch(()=>{registrationTask=null;return null;});
    return registrationTask;
  }
  function appBadge(count){
    if(!("Notification" in window)||Notification.permission!=="granted")return;
    try{
      const p=count?navigator.setAppBadge?.(count):navigator.clearAppBadge?.();
      p?.catch(()=>{});
    }catch{}
  }
  function setText(el,value){if(el&&el.textContent!==value)el.textContent=value;}
  function updateDOM(){
    const sum=Object.values(rooms).reduce((a,b)=>a+b,0);
    for(const el of document.querySelectorAll("[data-jl-room]")){
      const count=el.dataset.jlRoom==="*" ? sum : (rooms[el.dataset.jlRoom]||0);
      if(count)el.setAttribute("data-jl-count",count>=99?"99+":String(count));
      else el.removeAttribute("data-jl-count");
    }
    for(const box of document.querySelectorAll("[data-jl-notification-controls]")){
      box.hidden=!role||!eligible;
      const btn=box.querySelector("[data-jl-enable]"), status=box.querySelector("[data-jl-notification-status]");
      if(!btn)continue;
      const supported=pushSupported();
      btn.disabled=setting||!supported||(!subscribed&&(!key||!registration))||Notification.permission==="denied";
      setText(btn,subscribed?"Disable notifications":"Enable notifications");
      const message=error||(ios&&!installed()?"On iPhone, add this app to your Home Screen to enable notifications.":!supported?"This browser supports in-app sound and unread badges, but not background push.":!key?"Background notifications are not configured yet.":Notification.permission==="denied"?"Notifications are blocked in your device settings.":subscribed?"Notifications enabled on this device.":"Get new-message alerts even when the app is closed.");
      setText(status,message);
    }
    for(const btn of document.querySelectorAll("[data-jl-sound-button]")){
      setText(btn,muted?"Sound off":audio?.state==="running"?"Sound on":"Enable sound");
      btn.setAttribute("aria-pressed",String(!muted&&audio?.state==="running"));
    }
    appBadge(sum);
  }
  async function api(body,identity=role){
    const response=await fetch("/api/ride-notifications",{method:"POST",cache:"no-store",credentials:"same-origin",headers:{"Content-Type":"application/json"},body:JSON.stringify({role:identity,...body})});
    const data=await response.json().catch(()=>({}));
    if(!response.ok){const err=new Error(data.error||"Notifications temporarily unavailable");err.status=response.status;throw err;}
    return data;
  }
  function reset(next){role=next;rooms={};first=true;key="";eligible=false;subscribed=false;error="";updateDOM();}
  async function poll(){
    const next=currentRole();
    if(next!==role)reset(next);
    if(!role||busy||setting||document.hidden)return;
    busy=true;const identity=role;
    try{
      if(pushSupported()&&!registration)register();
      const sub=registration?await registration.pushManager.getSubscription():null;
      const data=await api({op:"status",endpoint:sub?.endpoint||""},identity);
      if(currentRole()!==identity||role!==identity)return;
      let nextRooms=data.rooms||{};
      const opened=activeRoom();
      if(!first&&Object.keys(nextRooms).some(k=>k!==opened&&(nextRooms[k]||0)>(rooms[k]||0)))playSound();
      first=false;rooms=nextRooms;key=data.publicKey||"";subscribed=!!data.subscribed;eligible=!!data.enabled;error="";
      updateDOM();
    }catch(e){
      if(e.status===401)reset("");
    }finally{busy=false;}
  }
  function urlKey(base64){const pad="=".repeat((4-base64.length%4)%4);return Uint8Array.from(atob((base64+pad).replace(/-/g,"+").replace(/_/g,"/")),c=>c.charCodeAt(0));}
  document.addEventListener("click",async e=>{
    const sound=e.target.closest?.("[data-jl-sound-button]");
    if(sound){
      muted=!muted&&audio?.state==="running"&&sound.getAttribute("aria-pressed")==="true";
      try{localStorage.setItem("jl-sound-muted",String(muted));}catch{}
      if(!muted)unlock();
      updateDOM();return;
    }
    const btn=e.target.closest?.("[data-jl-enable]");
    if(!btn||btn.disabled||!role||setting)return;
    unlock();setting=true;error="";updateDOM();const identity=role;
    try{
      if(subscribed){
        const sub=await registration.pushManager.getSubscription();
        if(sub)await api({op:"unsubscribe",endpoint:sub.endpoint},identity);
        subscribed=false;error="Notifications disabled on this device.";
      }else{
        // Request permission directly from the user's button gesture.
        const permission=await Notification.requestPermission();
        if(permission!=="granted")throw new Error("Notification permission was not granted.");
        const reg=registration||await register();
        if(!reg)throw new Error("Could not register this browser.");
        let sub=await reg.pushManager.getSubscription();
        if(!sub)sub=await reg.pushManager.subscribe({userVisibleOnly:true,applicationServerKey:urlKey(key)});
        if(currentRole()!==identity)throw new Error("Sign in again to enable notifications.");
        await api({op:"subscribe",subscription:sub.toJSON()},identity);
        subscribed=true;
      }
    }catch(e){error=e.message||"Could not change notifications.";}
    finally{setting=false;updateDOM();}
  });
  let domQueued=false;
  const observer=new MutationObserver(()=>{
    if(domQueued)return;domQueued=true;requestAnimationFrame(()=>{domQueued=false;const next=currentRole();if(next!==role){reset(next);poll();}else updateDOM();});
  });
  observer.observe(document.documentElement,{childList:true,subtree:true});
  document.addEventListener("visibilitychange",()=>{if(!document.hidden)poll();});
  window.addEventListener("pageshow",poll);
  poll();setInterval(poll,5000);
})();
