"use client";
import { useEffect, useMemo, useRef, useState } from "react";
import clsx from "clsx";
import { Camera, Trash2, X, Download, Timer } from "lucide-react";
import { allPhotos, askPersistence, deletePhoto, savePhoto, type Photo } from "@/lib/photos";

const POSES = ["front", "side", "back"] as const;

function useUrls(photos: Photo[]) {
  const urls = useMemo(() => new Map(photos.map((p) => [p.id, URL.createObjectURL(p.blob)])), [photos]);
  useEffect(() => () => urls.forEach((u) => URL.revokeObjectURL(u)), [urls]);
  return urls;
}

export function Photos({ today }: { today: string }) {
  const [photos, setPhotos] = useState<Photo[]>([]);
  const [pose, setPose] = useState<(typeof POSES)[number]>("front");
  const [cam, setCam] = useState(false);
  const [view, setView] = useState<"lineup" | "compare">("lineup");
  const [a, setA] = useState<string | null>(null);
  const [b, setB] = useState<string | null>(null);
  const [err, setErr] = useState("");
  const urls = useUrls(photos);
  const reload = () => allPhotos().then(setPhotos).catch((e) => setErr(String(e)));
  useEffect(() => { reload(); askPersistence(); }, []);
  const ofPose = photos.filter((p) => p.pose === pose);
  const last = ofPose[ofPose.length - 1];
  const first = ofPose[0];

  async function addBlob(blob: Blob) {
    await savePhoto({ id: crypto.randomUUID(), day: today, pose, blob, createdAt: Date.now() });
    setCam(false);
    reload();
  }

  return (
    <div className="px-5">
      <div className="flex gap-2">
        {POSES.map((p) => <button key={p} onClick={() => setPose(p)} className={clsx("chip !py-2 !px-4 capitalize", pose === p && "!bg-ink !text-bg")}>{p}</button>)}
      </div>
      <div className="grid grid-cols-2 gap-2 mt-4">
        <button onClick={() => setCam(true)} className="btn btn-primary py-3.5"><Camera size={18} /> Take {pose}</button>
        <label className="btn btn-ghost py-3.5 cursor-pointer">
          Upload
          <input type="file" accept="image/*" className="hidden" onChange={(e) => { const f = e.target.files?.[0]; if (f) addBlob(f); e.target.value = ""; }} />
        </label>
      </div>
      {err && <p className="text-bad text-sm mt-2">{err}</p>}

      {ofPose.length > 1 && (
        <div className="flex gap-2 mt-6">
          <button onClick={() => setView("lineup")} className={clsx("chip", view === "lineup" && "!bg-volt !text-bg")}>Line up</button>
          <button onClick={() => { setView("compare"); setA(first?.id ?? null); setB(last?.id ?? null); }} className={clsx("chip", view === "compare" && "!bg-volt !text-bg")}>Compare</button>
        </div>
      )}

      {view === "compare" && ofPose.length > 1 ? (
        <div className="mt-4">
          <div className="grid grid-cols-2 gap-2">
            {[a, b].map((id, i) => (
              <div key={i}>
                {id && <img src={urls.get(id)} alt="" className="w-full aspect-[3/4] object-cover rounded-2xl bg-raised" />}
                <select className="field mt-2 !py-2 text-sm" value={id ?? ""} onChange={(e) => (i ? setB : setA)(e.target.value)}>
                  {ofPose.map((p) => <option key={p.id} value={p.id}>{p.day}</option>)}
                </select>
              </div>
            ))}
          </div>
        </div>
      ) : (
        <div className="mt-4 flex gap-3 overflow-x-auto no-scrollbar -mx-5 px-5 pb-2 snap-x">
          {ofPose.slice().reverse().map((p) => (
            <figure key={p.id} className="shrink-0 w-[62%] snap-start">
              <img src={urls.get(p.id)} alt={`${p.pose} ${p.day}`} className="w-full aspect-[3/4] object-cover rounded-2xl bg-raised" />
              <figcaption className="flex items-center justify-between mt-2 text-sm">
                <span className="font-semibold">{p.day}</span>
                <span className="flex gap-3">
                  <a href={urls.get(p.id)} download={`arc-${p.pose}-${p.day}.jpg`} aria-label="Download"><Download size={16} className="text-muted" /></a>
                  <button aria-label="Delete" onClick={async () => { if (confirm("Delete this photo?")) { await deletePhoto(p.id); reload(); } }}><Trash2 size={16} className="text-muted" /></button>
                </span>
              </figcaption>
            </figure>
          ))}
          {!ofPose.length && <div className="card p-5 text-sm text-muted w-full">No {pose} photos yet. Same spot, same light, same distance every time.</div>}
        </div>
      )}
      <p className="text-xs text-faint mt-6">Photos are saved in this app on this phone only and are never uploaded. Deleting the app or clearing website data deletes them, so download the ones you want to keep.</p>
      {cam && <CameraView ghost={last ? urls.get(last.id) ?? null : null} onClose={() => setCam(false)} onShot={addBlob} pose={pose} />}
    </div>
  );
}

