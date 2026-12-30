(() => {
  "use strict";
  const $ = id => document.getElementById(id);
  const params = new URLSearchParams(location.hash.slice(1));
  const token = params.get("guest") || "";
  const role = token ? "guest" : params.get("role") || "";
  const channel = params.get("channel") === "dispatch" ? "dispatch" : "guest";
  const booking = params.get("booking") || "";
  const ctx = { role, channel, booking, token };
  const back = { customer: "/app", driver: "/driver.html", dispatcher: "/dispatch" };
  if (role === "guest") $("back").hidden = true;
  else $("back").href = back[role] || "/app";
  let ready = false, active = false, sending = false, terminal = false, fingerprint = "", retry = null, verifying = false, verificationBusy = false;
  const timeline = $("timeline"), message = $("message"), notice = $("notice");
  const setControls = () => {
    message.disabled = !ready || sending;
    $("location").disabled = !ready || sending;
    $("send").disabled = !ready || sending || !message.value.trim();
  };
  async function api(op, extra = {}) {
    const r = await fetch("/api/ride-chat", { method: "POST", headers: {"Content-Type":"application/json"},
      credentials:"same-origin", cache:"no-store", body:JSON.stringify({...ctx,op,...extra}) });
    const d = await r.json().catch(() => ({}));
    if (!r.ok) {
      const e = new Error(d.error || "Could not reach ride messaging.");
      e.status = r.status; throw e;
    }
    return d;
  }
  let seenMessages=null, safetyBusy=false, reportMessageId="", latestSafety=null;
  function draw(data) {
    const received=new Set(data.messages.map(m=>m.id));
    if(seenMessages&&data.messages.some(m=>m.sender!==data.viewer&&!seenMessages.has(m.id))) window.JLRideNotifications?.playSound();
    seenMessages=received;
    if(role!=="guest"&&!data.closed){
      document.querySelector(".shell").dataset.jlRole=role;
      document.querySelector(".shell").dataset.jlOpenRoom=booking+":"+channel;
    }else if(data.closed){
      delete document.querySelector(".shell").dataset.jlRole;
      delete document.querySelector(".shell").dataset.jlOpenRoom;
    }

    $("person").textContent = data.otherName;
    $("avatar").textContent = data.otherName.trim().slice(0,2).toUpperCase() || "JL";
    $("trip").textContent = "Ride " + data.confirmation;
    $("status").textContent = data.closed ? "Closed" : String(data.tripStatus || "Assigned").replace(/_/g, " ");
    latestSafety=data;
    $("safety").hidden=false;
    $("review-chat").hidden=!data.review;
    $("test-driver-reply").disabled=!data.review||!!data.closed||!!data.blocked||!data.termsAccepted||safetyBusy;
    if(data.review)$("back").href="/app";
    $("chat-consent").hidden=!!data.termsAccepted || !!data.closed || !!data.blocked;
    $("block-user").disabled=!!data.blocked || safetyBusy;
    $("block-user").textContent=data.blocked ? "Participant blocked" : "Block participant";
    ready = !data.closed && !data.blocked && !!data.termsAccepted;
    notice.textContent = data.blocked ? "This participant is blocked. New messages cannot be sent. Contact dispatch if you need ride assistance." : data.closed ? "This trip is complete. Your messages are read-only." : !data.termsAccepted ? "Accept the messaging rules before sending a message." : "";
    setControls();
    const next = JSON.stringify(data.messages);
    if (next === fingerprint) return;
    fingerprint = next;
    const nearBottom = timeline.scrollHeight - timeline.scrollTop - timeline.clientHeight < 100;
    const hadChildren = timeline.children.length > 0;
    timeline.replaceChildren();
    if (!data.messages.length) {
      const empty = document.createElement("p"); empty.className = "empty";
      empty.textContent = "No messages yet. Say hello to coordinate your pickup.";
      timeline.append(empty); return;
    }
    for (const m of data.messages) {
      const mine = m.sender === data.viewer;
      const line = document.createElement("div"); line.className = "line" + (mine ? " mine" : "");
      const bubble = document.createElement("div"); bubble.className = "bubble";
      if (m.kind === "location") {
        const a = document.createElement("a");
        a.textContent = "📍 View shared location";
        a.href = "https://www.google.com/maps/search/?api=1&query=" + encodeURIComponent(m.lat + "," + m.lng);
        a.target="_blank"; a.rel="noopener noreferrer"; bubble.append(a);
      } else bubble.textContent = m.body;
      const stamp = document.createElement("div"); stamp.className = "stamp";
      const dt = new Date(m.created_at);
      stamp.textContent = dt.toLocaleDateString([], {month:"short",day:"numeric"}) + " · " +
        dt.toLocaleTimeString([], {hour:"numeric",minute:"2-digit"}) +
        (mine ? (m.read_at ? " · Read" : " · Sent") : "");
      line.append(bubble, stamp); if (!mine) { const report=document.createElement("button"); report.className="report-message"; report.type="button"; report.textContent="Report message"; report.addEventListener("click",()=>openReport(m.id)); line.append(report); } timeline.append(line);
    }
    if (nearBottom || !hadChildren || sending) timeline.scrollTop = timeline.scrollHeight;
  }
  async function refresh() {
    if (active || terminal || document.hidden || sending || verifying) return;
    active = true;
    try { draw(await api("list")); }
    catch (e) {
      ready = false; setControls(); notice.textContent = e.message;
      if (e.status === 428 && role === "guest") {
        verifying = true; $("verify").hidden = false;
        $("verify-copy").textContent = "Choose text or email. A six-digit code will go to the contact already on your reservation.";
        $("request-code").hidden = false;
        timeline.replaceChildren(); fingerprint = "";
        $("status").textContent = "Verify";
        return;
      }
      $("status").textContent = "Offline";
      if (e.status === 401 || e.status === 403 || e.status === 400 || e.status === 503) terminal = true;
    } finally { active = false; }
  }
  async function send(payload) {
    if (!ready || sending) return false;
    sending = true; setControls(); notice.textContent = "Sending…";
    const key = JSON.stringify(payload);
    if (!retry || retry.key !== key) retry = {key, nonce:crypto.randomUUID()};
    try {
      await api("send", {...payload,nonce:retry.nonce});
      retry = null; notice.textContent = ""; return true;
    } catch (e) { notice.textContent = e.message; if (e.status === 428) { ready = false; } return false; }
    finally { sending = false; setControls(); }
  }
  function verificationControls(busy) {
    verificationBusy = busy;
    $("request-code").disabled = busy;
    $("request-email").disabled = busy;
    $("check-code").disabled = busy;
    $("code").disabled = busy;
  }
  async function finishVerification() {
    verifying = false; $("verify").hidden = true;
    $("code").value = ""; notice.textContent = "";
    await refresh();
  }
  async function requestVerification(delivery) {
    if (!verifying || verificationBusy) return;
    verificationControls(true);
    try {
      const data = await api("send_code",{delivery});
      if (data.verified) { await finishVerification(); return; }
      $("verify-form").hidden = false;
      $("request-code").textContent = "Text another code";
      $("request-email").textContent = "Email another code";
      notice.textContent = data.delivery === "email" ? "Email requested. Check your inbox and spam folder. Enter the latest code within 10 minutes." : "Text requested. Delivery may take a moment. If it doesn’t arrive, wait one minute and try email. Enter the latest code within 10 minutes.";
    } catch (e) { notice.textContent = e.message; }
    finally { verificationControls(false); }
  }
  $("request-code").addEventListener("click", () => requestVerification("sms"));
  $("request-email").addEventListener("click", () => requestVerification("email"));
  $("verify-form").addEventListener("submit", async e => {
    e.preventDefault();
    const code = $("code").value.trim();
    if (!verifying || verificationBusy || !/^\d{6}$/.test(code)) return;
    verificationControls(true);
    try { await api("verify_code",{code}); await finishVerification(); }
    catch(e) { notice.textContent = e.message; }
    finally { verificationControls(false); }
  });
  function openReport(id="") {
    reportMessageId=id;
    $("report-form").hidden=false;
    $("report-reason").value="";
    $("safety-result").textContent=id ? "Report this message to dispatch." : "Report this participant to dispatch.";
    $("report-reason").focus();
  }
  async function safetyAction(op, extra) {
    if(safetyBusy || !latestSafety) return false;
    safetyBusy=true;
    try { await api(op,extra); return true; }
    catch(e) { $("safety-result").textContent=e.message; return false; }
    finally {safetyBusy=false;}
  }
  $("test-driver-reply").addEventListener("click",async()=>{
    if(!latestSafety?.review||safetyBusy)return;
    safetyBusy=true;
    try{const r=await api("test_driver_reply");$("safety-result").textContent=r.pushDelivered?"Test reply saved and push accepted by the notification provider.":"Test reply saved. Enable device notifications to receive background alerts.";}
    catch(e){$("safety-result").textContent=e.message;}
    finally{safetyBusy=false;await refresh();}
  });
  $("accept-rules").addEventListener("click",async()=>{
    if(await safetyAction("accept_terms")) {
      $("safety-result").textContent="Messaging rules accepted.";
      await refresh();
    }
  });
  $("block-user").addEventListener("click",async()=>{
    if(!confirm("Block this participant? New messages between you will stop. You can still contact dispatch by phone."))return;
    if(await safetyAction("block")) {
      ready=false; setControls(); $("safety-result").textContent="Participant blocked. Contact Jean Limo to review the block.";
      await refresh();
    }
  });
  $("report-user").addEventListener("click",()=>openReport());
  $("report-cancel").addEventListener("click",()=>{$("report-form").hidden=true;$("safety-result").textContent="";});
  $("report-form").addEventListener("submit",async e=>{
    e.preventDefault();
    if(await safetyAction("report",{reason:$("report-reason").value,messageId:reportMessageId})){
      $("report-form").hidden=true;$("safety-result").textContent=latestSafety?.review?"Test report saved on the server only. No real dispatch staff was contacted.":"Report received. Jean Limo dispatch can review it. You can also block the participant.";
    }
  });
  $("composer").addEventListener("submit", async e => {
    e.preventDefault(); const text=message.value.trim();
    if (!text) return;
    if (await send({kind:"text",text})) { message.value=""; setControls(); await refresh(); timeline.scrollTop=timeline.scrollHeight; }
  });
  message.addEventListener("input",setControls);
  $("location").addEventListener("click", () => {
    if(latestSafety?.review){if(ready&&confirm("Share the fictional test chauffeur location, not your actual GPS?"))send({kind:"location",lat:29.9844,lng:-95.3414}).then(refresh);return;}
    if (!ready || !navigator.geolocation || !confirm("Share your current location with this ride's other participant?")) return;
    navigator.geolocation.getCurrentPosition(async p => {
      if (await send({kind:"location",lat:p.coords.latitude,lng:p.coords.longitude})) await refresh();
    }, () => { notice.textContent="Unable to access your location."; }, {enableHighAccuracy:true,timeout:12000,maximumAge:0});
  });
  document.addEventListener("visibilitychange", () => { if (!document.hidden) refresh(); });
  setControls(); refresh();
  setInterval(refresh,4000);
})();
