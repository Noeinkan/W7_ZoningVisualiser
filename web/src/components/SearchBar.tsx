"use client";

import { KeyboardEvent, useState } from "react";

type Props = {
  onCoordinate: (lng: number, lat: number, msoa?: string) => void;
};

type PostcodeResult = {
  longitude: number;
  latitude: number;
  msoa?: string;
};

type PostcodeLookup = {
  status: number;
  result: PostcodeResult | null;
};

export function SearchBar({ onCoordinate }: Props) {
  const [postcode, setPostcode] = useState("");
  const [error, setError] = useState("");
  const [loading, setLoading] = useState(false);

  const lookup = async () => {
    setError("");
    const trimmed = postcode.trim();
    if (!trimmed) return;
    setLoading(true);
    try {
      const res = await fetch(
        `https://api.postcodes.io/postcodes/${encodeURIComponent(trimmed)}`
      );
      const data = (await res.json()) as PostcodeLookup;
      if (data.status !== 200 || !data.result) {
        setError("Postcode not found. Try e.g. SW1A 1AA");
        return;
      }
      onCoordinate(data.result.longitude, data.result.latitude, data.result.msoa);
    } catch {
      setError("Network error");
    } finally {
      setLoading(false);
    }
  };

  const handleKey = (e: KeyboardEvent) => {
    if (e.key === "Enter") lookup();
  };

  return (
    <div className="card">
      <h3 style={{ margin: "0 0 0.5rem" }}>Search by Postcode</h3>
      <div style={{ display: "flex", gap: 6 }}>
        <input
          className="input"
          value={postcode}
          onChange={(e) => setPostcode(e.target.value)}
          onKeyDown={handleKey}
          placeholder="e.g. SW1A 1AA"
        />
        <button className="btn" onClick={lookup} disabled={loading}>
          {loading ? "..." : "Go"}
        </button>
      </div>
      {error && <p className="error-msg">{error}</p>}
    </div>
  );
}
