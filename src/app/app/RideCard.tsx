"use client";

import LiveMap from "./LiveMap";

function prettyDate(d?: string) {
  if (!d) return "";
  const m = String(d).match(/^(\d{4})-(\d{2})-(\d{2})/);
  if (!m) return d;
  const dt = new Date(`${m[1]}-${m[2]}-${m[3]}T12:00:00`);
  if (Number.isNaN(dt.getTime())) return d;
  const days = ["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"];
  return `${days[dt.getDay()]} ${m[2]}/${m[3]}/${m[1]}`;
}
function prettyTime(t?: string) {
  if (!t) return "";
  const [h, m] = t.split(":").map(Number);
  if (Number.isNaN(h)) return t;
  const am = h < 12 ? "AM" : "PM";
  const h12 = h % 12 === 0 ? 12 : h % 12;
  return `${h12}:${String(m || 0).padStart(2, "0")} ${am}`;
}
function shortAddr(a?: string) {
  return String(a || "").split(",")[0];
}
function vehicleImg(v?: string) {
  const id = String(v || "sedan").toLowerCase();
  if (id.includes("suv")) return "/fleet/suv.jpg";
  if (id.includes("sprint")) return "/fleet/sprinter.jpg";
  return "/fleet/sedan.jpg";
}
function vehicleLabel(v?: string) {
  const id = String(v || "sedan").toLowerCase();
  if (id.includes("suv")) return "SUV";
  if (id.includes("sprint")) return "Sprinter Van";
  return "Business Sedan";
}
function sms(phone?: string) {
  const d = String(phone || "").replace(/\D/g, "");
  const n = d.length === 10 ? "1" + d : d;
  return n ? `sms:+${n}` : "sms:+12819170085";
}

export default function RideCard({
  b,
  past,
  onChange,
  onCancel,
  onAgain,
  demo = false,
  onDemoChat,
}: {
  b: any;
  past?: boolean;
  onChange?: () => void;
  onCancel?: () => void;
  onAgain?: () => void;
  demo?: boolean;
  onDemoChat?: () => void;
}) {
  const dateLabel = prettyDate(b.ride_date);
  const status = String(b.trip_status || b.status || "confirmed").replaceAll("_", " ");
  const chauffeur = String(b.driverName || "").trim();
  const photo = String(b.driverPhoto || "").trim();
  const initial = (chauffeur || "J").charAt(0).toUpperCase();
  const chatEnabled = b.chatEnabled === true && !!b.assigned_driver_id;
  const live = ["on_the_way", "on_location", "onboard"].includes(String(b.trip_status || ""));

  const avatar = photo ? (
    <img src={photo} alt="" className="h-11 w-11 shrink-0 rounded-full object-cover" />
  ) : (
    <div className="flex h-11 w-11 shrink-0 items-center justify-center rounded-full bg-[#2a2418] text-[#e8d3b0]">{initial}</div>
  );

  if (past) {
    return (
      <div className="mt-3 rounded-2xl border border-white/10 bg-[#141414] p-4">
        <div className="flex gap-3">
          <div className="flex-1">
            <div className="text-sm font-medium text-[#d8b56b]">{dateLabel}</div>
            <div className="mt-1 text-sm font-medium">
              {shortAddr(b.pickup)} → {shortAddr(b.dropoff)}
            </div>
            <div className="mt-1 text-xs text-zinc-400">
              {prettyTime(b.ride_time)} · {vehicleLabel(b.vehicle)}
              {chauffeur ? ` · ${chauffeur}` : ""}
            </div>
            {onAgain && (
              <button onClick={onAgain} className="mt-3 w-full rounded-xl border border-[#d8b56b]/50 py-2 text-sm text-[#e8d3b0]">
                Book Again
              </button>
            )}
          </div>
        </div>
      </div>
    );
  }

  return (
    <div className="mt-3 rounded-[22px] border border-white/10 bg-[#121212] p-4">
      <div className="flex items-center justify-between">
        <div className="text-sm font-medium">Upcoming Ride</div>
        <span className={`rounded-full px-2 py-1 text-[10px] tracking-widest ${live ? "bg-[#1a3d32] text-[#7DCFB6]" : "bg-[#1a3d32] text-[#7DCFB6]"}`}>
          {status.toUpperCase()}
        </span>
      </div>
      <div className="mt-3 text-sm font-medium text-[#d8b56b]">{dateLabel} · {prettyTime(b.ride_time)}</div>
      <div className="mt-4 flex gap-4">
        <div className="relative flex-1 pl-3">
          <div className="absolute bottom-2 left-0 top-2 w-px bg-white/20" />
          <div className="absolute left-[-3px] top-1 h-2 w-2 rounded-full border border-[#d8b56b]" />
          <div className="absolute bottom-1 left-[-3px] h-2 w-2 rounded-full border border-[#d8b56b]" />
          <div className="text-sm">{shortAddr(b.pickup) || "Pickup"}</div>
          <div className="mt-4 text-sm">{shortAddr(b.dropoff) || "Dropoff"}</div>
        </div>
      </div>

      {demo ? <p className="mt-4 rounded-xl border border-white/10 bg-[#0d0d0d] p-3 text-xs text-zinc-400">Sample chauffeur status. Live GPS is not connected in demo mode.</p> : <LiveMap confirmation={b.confirmation} tripStatus={b.trip_status} />}

      <div className="mt-4 flex items-center justify-between gap-3 rounded-2xl bg-[#0d0d0d] p-3">
        <div className="flex min-w-0 items-center gap-3">
          {avatar}
          <div className="min-w-0">
            <div className="text-[11px] text-zinc-500">Your Chauffeur</div>
            <div className="truncate font-medium">{chauffeur || "Assigned at dispatch"}</div>
          </div>
        </div>
        <div className="shrink-0 text-right">
          <img src={vehicleImg(b.vehicle)} alt="" className="h-10 w-16 rounded-lg object-cover" />
          <div className="mt-1 text-[10px] text-zinc-400">{vehicleLabel(b.vehicle)}</div>
        </div>
      </div>

      <div className="mt-3 grid grid-cols-2 gap-2">
        <button onClick={onChange} className="rounded-xl border border-[#d8b56b]/40 py-3 text-sm">
          Request Change
        </button>
        {demo ? (
          <button type="button" onClick={onDemoChat} className="rounded-xl bg-gradient-to-r from-[#e3c17a] to-[#bc8d3d] py-3 text-center text-sm font-semibold text-black">Chat with Chauffeur</button>
        ) : (
          <a
            data-jl-room={chatEnabled ? `${b.id}:guest` : undefined}
            href={chatEnabled ? `/ride-chat.html#role=customer&booking=${encodeURIComponent(b.id)}` : sms(b.driverPhone)}
            className="rounded-xl bg-gradient-to-r from-[#e3c17a] to-[#bc8d3d] py-3 text-center text-sm font-semibold text-black"
          >
            {chatEnabled ? "Chat with Chauffeur" : b.driverPhone ? "Message Driver" : "Message Dispatch"}
          </a>
        )}
      </div>

      <div className="mt-4 space-y-2 text-sm text-zinc-300">
        <div className="flex justify-between">
          <span className="text-zinc-500">Flight</span>
          <span>{b.flight_number || "—"}</span>
        </div>
        <div className="flex justify-between">
          <span className="text-zinc-500">Confirmation</span>
          <span>{b.confirmation}</span>
        </div>
        <button onClick={onCancel} className="w-full pt-2 text-left text-xs text-red-300">
          Cancel ride
        </button>
      </div>
    </div>
  );
}
