"use client";

import { useEffect, useRef, useState } from "react";
import { Loader2, Mic, Pause, Play, RefreshCw } from "lucide-react";

interface VoiceMessagePlayerProps {
  messageId: string;
  durationSec?: number | null;
  processingStatus?: string;
  hasStoredMedia: boolean;
  onRetried?: (updated: {
    transcript: string;
    metadata: Record<string, unknown>;
  }) => void;
}

function formatDuration(sec: number): string {
  const safe = Math.max(0, Math.floor(sec));
  const m = Math.floor(safe / 60);
  const s = safe % 60;
  return `${m}:${String(s).padStart(2, "0")}`;
}

function getStatusLabel(status?: string, hasStoredMedia?: boolean): {
  text: string;
  tone: "teal" | "amber" | "rose";
} {
  switch (status) {
    case "ready":
    case "processed":
      return { text: "Voice message ready", tone: "teal" };
    case "processing":
      return { text: "Processing voice message", tone: "amber" };
    case "transcribing":
      return { text: "Transcribing audio", tone: "amber" };
    case "transcription_failed":
      return {
        text: hasStoredMedia
          ? "Transcription failed — retry available"
          : "Transcription failed",
        tone: "rose",
      };
    case "download_failed":
    case "validation_failed":
    case "failed":
      return {
        text: hasStoredMedia ? "Audio saved — transcription unavailable" : "Unable to retrieve audio",
        tone: "rose",
      };
    default:
      return { text: "Voice message ready", tone: "teal" };
  }
}