function CameraView({ ghost, onClose, onShot, pose }: { ghost: string | null; onClose: () => void; onShot: (b: Blob) => void; pose: string }) {
  const video = useRef<HTMLVideoElement>(null);
  const [stream, setStream] = useState<MediaStream | null>(null);
  const [facing, setFacing] = useState<"user" | "environment">("user");
  const [count, setCount] = useState<number | null>(null);
  const [err, setErr] = useState("");
  useEffect(() => {
    let s: MediaStream | null = null;
    navigator.mediaDevices?.getUserMedia({ video: { facingMode: facing, width: { ideal: 1080 }, height: { ideal: 1440 } }, audio: false })
      .then((st) => { s = st; setStream(st); if (video.current) video.current.srcObject = st; })
      .catch(() => setErr("Camera unavailable. Use Upload instead."));
    return () => s?.getTracks().forEach((t) => t.stop());
  }, [facing]);
  function shoot() {
    const v = video.current;
    if (!v) return;
    const c = document.createElement("canvas");
    c.width = v.videoWidth; c.height = v.videoHeight;
    const ctx = c.getContext("2d")!;
    if (facing === "user") { ctx.translate(c.width, 0); ctx.scale(-1, 1); }
    ctx.drawImage(v, 0, 0);
    c.toBlob((b) => b && onShot(b), "image/jpeg", 0.9);
  }
  function timer() {
    let n = 5; setCount(n);
    const id = setInterval(() => { n--; if (n <= 0) { clearInterval(id); setCount(null); shoot(); } else setCount(n); }, 1000);
  }
  return (
    <div className="fixed inset-0 z-50 bg-black flex flex-col">
      <div className="relative flex-1 overflow-hidden">
        <video ref={video} autoPlay playsInline muted className="absolute inset-0 w-full h-full object-cover" style={{ transform: facing === "user" ? "scaleX(-1)" : undefined }} />
        {ghost && <img src={ghost} alt="" className="absolute inset-0 w-full h-full object-cover opacity-30 pointer-events-none" />}
        {count !== null && <div className="absolute inset-0 grid place-items-center num text-[160px] text-volt">{count}</div>}
        <button aria-label="Close camera" onClick={onClose} className="absolute top-[max(env(safe-area-inset-top),1rem)] left-4 w-11 h-11 rounded-full bg-black/50 grid place-items-center"><X /></button>
        <div className="absolute top-[max(env(safe-area-inset-top),1rem)] right-4 chip !bg-black/60 capitalize">{pose}{ghost ? " · line up with the ghost" : ""}</div>
        {err && <div className="absolute inset-x-0 top-1/2 text-center text-bad">{err}</div>}
      </div>
      <div className="flex items-center justify-around py-6 pb-[calc(env(safe-area-inset-bottom)+1.5rem)]">
        <button onClick={() => setFacing((f) => (f === "user" ? "environment" : "user"))} className="chip !py-2">Flip</button>
        <button aria-label="Take photo" disabled={!stream} onClick={shoot} className="w-20 h-20 rounded-full border-4 border-ink bg-ink/20 active:scale-95" />
        <button onClick={timer} disabled={!stream} className="chip !py-2"><Timer size={14} /> 5 s</button>
      </div>
    </div>
  );
}
