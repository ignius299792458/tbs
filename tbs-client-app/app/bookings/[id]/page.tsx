"use client";

import { Suspense } from "react";
import { useParams } from "next/navigation";
import { BookingDetailsView } from "@/components/BookingDetailsView";
import { Skeleton } from "@/components/ui/skeleton";

function BookingDetailContent() {
  const params = useParams<{ id: string }>();
  const id = Array.isArray(params.id) ? params.id[0] : params.id;

  if (!id) return null;
  return <BookingDetailsView bookingId={id} />;
}

function BookingDetailFallback() {
  return (
    <div className="space-y-4">
      <Skeleton className="h-8 w-40" />
      <Skeleton className="h-64 w-full" />
      <Skeleton className="h-40 w-full" />
    </div>
  );
}

export default function BookingDetailPage() {
  return (
    <Suspense fallback={<BookingDetailFallback />}>
      <BookingDetailContent />
    </Suspense>
  );
}
