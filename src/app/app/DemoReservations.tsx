"use client";

import { useState } from "react";
import RideCard from "./RideCard";

function sampleDate(days: number) {
  const date = new Date();
  date.setDate(date.getDate() + days);
  return [date.getFullYear(), String(date.getMonth() + 1).padStart(2, "0"), String(date.getDate()).padStart(2, "0")].join("-");
}

function makeSample() {
  return {
    confirmation: "DEMO-1001",
    ride_date: sampleDate(7),
    ride_time: "10:00",
    pickup: "George Bush Intercontinental Airport, Houston, TX",
    dropoff: "Downtown Houston, TX",
    vehicle: "suv",
    driverName: "Sample Chauffeur",
    trip_status: "confirmed",
    flight_number: "DEMO",
  };
}

type ChatMessage = { role: "guest" | "chauffeur"; text: string };

export default function DemoReservations({ onExit }: { onExit: () => void }) {
  const [ride, setRide] = useState(makeSample);
  const [tab, setTab] = useState<"upcoming" | "past" | "profile">("upcoming");
  const [panel, setPanel] = useState<"ride" | "change" | "cancel" | "chat">("ride");
  const [newDate, setNewDate] = useState("");
  const [newTime, setNewTime] = useState("");
  const [notice, setNotice] = useState("");
  const [message, setMessage] = useState("");
  const [accepted, setAccepted] = useState(false);
  const [blocked, setBlocked] = useState(false);
  const [report, setReport] = useState<string | null>(null);
  const [reason, setReason] = useState("");
  const [sound, setSound] = useState(false);
  const [alerts, setAlerts] = useState(false);
  const [messages, setMessages] = useState<ChatMessage[]>([
    { role: "chauffeur", text: "Hello! This is a sample ride conversation. I will meet you at the pickup location." },
  ]);

  function sendMessage(e: React.FormEvent) {
    e.preventDefault();
    const body = message.trim();
    if (!body || !accepted || blocked) return;
    setMessages((prev) => [...prev, { role: "guest", text: body }, { role: "chauffeur", text: "Thanks! This is an automated demo reply; no driver was contacted." }]);
    setMessage("");
    setNotice("Sample message received in this demo.");
  }

  const field = "mt-1 w-full rounded-xl border border-white/10 bg-[#171717] px-4 py-3 text-white";

  return (
    <div className="px-4 pb-6 pt-5">
      <header className="flex items-center justify-between">
        <button type="button" onClick={onExit} className="text-sm text-[#d8b56b]">‹ Exit demo</button>
        <h1 className="text-lg font-semibold">Demo Reservations</h1>
      </header>
      <div className="mt-4 rounded-xl border border-[#d8b56b]/30 bg-[#1b160d] p-3 text-sm text-[#eed08a]">
        <strong>Demo mode</strong>
        <p className="mt-1 text-xs leading-relaxed text-zinc-300">This fictional customer account uses sample data only. Nothing is sent to dispatch, a chauffeur, a payment provider or a real customer. Use sample details only.</p>
      </div>
      <p className="mt-4 text-sm text-zinc-400">Signed in as sample guest</p>
      <div className="mt-3 grid grid-cols-3 gap-2 rounded-2xl border border-white/5 bg-[#141414] p-1">
        {([["upcoming", "Upcoming"], ["past", "Past rides"], ["profile", "Profile"]] as const).map(([value, label]) => (
          <button type="button" key={value} onClick={() => { setTab(value); setPanel("ride"); setNotice(""); }} className={"rounded-xl py-3 text-xs " + (tab === value ? "bg-[#d8b56b] font-medium text-black" : "text-zinc-300")}>{label}</button>
        ))}
      </div>
      {notice && <p role="status" className="mt-3 rounded-xl border border-emerald-500/20 bg-emerald-500/5 p-3 text-sm text-emerald-300">{notice}</p>}

      {tab === "profile" && (
        <section className="mt-4 space-y-3 rounded-2xl border border-white/10 bg-[#121212] p-4">
          <h2 className="font-semibold">Sample guest</h2>
          <p className="text-sm text-zinc-300">Fictional profile for app review</p>
          <p className="text-xs text-zinc-400">No personal information or account credentials are stored.</p>
          <h3 className="font-medium">Notification preferences (preview)</h3>
          <label className="flex gap-2 items-center text-sm"><input type="checkbox" checked={alerts} onChange={e=>setAlerts(e.target.checked)} /> Ride updates</label>
          <label className="flex gap-2 items-center text-sm"><input type="checkbox" checked={sound} onChange={e=>setSound(e.target.checked)} /> Message sound</label>
          <button type="button" className="w-full rounded-xl border border-[#d8b56b]/40 py-3 text-sm text-[#d8b56b]" disabled={!alerts} onClick={()=>{setNotice("Sample notification: Your chauffeur is on the way.");if(sound){try{const a=new AudioContext();const o=a.createOscillator();const g=a.createGain();o.frequency.value=587;g.gain.value=0.08;o.connect(g);g.connect(a.destination);o.start();o.stop(a.currentTime+0.18);o.onended=()=>{void a.close()};}catch{}}}}>Preview ride notification</button>
          <a href="/privacy" className="block text-sm text-[#d8b56b] underline">Privacy Policy</a>
          <a href="/delete-account" className="block text-sm text-[#d8b56b] underline">Delete account and data</a>
        </section>
      )}
      {tab === "past" && <RideCard b={{ ...makeSample(), confirmation: "DEMO-1000", ride_date: sampleDate(-10), trip_status: "completed" }} past demo onAgain={() => setNotice("Sample rebooking selected. No booking or payment was created. Exit demo to explore the real quote flow.")} />}

      {tab === "upcoming" && panel === "ride" && <RideCard b={ride} demo
        onChange={() => { setNewDate(ride.ride_date); setNewTime(ride.ride_time); setPanel("change"); }}
        onCancel={() => setPanel("cancel")}
        onDemoChat={() => setPanel("chat")}
      />}
      {tab === "upcoming" && panel === "change" && (
        <form className="mt-4 space-y-3 rounded-2xl border border-white/10 bg-[#121212] p-4" onSubmit={(e) => { e.preventDefault(); setRide((prev) => ({ ...prev, ride_date: newDate, ride_time: newTime })); setPanel("ride"); setNotice("Sample change saved locally. No real reservation was changed."); }}>
          <button type="button" onClick={() => setPanel("ride")} className="text-sm text-[#d8b56b]">← Back</button>
          <h2 className="font-semibold">Request change (demo)</h2>
          <label className="block text-xs text-zinc-400">Date<input required type="date" value={newDate} onChange={(e) => setNewDate(e.target.value)} className={field} /></label>
          <label className="block text-xs text-zinc-400">Time<input required type="time" value={newTime} onChange={(e) => setNewTime(e.target.value)} className={field} /></label>
          <button type="submit" className="w-full rounded-xl bg-[#d8b56b] py-3 font-semibold text-black">Save sample change</button>
        </form>
      )}
      {tab === "upcoming" && panel === "cancel" && (
        <section className="mt-4 rounded-2xl border border-white/10 bg-[#121212] p-4">
          <button type="button" onClick={() => setPanel("ride")} className="text-sm text-[#d8b56b]">← Back</button>
          <h2 className="mt-3 font-semibold">Cancel sample ride?</h2>
          <p className="mt-2 text-sm text-zinc-400">This will only change the fictional reservation shown here.</p>
          <button type="button" onClick={() => { setRide((prev) => ({ ...prev, trip_status: "cancelled" })); setPanel("ride"); setNotice("Sample ride cancelled. No dispatch request or refund was made."); }} className="mt-4 w-full rounded-xl border border-red-500/40 py-3 text-red-300">Cancel sample ride</button>
        </section>
      )}
      {tab === "upcoming" && panel === "chat" && (
        <section className="mt-4 rounded-2xl border border-white/10 bg-[#121212] p-4">
          <button type="button" onClick={() => { setPanel("ride"); setNotice(""); }} className="text-sm text-[#d8b56b]">← Back</button>
          <h2 className="mt-3 font-semibold">Chat with Chauffeur (demo)</h2>
          <p className="mt-1 text-xs text-zinc-400">Simulated messages and reports remain on this screen only. Live private messaging is currently limited to a designated pilot ride.</p>
          {!accepted && !blocked && <div className="mt-3 rounded-xl border border-white/10 p-3"><p className="text-xs text-zinc-300">Messaging is for ride coordination only. Harassment, threats, hateful content, spam and privacy violations are prohibited. <a href="/chat-rules" className="underline text-[#d8b56b]">Read the messaging rules.</a></p><button type="button" onClick={()=>setAccepted(true)} className="mt-2 rounded-lg bg-[#d8b56b] px-3 py-2 text-sm text-black">I agree to the messaging rules</button></div>}
          <div className="mt-3 flex flex-wrap gap-2"><button type="button" onClick={()=>{setReport("participant");setReason("");}} className="rounded-lg border border-white/20 p-2 text-xs">Report participant</button><button type="button" disabled={blocked} onClick={()=>{setBlocked(true);setNotice("Sample chauffeur blocked. New messages are disabled in the demo.");}} className="rounded-lg border border-white/20 p-2 text-xs">{blocked?"Participant blocked":"Block participant"}</button></div>
          {report && <form className="mt-3 space-y-2 rounded-xl border border-white/10 p-3" onSubmit={e=>{e.preventDefault();setReport(null);setNotice("Sample report received in the demo. No real user or dispatch staff was contacted.");}}><label className="block text-xs">Report reason<select required className={field} value={reason} onChange={e=>setReason(e.target.value)}><option value="">Choose a reason</option>{["Harassment or hate","Threats or unsafe conduct","Sexual content","Spam or scam","Privacy violation","Other concerns"].map(r=><option key={r}>{r}</option>)}</select></label><button type="submit" className="rounded-lg bg-[#d8b56b] px-3 py-2 text-black">Send sample report</button><button type="button" className="ml-2 text-sm text-zinc-300" onClick={()=>setReport(null)}>Cancel</button></form>}
          <div className="my-4 flex flex-col gap-3" aria-live="polite">
            {messages.map((item, i) => <div key={i} className={"max-w-[90%] rounded-xl px-3 py-2 text-sm " + (item.role === "guest" ? "self-end bg-[#d8b56b] text-black" : "self-start bg-[#292929] text-white")}>{item.text}{item.role==="chauffeur" && <button type="button" className="block mt-2 text-xs underline" onClick={()=>{setReport(String(i));setReason("");}}>Report message</button>}</div>)}
          </div>
          <form onSubmit={sendMessage} className="flex gap-2">
            <input aria-label="Sample chat message" disabled={!accepted||blocked} maxLength={300} value={message} onChange={(e) => setMessage(e.target.value)} placeholder="Type a sample message" className={field + " min-w-0 flex-1"} />
            <button type="submit" disabled={!message.trim()||!accepted||blocked} className="mt-1 rounded-xl bg-[#d8b56b] px-4 text-sm font-semibold text-black disabled:opacity-50">Send</button>
          </form>
          <button type="button" disabled={!accepted||blocked} onClick={()=>{setMessages(prev=>[...prev,{role:"guest",text:"Sample shared location: IAH terminal"}]);setNotice("Sample location shared locally. No actual GPS data was collected.");}} className="mt-2 text-sm text-[#d8b56b] disabled:opacity-50">Share sample location</button>
        </section>
      )}
      <button type="button" onClick={() => { setRide(makeSample()); setPanel("ride"); setTab("upcoming"); setMessages([{ role: "chauffeur", text: "Hello! This is a sample ride conversation. I will meet you at the pickup location." }]); setMessage(""); setNotice(""); setAccepted(false); setBlocked(false); setReport(null);setReason("");setAlerts(false);setSound(false); }} className="mt-5 w-full rounded-xl border border-white/10 py-3 text-sm text-zinc-400">Reset demo</button>
    </div>
  );
}
