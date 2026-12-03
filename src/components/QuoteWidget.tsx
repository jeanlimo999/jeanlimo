"use client";

import { useEffect, useRef, useState } from "react";
import { Vehicle, calculateOneWay, calculateHourly, rateCityFromAddress, cityLabel, RateCity } from "@/lib/pricing";
import AddressInput from "./AddressInput";

type TripType = "oneway" | "hourly";
const inp = "w-full min-w-0 bg-zinc-800 border border-zinc-700 rounded-lg px-3 py-2.5 text-sm focus:outline-none focus:border-yellow-500";
const lab = "block text-[11px] text-zinc-400 mb-1 uppercase tracking-wider";
const VEHICLES: { id: Vehicle; name: string; seats: string }[] = [
  { id: "sedan", name: "Business Sedan", seats: "1–3 passengers" },
  { id: "suv", name: "Business SUV", seats: "4–6 passengers" },
  { id: "sprinter", name: "Sprinter Van", seats: "7–14 passengers" },
];


function shortStreet(addr: string): string {
  if (!addr.trim()) return "";
  // First part before comma (number + street name)
  return addr.split(",")[0].trim();
}

function todayISO() {
  const d = new Date();
  const y = d.getFullYear();
  const m = String(d.getMonth() + 1).padStart(2, "0");
  const day = String(d.getDate()).padStart(2, "0");
  return `${y}-${m}-${day}`;
}


function TimePicker({ value, onChange, className = "" }: { value: string; onChange: (v: string) => void; className?: string }) {
  const parse = (v: string) => {
    if (!v || !v.includes(":")) return { h12: "", min: "", ampm: "AM" };
    const [h24s, mins] = v.split(":");
    let h24 = parseInt(h24s, 10);
    const ampm = h24 >= 12 ? "PM" : "AM";
    let h12 = h24 % 12 || 12;
    return { h12: String(h12), min: mins.padStart(2, "0"), ampm };
  };

  const { h12, min, ampm } = parse(value);

  const update = (newH12: string, newMin: string, newAmpm: string) => {
    if (!newH12 || !newMin) {
      onChange("");
      return;
    }
    let h = parseInt(newH12, 10);
    if (newAmpm === "PM" && h !== 12) h += 12;
    if (newAmpm === "AM" && h === 12) h = 0;
    onChange(`${String(h).padStart(2, "0")}:${newMin}`);
  };

  const hours = ["12","1","2","3","4","5","6","7","8","9","10","11"];
  const minutes = ["00","05","10","15","20","25","30","35","40","45","50","55"];

  return (
    <div className={`flex gap-1.5 items-center ${className}`}>
      <select value={h12} onChange={(e) => update(e.target.value, min || "00", ampm)} className="flex-1 min-w-0 bg-zinc-800 border border-zinc-700 rounded-lg px-2 py-2.5 text-base h-[42px] focus:outline-none focus:border-yellow-500" required>
        <option value="">Hr</option>
        {hours.map((h) => <option key={h} value={h}>{h}</option>)}
      </select>
      <span className="text-zinc-300 text-lg font-medium">:</span>
      <select value={min} onChange={(e) => update(h12 || "12", e.target.value, ampm)} className="flex-1 min-w-0 bg-zinc-800 border border-zinc-700 rounded-lg px-2 py-2.5 text-base h-[42px] focus:outline-none focus:border-yellow-500" required>
        <option value="">Min</option>
        {minutes.map((m) => <option key={m} value={m}>{m}</option>)}
      </select>
      <select value={ampm} onChange={(e) => update(h12 || "12", min || "00", e.target.value)} className="w-20 bg-zinc-800 border border-zinc-700 rounded-lg px-2 py-2.5 text-base h-[42px] focus:outline-none focus:border-yellow-500">
        <option value="AM">AM</option>
        <option value="PM">PM</option>
      </select>
    </div>
  );
}

function isFutureDateTime(dateStr: string, timeStr: string, bufferMinutes = 30) {
  if (!dateStr || !timeStr) return false;
  const [hh, mm] = timeStr.split(":").map(Number);
  const dt = new Date(`${dateStr}T${String(hh).padStart(2, "0")}:${String(mm).padStart(2, "0")}:00`);
  const minAllowed = new Date(Date.now() + bufferMinutes * 60 * 1000);
  return dt.getTime() >= minAllowed.getTime();
}