export function VoiceMessagePlayer({
  messageId,
  durationSec,
  processingStatus,
  hasStoredMedia,
  onRetried,
}: VoiceMessagePlayerProps) {
  const audioRef = useRef<HTMLAudioElement | null>(null);
  const [signedUrl, setSignedUrl] = useState<string | null>(null);
  const [expiresAt, setExpiresAt] = useState<number>(0);
  const [loadingAudio, setLoadingAudio] = useState(false);
  const [playing, setPlaying] = useState(false);
  const [currentTime, setCurrentTime] = useState(0);
  const [totalDuration, setTotalDuration] = useState(durationSec ?? 0);
  const [mediaError, setMediaError] = useState<string | null>(null);
  const [retrying, setRetrying] = useState(false);

  const statusInfo = getStatusLabel(processingStatus, hasStoredMedia);

  useEffect(() => {
    const audio = audioRef.current;
    return () => {
      if (audio) {
        audio.pause();
      }
    };
  }, []);

  async function fetchSignedUrl(): Promise<string | null> {
    setLoadingAudio(true);
    setMediaError(null);
    try {
      const res = await fetch(`/api/inbox/media?messageId=${encodeURIComponent(messageId)}`);
      const data = (await res.json()) as {
        signedUrl?: string;
        expiresInSeconds?: number;
        error?: string;
      };
      if (!res.ok || !data.signedUrl) {
        setMediaError(data.error || "Unable to retrieve audio");
        return null;
      }
      setSignedUrl(data.signedUrl);
      setExpiresAt(Date.now() + ((data.expiresInSeconds ?? 300) - 30) * 1000);
      return data.signedUrl;
    } catch {
      setMediaError("Unable to retrieve audio");
      return null;
    } finally {
      setLoadingAudio(false);
    }
  }

  async function handleTogglePlay() {
    if (!hasStoredMedia) return;

    const audio = audioRef.current;
    if (playing && audio) {
      audio.pause();
      setPlaying(false);
      return;
    }

    let urlToPlay = signedUrl;
    if (!urlToPlay || Date.now() >= expiresAt) {
      urlToPlay = await fetchSignedUrl();
    }
    if (!urlToPlay || !audioRef.current) return;

    if (audioRef.current.src !== urlToPlay) {
      audioRef.current.src = urlToPlay;
    }
    try {
      await audioRef.current.play();
      setPlaying(true);
    } catch {
      // Refresh signed URL once in case it expired
      const fresh = await fetchSignedUrl();
      if (fresh && audioRef.current) {
        audioRef.current.src = fresh;
        try {
          await audioRef.current.play();
          setPlaying(true);
        } catch {
          setMediaError("Unable to play audio in this browser");
        }
      }
    }
  }

  async function handleRetryTranscription() {
    setRetrying(true);
    setMediaError(null);
    try {
      const res = await fetch("/api/inbox/media", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ messageId }),
      });
      const data = (await res.json()) as {
        ok?: boolean;
        transcript?: string;
        metadata?: Record<string, unknown>;
        error?: string;
      };
      if (!res.ok || !data.ok || !data.transcript || !data.metadata) {
        setMediaError(data.error || "Transcription failed — retry available");
        return;
      }
      onRetried?.({ transcript: data.transcript, metadata: data.metadata });
    } catch {
      setMediaError("Unable to retry transcription right now");
    } finally {
      setRetrying(false);
    }
  }

  const progressPct =
    totalDuration > 0 ? Math.min(100, (currentTime / totalDuration) * 100) : 0;

  return (
    <div className="mb-2 rounded-xl border border-[#E4E7EC] bg-[#F9FAFB] p-2.5">
      <div className="flex flex-wrap items-center justify-between gap-2 mb-2">
        <span className="inline-flex items-center gap-1 text-xs font-semibold text-[#101828]">
          <Mic className="h-3.5 w-3.5 text-[#14B8A6]" />
          🎤 Voice Message
          {totalDuration > 0 ? ` (${formatDuration(totalDuration)})` : ""}
        </span>
        <span
          className={`rounded-full px-2 py-0.5 text-[10px] font-medium ${
            statusInfo.tone === "teal"
              ? "bg-teal-50 text-teal-800"
              : statusInfo.tone === "amber"
              ? "bg-amber-50 text-amber-800"
              : "bg-rose-50 text-rose-700"
          }`}
        >
          {statusInfo.text}
        </span>
      </div>

      {hasStoredMedia ? (
        <div className="flex items-center gap-2.5">
          <button
            type="button"
            onClick={handleTogglePlay}
            disabled={loadingAudio}
            aria-label={playing ? "Pause voice message" : "Play voice message"}
            className="flex h-8 w-8 shrink-0 items-center justify-center rounded-full bg-[#101828] text-white hover:bg-[#1D2939] disabled:opacity-50"
          >
            {loadingAudio ? (
              <Loader2 className="h-3.5 w-3.5 animate-spin" />
            ) : playing ? (
              <Pause className="h-3.5 w-3.5" />
            ) : (
              <Play className="h-3.5 w-3.5 ml-0.5" />
            )}
          </button>

          <div className="flex-1">
            <div className="h-1.5 w-full overflow-hidden rounded-full bg-[#E4E7EC]">
              <div
                className="h-full bg-[#14B8A6] transition-all"
                style={{ width: `${progressPct}%` }}
              />
            </div>
            <div className="mt-1 flex justify-between text-[10px] text-[#667085]">
              <span>{formatDuration(currentTime)}</span>
              <span>{totalDuration > 0 ? formatDuration(totalDuration) : "--:--"}</span>
            </div>
          </div>

          <audio
            ref={audioRef}
            preload="none"
            onLoadedMetadata={(e) => {
              const d = e.currentTarget.duration;
              if (Number.isFinite(d) && d > 0) setTotalDuration(d);
            }}
            onTimeUpdate={(e) => setCurrentTime(e.currentTarget.currentTime)}
            onEnded={() => {
              setPlaying(false);
              setCurrentTime(0);
            }}
            onError={async () => {
              setPlaying(false);
              if (signedUrl && Date.now() >= expiresAt) {
                const fresh = await fetchSignedUrl();
                if (fresh && audioRef.current) {
                  audioRef.current.src = fresh;
                }
              }
            }}
          />
        </div>
      ) : (
        <p className="text-[11px] text-[#667085]">
          Audio recording is not available for this message.
        </p>
      )}

      {processingStatus === "transcription_failed" && hasStoredMedia && (
        <button
          type="button"
          onClick={handleRetryTranscription}
          disabled={retrying}
          className="mt-2 inline-flex items-center gap-1 rounded-md border border-[#D0D5DD] bg-white px-2 py-1 text-[11px] font-medium text-[#344054] hover:bg-[#F2F4F7] disabled:opacity-50"
        >
          {retrying ? (
            <Loader2 className="h-3 w-3 animate-spin" />
          ) : (
            <RefreshCw className="h-3 w-3" />
          )}
          Retry Transcription
        </button>
      )}

      {mediaError && <p className="mt-1.5 text-[11px] text-rose-600">{mediaError}</p>}
    </div>
  );
}
