"use client";

import { useEffect, useRef, useState } from "react";
import { Vehicle, calculateOneWay, calculateHourly, rateCityFromAddress, cityLabel, RateCity } from "@/lib/pricing";
import AddressInput from "./AddressInput";

type TripType = "oneway" | "hourly";
const inp = "w-full min-w-0 bg-zinc-800 border border-zinc-700 rounded-lg px-3 py-2.5 text-sm focus:outline-none focus:border-yellow-500";
const lab = "block text-[11px] text-zinc-400 mb-1 uppercase tracking-wider";
const VEHICLES: { id: Vehicle; name: string; seats: string }[] = [
  { id: "sedan", name: "Business Sedan", seats: "1\u20133 passengers" },
  { id: "suv", name: "Business SUV", seats: "4\u20136 passengers" },
  { id: "sprinter", name: "Sprinter Van", seats: "7\u201314 passengers" },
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
  const minutes = ["00","10","20","30","40","50"];

  return (
    <div className={`flex gap-1 items-center ${className}`}>
      <select value={h12} onChange={(e) => update(e.target.value, min || "00", ampm)} className={inp + " flex-1 min-w-0"} required>
        <option value="">Hr</option>
        {hours.map((h) => <option key={h} value={h}>{h}</option>)}
      </select>
      <span className="text-zinc-400">:</span>
      <select value={min} onChange={(e) => update(h12 || "12", e.target.value, ampm)} className={inp + " flex-1 min-w-0"} required>
        <option value="">Min</option>
        {minutes.map((m) => <option key={m} value={m}>{m}</option>)}
      </select>
      <select value={ampm} onChange={(e) => update(h12 || "12", min || "00", e.target.value)} className={inp + " w-[4.5rem]"}>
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
  // ... rest of the component with TimePicker used for time and returnTime
}