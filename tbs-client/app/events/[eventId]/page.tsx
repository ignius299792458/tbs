"use client";

import { Suspense } from "react";
import { useParams } from "next/navigation";
import { EventDetailView } from "@/components/EventDetailView";
import { Skeleton } from "@/components/ui/skeleton";

function EventDetailContent() {
  const params = useParams<{ eventId: string }>();
  const eventId = Array.isArray(params.eventId)
    ? params.eventId[0]
    : params.eventId;

  if (!eventId) return null;
  return <EventDetailView eventId={eventId} />;
}

function EventDetailFallback() {
  return (
    <div className="space-y-6">
      <Skeleton className="h-8 w-36" />
      <Skeleton className="h-24 w-full" />
      <div className="grid gap-6 lg:grid-cols-3">
        <div className="space-y-3 lg:col-span-2">
          <Skeleton className="h-24 w-full" />
          <Skeleton className="h-24 w-full" />
          <Skeleton className="h-24 w-full" />
        </div>
        <Skeleton className="h-60 w-full" />
      </div>
    </div>
  );
}

export default function EventDetailPage() {
  return (
    <Suspense fallback={<EventDetailFallback />}>
      <EventDetailContent />
    </Suspense>
  );
}
