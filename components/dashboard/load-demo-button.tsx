"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { Loader2, Sparkles } from "lucide-react";
import { Button } from "@/components/ui/button";

export function LoadDemoButton({ label = "Load Demo Leads" }: { label?: string }) {
  const router = useRouter();
  const [loading, setLoading] = useState(false);

  async function handleClick() {
    setLoading(true);
    try {
      const res = await fetch("/api/demo/load", { method: "POST" });
      if (res.ok) {
        router.refresh();
      }
    } finally {
      setLoading(false);
    }
  }

  return (
    <Button variant="outline" size="sm" onClick={handleClick} disabled={loading}>
      {loading ? (
        <>
          <Loader2 className="h-3.5 w-3.5 animate-spin" />
          Seeding...
        </>
      ) : (
        <>
          <Sparkles className="h-3.5 w-3.5 text-[#14B8A6]" />
          {label}
        </>
      )}
    </Button>
  );
}