export default function QuoteWidget() {
  const [tripType, setTripType] = useState<TripType>("oneway");
  const [vehicle, setVehicle] = useState<Vehicle>("sedan");
  const [hours, setHours] = useState("2");
  const [date, setDate] = useState("");
  const [time, setTime] = useState("");
  const [wantReturn, setWantReturn] = useState(false);
  const [returnDate, setReturnDate] = useState("");
  const [returnTime, setReturnTime] = useState("");
  const [flightNumber, setFlightNumber] = useState("");
  const [returnFlightNumber, setReturnFlightNumber] = useState("");
  const [pickup, setPickup] = useState("");
  const [dropoff, setDropoff] = useState("");
  const [returnPickup, setReturnPickup] = useState("");
  const [returnDropoff, setReturnDropoff] = useState("");
  const [miles, setMiles] = useState<number | null>(null);
  const [returnMiles, setReturnMiles] = useState<number | null>(null);
  const [quotes, setQuotes] = useState<Record<Vehicle, { price: number; breakdown: string }> | null>(null);
  const [rateCity, setRateCity] = useState<RateCity>("houston");
  const [showBooking, setShowBooking] = useState(false);
  const [name, setName] = useState("");
  const [phone, setPhone] = useState("");
  const [email, setEmail] = useState("");
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState("");
  const [tipPct, setTipPct] = useState(0);
  const [customTip, setCustomTip] = useState("");
  const [passengers, setPassengers] = useState(1);
  const [luggage, setLuggage] = useState(1);
  const [notes, setNotes] = useState("");
  const [returnNotes, setReturnNotes] = useState("");
  const [smsConsent, setSmsConsent] = useState(false);
  const resultsRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const q = new URLSearchParams(window.location.search);
    if (q.get("vehicle") === "sedan" || q.get("vehicle") === "suv" || q.get("vehicle") === "sprinter") setVehicle(q.get("vehicle") as Vehicle);
    if (q.get("type") === "hourly") setTripType("hourly");
    if (q.get("pickup")) setPickup(q.get("pickup") || "");
    if (q.get("dropoff")) setDropoff(q.get("dropoff") || "");
    if (q.get("flight")) setFlightNumber(q.get("flight") || "");
    if (q.get("return") === "1") setWantReturn(true);
    if (q.get("returnPickup")) setReturnPickup(q.get("returnPickup") || "");
    if (q.get("returnDropoff")) setReturnDropoff(q.get("returnDropoff") || "");
    if (q.get("returnFlight")) setReturnFlightNumber(q.get("returnFlight") || "");
    fetch("/api/account/me").then((r) => (r.ok ? r.json() : null)).then((data) => {
      if (!data?.client) return;
      if (data.client.full_name) setName(data.client.full_name);
      if (data.client.phone) setPhone(data.client.phone);
      if (data.client.email) setEmail(data.client.email);
    }).catch(() => {});
  }, []);

  useEffect(() => {
    if (quotes && resultsRef.current) resultsRef.current.scrollIntoView({ behavior: "smooth", block: "start" });
  }, [quotes]);

  const selectedQuote = quotes?.[vehicle] || null;
  const customTipAmount = Math.max(0, parseFloat(customTip) || 0);
  const usingCustomTip = customTip.trim() !== "";
  const tipAmount = selectedQuote ? (usingCustomTip ? Math.round(customTipAmount * 100) / 100 : tipPct > 0 ? Math.round(selectedQuote.price * tipPct) / 100 : 0) : 0;

  const fetchMiles = async (from: string, to: string) => {
    const res = await fetch("/api/distance", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ pickup: from, dropoff: to }) });
    const data = await res.json();
    if (!res.ok) throw new Error(data.error || "Could not calculate distance");
    return Number(data.miles);
  };

  const handleQuote = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(""); setQuotes(null); setMiles(null); setReturnMiles(null); setShowBooking(false);

    if (!date || !time) { setError("Please select a date and time."); return; }
    if (!isFutureDateTime(date, time, 30)) {
      setError("Pickup date and time must be at least 30 minutes in the future.");
      return;
    }
    if (wantReturn && returnDate && returnTime && !isFutureDateTime(returnDate, returnTime, 30)) {
      setError("Return date and time must be at least 30 minutes in the future.");
      return;
    }

    try {
      if (tripType === "oneway") {
        if (!pickup.trim() || !dropoff.trim()) { setError("Please enter pickup and drop-off addresses."); return; }
        setLoading(true);
        const calculatedMiles = await fetchMiles(pickup, dropoff);
        setMiles(calculatedMiles);
        let backMiles: number | null = null;
        if (wantReturn) {
          backMiles = await fetchMiles(returnPickup.trim() || dropoff, returnDropoff.trim() || pickup);
          setReturnMiles(backMiles);
        }
        const outCity = rateCityFromAddress(pickup);
        const backCity = rateCityFromAddress(returnPickup.trim() || dropoff);
        setRateCity(outCity);
        const build = (v: Vehicle) => {
          const out = calculateOneWay(v, calculatedMiles, outCity);
          if (!wantReturn || backMiles == null) return out;
          const back = calculateOneWay(v, backMiles, backCity);
          return { price: out.price + back.price, breakdown: `Outbound ${calculatedMiles.toFixed(1)} mi $${out.price} + return ${backMiles.toFixed(1)} mi $${back.price}` };
        };
        setQuotes({ sedan: build("sedan"), suv: build("suv"), sprinter: build("sprinter") });
      } else {
        const h = parseFloat(hours) || 2;
        const city = rateCityFromAddress(pickup); setRateCity(city); setQuotes({ sedan: calculateHourly("sedan", h, city), suv: calculateHourly("suv", h, city), sprinter: calculateHourly("sprinter", h, city) });
      }
    } catch (err: any) { setError(err.message); }
    finally { setLoading(false); }
  };

  const handlePay = async () => {
    if (!selectedQuote) return;
    if (!name.trim() || !phone.trim() || !email.trim()) { setError("Name, phone, and email are required."); return; }
    if (!date || !time || !isFutureDateTime(date, time, 30)) {
      setError("Pickup date and time must be at least 30 minutes in the future.");
      return;
    }
    if (wantReturn && returnDate && returnTime && !isFutureDateTime(returnDate, returnTime, 30)) {
      setError("Return date and time must be at least 30 minutes in the future.");
      return;
    }
    setLoading(true); setError("");
    try {
      const res = await fetch("/api/create-checkout-session", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          price: selectedQuote.price, tipAmount, tipPercent: usingCustomTip ? 0 : tipPct, vehicle, type: tripType,
          breakdown: selectedQuote.breakdown, passengerName: name, passengerPhone: phone, passengerEmail: email,
          passengers, luggage, date, time, pickup, dropoff, flightNumber, notes, returnNotes: wantReturn ? returnNotes : "",
          returnFlightNumber: wantReturn ? returnFlightNumber : "", returnDate: wantReturn ? returnDate : "",
          returnTime: wantReturn ? returnTime : "", returnPickup: wantReturn ? returnPickup || dropoff : "",
          returnDropoff: wantReturn ? returnDropoff || pickup : "",
          smsConsent,
        }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || "Could not start payment");
      if (data.url) window.location.href = data.url;
      else throw new Error("No checkout URL returned");
    } catch (err: any) { setError(err.message || "Payment failed. Please try again or call us."); setLoading(false); }
  };

  return (
    <div className="bg-zinc-900/80 backdrop-blur-xl border border-yellow-500/30 rounded-2xl p-8 shadow-[0_0_0_1px_rgba(234,179,8,0.08)]">
      <div className="flex items-center justify-between mb-6">
        <h2 className="font-serif text-2xl text-yellow-500">Get an Instant Quote</h2>
        <span className="text-xs text-zinc-400 uppercase tracking-wider">{cityLabel(rateCity)}</span>
      </div>
      <div className="flex bg-zinc-800 rounded-lg p-1 mb-6">
        <button type="button" onClick={() => { setTripType("oneway"); setQuotes(null); setShowBooking(false); }} className={`flex-1 py-2.5 rounded-md text-sm font-medium transition ${tripType === "oneway" ? "bg-yellow-500 text-zinc-900" : "text-zinc-300 hover:text-white"}`}>Transfer</button>
        <button type="button" onClick={() => { setTripType("hourly"); setQuotes(null); setShowBooking(false); }} className={`flex-1 py-2.5 rounded-md text-sm font-medium transition ${tripType === "hourly" ? "bg-yellow-500 text-zinc-900" : "text-zinc-300 hover:text-white"}`}>By the Hour</button>
      </div>
      <form onSubmit={handleQuote} className="space-y-4">
        {tripType === "oneway" ? (
          <>
            <div><label className="block text-xs text-zinc-400 mb-1.5 uppercase tracking-wider">Pickup Address</label><AddressInput id="pickup" value={pickup} onChange={setPickup} placeholder="Start typing an address, airport, or hotel" /></div>
            <div><label className="block text-xs text-zinc-400 mb-1.5 uppercase tracking-wider">Drop-off Address</label><AddressInput id="dropoff" value={dropoff} onChange={setDropoff} bias={pickup} placeholder="Start typing destination" /></div>
          </>
        ) : (
          <>
            <div><label className="block text-xs text-zinc-400 mb-1.5 uppercase tracking-wider">Hours Needed</label><input type="number" min="2" step="0.5" value={hours} onChange={(e) => setHours(e.target.value)} className={inp} /><p className="text-xs text-zinc-500 mt-1">2-hour minimum</p></div>
            <div><label className="block text-xs text-zinc-400 mb-1.5 uppercase tracking-wider">Pickup Location</label><AddressInput id="hourly-pickup" value={pickup} onChange={setPickup} placeholder="Starting address" /></div>
          </>
        )}
        <div className="space-y-3">
          <div className="grid grid-cols-[minmax(0,1.15fr)_minmax(0,1fr)] gap-3">
            <div className="min-w-0 overflow-hidden"><label className={lab}>Date</label><input type="date" value={date} onChange={(e) => setDate(e.target.value)} min={todayISO()} required className={inp + " max-w-full h-[42px] appearance-none leading-none"} style={{ height: "42px", minHeight: "42px", maxHeight: "42px", paddingTop: "8px", paddingBottom: "8px" }} /></div>
            <div><label className={lab}>Passengers</label><div className="flex items-center justify-between bg-zinc-800 border border-zinc-700 rounded-lg px-2 py-2.5 h-[42px]"><button type="button" onClick={() => setPassengers((n) => Math.max(1, n - 1))} className="w-6 h-6 text-sm rounded-full border border-zinc-600 text-zinc-200">−</button><span className="text-sm font-medium w-5 text-center">{passengers}</span><button type="button" onClick={() => setPassengers((n) => Math.min(14, n + 1))} className="w-6 h-6 text-sm rounded-full border border-zinc-600 text-zinc-200">+</button></div></div>
          </div>
          <div className="grid grid-cols-[minmax(0,2.2fr)_minmax(0,0.8fr)] gap-3">
            <div className="min-w-0"><label className={lab}>Time</label><TimePicker value={time} onChange={setTime} /></div>
            <div><label className={lab}>Luggage</label><div className="flex items-center justify-between bg-zinc-800 border border-zinc-700 rounded-lg px-2 py-2.5 h-[42px]"><button type="button" onClick={() => setLuggage((n) => Math.max(0, n - 1))} className="w-6 h-6 text-sm rounded-full border border-zinc-600 text-zinc-200">−</button><span className="text-sm font-medium w-5 text-center">{luggage}</span><button type="button" onClick={() => setLuggage((n) => Math.min(20, n + 1))} className="w-6 h-6 text-sm rounded-full border border-zinc-600 text-zinc-200">+</button></div></div>
          </div>
        </div>
        <div><label className="block text-xs text-zinc-400 mb-1.5 uppercase tracking-wider">Flight number</label><input type="text" value={flightNumber} onChange={(e) => setFlightNumber(e.target.value.toUpperCase())} placeholder="e.g. UA887" className={inp} /></div>
        <div><label className="block text-xs text-zinc-400 mb-1.5 uppercase tracking-wider">Additional note</label><textarea value={notes} onChange={(e) => setNotes(e.target.value)} rows={3} placeholder="Gate code, building, child seat, special instructions…" className={inp + " resize-y min-h-[5.5rem]"} /></div>
        <button type="button" onClick={() => { const next = !wantReturn; setWantReturn(next); if (next) { if (!returnPickup.trim()) setReturnPickup(dropoff); if (!returnDropoff.trim()) setReturnDropoff(pickup); } }} className="w-full py-2.5 border border-yellow-500/40 text-yellow-400 font-semibold rounded-lg">{wantReturn ? "− Remove return trip" : "+ Return trip"}</button>
        {wantReturn && (
          <div className="p-3 bg-zinc-800/70 border border-yellow-600/20 rounded-xl space-y-3">
            <div><label className="block text-xs text-zinc-400 mb-1.5 uppercase tracking-wider">Return pickup</label><AddressInput id="return-pickup" value={returnPickup} onChange={setReturnPickup} placeholder="Return pickup address" /></div>
            <div><label className="block text-xs text-zinc-400 mb-1.5 uppercase tracking-wider">Return drop-off</label><AddressInput id="return-dropoff" value={returnDropoff} onChange={setReturnDropoff} bias={returnPickup || pickup} placeholder="Return drop-off address" /></div>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div className="min-w-0"><label className="block text-xs text-zinc-400 mb-1.5 uppercase tracking-wider">Return date</label><input type="date" value={returnDate} onChange={(e) => setReturnDate(e.target.value)} min={todayISO()} className={inp} /></div>
              <div className="min-w-0"><label className="block text-xs text-zinc-400 mb-1.5 uppercase tracking-wider">Return time</label><TimePicker value={returnTime} onChange={setReturnTime} /></div>
            </div>
            <div><label className="block text-xs text-zinc-400 mb-1.5 uppercase tracking-wider">Return flight number</label><input type="text" value={returnFlightNumber} onChange={(e) => setReturnFlightNumber(e.target.value.toUpperCase())} placeholder="e.g. UA888" className={inp} /></div>
            <div><label className="block text-xs text-zinc-400 mb-1.5 uppercase tracking-wider">Additional note</label><textarea value={returnNotes} onChange={(e) => setReturnNotes(e.target.value)} rows={3} placeholder="Gate code, building, special instructions…" className={inp + " resize-y min-h-[5.5rem]"} /></div>
          </div>
        )}
        <button type="submit" disabled={loading} className="w-full py-3.5 bg-yellow-500 hover:bg-yellow-400 disabled:opacity-60 text-zinc-900 font-semibold rounded-lg transition mt-2">{loading ? "Calculating…" : "See prices & vehicles"}</button>
        <p className="text-xs text-zinc-500 text-center mt-3 leading-relaxed">Instant quote · No surge pricing · No charge when a standard ride is cancelled 2+ hours before pickup</p>
      </form>
      {error && <p className="mt-3 text-sm text-red-400">{error}</p>}
      {quotes && !showBooking && (
        <div ref={resultsRef} className="mt-6 space-y-3 scroll-mt-24">
          <div className="pt-2">
            <h3 className="font-serif text-xl text-yellow-500">Choose your vehicle</h3>
            {pickup && dropoff && (
              <p className="text-sm text-zinc-300 mt-1">
                {shortStreet(pickup)} → {shortStreet(dropoff)}
                {wantReturn && (returnPickup || dropoff) && (returnDropoff || pickup) ? ` · return ${shortStreet(returnPickup || dropoff)} → ${shortStreet(returnDropoff || pickup)}` : ""}
              </p>
            )}
            {miles !== null && <p className="text-base text-zinc-200 mt-1">{miles} mi outbound{wantReturn && returnMiles != null ? ` + ${returnMiles} mi return` : ""} · {cityLabel(rateCity)} rate · tap a car to select it</p>}
          </div>
          {VEHICLES.map((v) => { const q = quotes[v.id]; const selected = vehicle === v.id; return (
            <button key={v.id} type="button" onClick={() => setVehicle(v.id)} className={`w-full text-left p-4 rounded-xl border transition ${selected ? "border-yellow-500 bg-yellow-500/10" : "border-zinc-700 bg-zinc-800/80 hover:border-yellow-600/50"}`}>
              <div className="flex items-center justify-between gap-3"><div><div className="font-medium text-white">{v.name}</div><div className="text-xs text-zinc-400">{v.seats}</div></div><div className="text-xl font-serif text-yellow-500">${q.price.toFixed(0)}</div></div>
            </button>
          ); })}
          <button onClick={() => setShowBooking(true)} className="w-full py-3 bg-white hover:bg-zinc-100 text-zinc-900 font-semibold rounded-lg transition mt-2">Book {VEHICLES.find((v) => v.id === vehicle)?.name} · ${selectedQuote?.price.toFixed(0)}</button>
          <p className="text-center text-xs text-zinc-500">Or call / text Jeannie <a href="tel:+12819170929" className="text-yellow-500">281-917-0929</a> or Cash <a href="tel:+12819170085" className="text-yellow-500">281-917-0085</a></p>
        </div>
      )}
      {quotes && showBooking && selectedQuote && (
        <div className="mt-5 p-4 bg-zinc-800/80 border border-yellow-600/30 rounded-xl space-y-3">
          <div className="flex items-start justify-between gap-3">
            <div><div className="text-sm text-zinc-300">{VEHICLES.find((v) => v.id === vehicle)?.name}</div><div className="text-xs text-zinc-500 mt-0.5">{selectedQuote.breakdown}</div></div>
            <div className="text-right shrink-0"><div className="text-xs uppercase tracking-wider text-zinc-400">Total due</div><div className="text-2xl font-serif text-yellow-500 leading-tight">${(selectedQuote.price + tipAmount).toFixed(2)}</div></div>
          </div>
          <div className="grid grid-cols-2 gap-2.5">
            <div className="col-span-2"><label className="block text-xs text-zinc-400 mb-1">Full Name *</label><input type="text" value={name} onChange={(e) => setName(e.target.value)} className="w-full bg-zinc-700 border border-zinc-600 rounded-lg px-3 py-2.5 text-sm" /></div>
            <div><label className="block text-xs text-zinc-400 mb-1">Phone *</label><input type="tel" value={phone} onChange={(e) => setPhone(e.target.value)} className="w-full bg-zinc-700 border border-zinc-600 rounded-lg px-3 py-2.5 text-sm" /></div>
            <div><label className="block text-xs text-zinc-400 mb-1">Email *</label><input type="email" value={email} onChange={(e) => setEmail(e.target.value)} className="w-full bg-zinc-700 border border-zinc-600 rounded-lg px-3 py-2.5 text-sm" /></div>
          </div>
          <div>
            <div className="text-xs text-zinc-400 mb-1.5 uppercase tracking-wider">Add a tip for your chauffeur</div>
            <div className="grid grid-cols-5 gap-1.5">
              {[0, 10, 15, 20].map((pct) => {
                const amt = Math.round(selectedQuote.price * pct) / 100;
                return (
                  <button key={pct} type="button" onClick={() => { setTipPct(pct); setCustomTip(""); }} className={`rounded-lg border px-1 py-2 text-center ${!usingCustomTip && tipPct === pct ? "bg-yellow-500 text-zinc-900 border-yellow-500" : "border-yellow-600/40 text-zinc-200"}`}>
                    <div className="text-xs font-semibold leading-tight">{pct === 0 ? "No tip" : `${pct}%`}</div>
                    <div className="text-[11px] leading-tight mt-0.5">${amt.toFixed(0)}</div>
                  </button>
                );
              })}
              <button type="button" onClick={() => setTipPct(-1)} className={`rounded-lg border px-1 py-2 text-center ${usingCustomTip || tipPct === -1 ? "bg-yellow-500 text-zinc-900 border-yellow-500" : "border-yellow-600/40 text-zinc-200"}`}>
                <div className="text-xs font-semibold leading-tight">Custom</div><div className="text-[11px] leading-tight mt-0.5">$</div>
              </button>
            </div>
            {(usingCustomTip || tipPct === -1) && (
              <div className="relative mt-2">
                <span className="absolute left-3 top-1/2 -translate-y-1/2 text-zinc-400 text-sm">$</span>
                <input type="number" min="0" step="1" inputMode="decimal" placeholder="Enter tip" value={customTip} onChange={(e) => { setCustomTip(e.target.value); setTipPct(-1); }} className="w-full bg-zinc-700 border border-yellow-500 rounded-lg pl-7 pr-3 py-2.5 text-sm" autoFocus />
              </div>
            )}
          </div>
          <div className="flex items-start gap-2 text-xs text-zinc-300">
            <input type="checkbox" id="smsConsent" checked={smsConsent} onChange={(e) => setSmsConsent(e.target.checked)} className="mt-0.5" />
            <label htmlFor="smsConsent" className="leading-relaxed">
              I agree to receive text messages from Jean Limo about this booking, including when my driver is on the way and other ride updates. Message frequency varies. Msg & data rates may apply. Reply STOP to opt out, HELP for help. See our <a href="/terms" className="text-yellow-500 underline">Terms</a> and <a href="/privacy" className="text-yellow-500 underline">Privacy Policy</a>.
            </label>
          </div>
          <button onClick={handlePay} disabled={loading} className="w-full py-3 bg-yellow-500 hover:bg-yellow-400 disabled:opacity-60 text-zinc-900 font-semibold rounded-lg transition">{loading ? "Redirecting to Stripe…" : "Continue & Pay Securely"}</button>
          <button onClick={() => setShowBooking(false)} className="w-full py-1.5 text-sm text-zinc-400 hover:text-white">← Back to vehicles</button>
        </div>
      )}
    </div>
  );
}


