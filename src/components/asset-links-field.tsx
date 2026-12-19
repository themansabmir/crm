"use client";

import { useState } from "react";
import { Plus, Trash2 } from "lucide-react";

export type AssetLink = { label: string; url: string };
const inputClass = "w-full rounded-lg border border-slate-200 bg-white px-3 py-2.5 text-sm outline-none focus:border-indigo-400 focus:ring-2 focus:ring-indigo-100";

export function AssetLinksField({ initial = [] }: { initial?: AssetLink[] }) {
  const [assets, setAssets] = useState<AssetLink[]>(() => initial.map(asset => ({ label: asset.label, url: asset.url })));
  return <div className="space-y-3">
    {assets.map((asset, index) => <div key={index} className="grid gap-2 rounded-lg border border-slate-200 p-3 sm:grid-cols-[minmax(120px,.65fr)_minmax(180px,1.35fr)_auto]">
      <label className="text-[10px] font-medium text-slate-500">Asset label<input name="assetLabels" required value={asset.label} onChange={event => setAssets(items => items.map((item, row) => row === index ? { ...item, label: event.target.value } : item))} className={`${inputClass} mt-1 text-xs`} placeholder="Proposal v1"/></label>
      <label className="text-[10px] font-medium text-slate-500">Asset URL<input name="assetUrls" required type="url" value={asset.url} onChange={event => setAssets(items => items.map((item, row) => row === index ? { ...item, url: event.target.value } : item))} className={`${inputClass} mt-1 text-xs`} placeholder="https://"/></label>
      <button type="button" onClick={() => setAssets(items => items.filter((_, row) => row !== index))} aria-label={`Remove ${asset.label || "asset"}`} className="self-end rounded-md p-2 text-slate-400 hover:bg-rose-50 hover:text-rose-600"><Trash2 size={15}/></button>
    </div>)}
    <button type="button" onClick={() => setAssets(items => [...items, { label: "", url: "" }])} className="inline-flex items-center gap-1.5 rounded-lg border border-dashed border-slate-300 px-3 py-2 text-xs font-medium text-slate-600 hover:border-indigo-300 hover:text-indigo-700"><Plus size={14}/>Add asset</button>
  </div>;
}

export function readAssetLinks(form: FormData): AssetLink[] {
  const labels = form.getAll("assetLabels").map(value => String(value).trim());
  const urls = form.getAll("assetUrls").map(value => String(value).trim());
  return labels.map((label, index) => ({ label, url: urls[index] || "" })).filter(asset => asset.label && asset.url);
}
