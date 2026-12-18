"use client";

import { useState, type FormEvent } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { AlertCircle, ArrowRight, Loader2, Search } from "lucide-react";
import { BookingStatusBadge } from "@/components/StatusBadge";
import { Alert, AlertDescription } from "@/components/ui/alert";
import { Button } from "@/components/ui/button";
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Separator } from "@/components/ui/separator";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { lookupBookingsByContact } from "@/lib/api";
import { formatCurrencyUsd, formatEventDate } from "@/lib/format";
import {
  isValidEmail,
  isValidPhone,
  isValidUuid,
  normalizeEmail,
  normalizePhone,
} from "@/lib/validation";
import type { BookingDto } from "@/types/api";

export function BookingsLookupView() {
  const router = useRouter();
  const [tab, setTab] = useState<"email" | "phone" | "id">("email");
  const [email, setEmail] = useState("");
  const [phone, setPhone] = useState("");
  const [bookingId, setBookingId] = useState("");
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [results, setResults] = useState<BookingDto[] | null>(null);

  async function handleSubmit(e: FormEvent) {
    e.preventDefault();
    setError(null);

    if (tab === "email") {
      if (!isValidEmail(email)) {
        setError("Enter a valid email address.");
        return;
      }
      setLoading(true);
      try {
        const list = await lookupBookingsByContact({
          email: normalizeEmail(email),
        });
        setResults(list);
      } catch (err) {
        setError(err instanceof Error ? err.message : "Lookup failed.");
      } finally {
        setLoading(false);
      }
      return;
    }

    if (tab === "phone") {
      if (!isValidPhone(phone)) {
        setError(
          "Enter a valid phone number (7–15 digits, optional leading +).",
        );
        return;
      }
      setLoading(true);
      try {
        const list = await lookupBookingsByContact({
          phone: normalizePhone(phone),
        });
        setResults(list);
      } catch (err) {
        setError(err instanceof Error ? err.message : "Lookup failed.");
      } finally {
        setLoading(false);
      }
      return;
    }

    if (!isValidUuid(bookingId)) {
      setError("Enter a valid booking UUID.");
      return;
    }
    router.push(`/bookings/${bookingId.trim()}`);
  }

  return (
    <div className="space-y-6">
      <div className="space-y-1">
        <h1 className="text-2xl font-bold tracking-tight sm:text-3xl">
          Find Your Booking
        </h1>
        <p className="text-sm text-muted-foreground">
          No login required — search using the email address, phone number, or
          booking ID from your reservation.
        </p>
      </div>

      <Card>
        <CardHeader>
          <CardTitle className="text-base">Lookup Reservations</CardTitle>
          <CardDescription>
            Returns up to 50 recent reservations matching your contact info.
          </CardDescription>
        </CardHeader>
        <CardContent>
          <Tabs
            value={tab}
            onValueChange={(value) => {
              setTab(value as "email" | "phone" | "id");
              setError(null);
            }}
          >
            <TabsList className="grid w-full max-w-sm grid-cols-3">
              <TabsTrigger value="email">Email</TabsTrigger>
              <TabsTrigger value="phone">Phone</TabsTrigger>
              <TabsTrigger value="id">Booking ID</TabsTrigger>
            </TabsList>

            <form onSubmit={handleSubmit} className="mt-4 space-y-4">
              <TabsContent value="email" className="mt-0 space-y-1.5">
                <Label htmlFor="lookup-email">Email Address</Label>
                <Input
                  id="lookup-email"
                  type="email"
                  placeholder="buyer@example.com"
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                />
              </TabsContent>

              <TabsContent value="phone" className="mt-0 space-y-1.5">
                <Label htmlFor="lookup-phone">Phone Number</Label>
                <Input
                  id="lookup-phone"
                  type="tel"
                  placeholder="+1 555 234 5678"
                  value={phone}
                  onChange={(e) => setPhone(e.target.value)}
                />
              </TabsContent>

              <TabsContent value="id" className="mt-0 space-y-1.5">
                <Label htmlFor="lookup-id">Booking UUID</Label>
                <Input
                  id="lookup-id"
                  type="text"
                  placeholder="xxxxxxxx-xxxx-xxxx-xxxx-xxxxxxxxxxxx"
                  className="font-mono text-xs"
                  value={bookingId}
                  onChange={(e) => setBookingId(e.target.value)}
                />
              </TabsContent>

              {error && (
                <Alert variant="destructive">
                  <AlertCircle className="h-4 w-4" />
                  <AlertDescription>{error}</AlertDescription>
                </Alert>
              )}

              <Button type="submit" disabled={loading}>
                {loading ? (
                  <Loader2 className="h-4 w-4 animate-spin" />
                ) : (
                  <Search className="h-4 w-4" />
                )}
                {tab === "id" ? "Open Booking" : "Search Bookings"}
              </Button>
            </form>
          </Tabs>
        </CardContent>
      </Card>

      {results !== null && (
        <div className="space-y-3">
          <h2 className="text-sm font-semibold text-muted-foreground">
            {results.length} reservation{results.length === 1 ? "" : "s"} found
          </h2>

          {results.length === 0 ? (
            <Card>
              <CardContent className="p-6 text-center text-sm text-muted-foreground">
                No bookings matched that contact info.
              </CardContent>
            </Card>
          ) : (
            <div className="space-y-3">
              {results.map((booking) => {
                const ticketCount = booking.items.reduce(
                  (sum, item) => sum + item.quantity,
                  0,
                );
                return (
                  <Card key={booking.id}>
                    <CardContent className="flex flex-col gap-3 p-4 sm:flex-row sm:items-center sm:justify-between">
                      <div className="space-y-1">
                        <div className="flex flex-wrap items-center gap-2">
                          <BookingStatusBadge status={booking.status} />
                          <span className="font-mono text-xs text-muted-foreground">
                            {booking.id}
                          </span>
                        </div>
                        <div className="text-sm">
                          <span className="font-medium">
                            {ticketCount} ticket{ticketCount === 1 ? "" : "s"}
                          </span>{" "}
                          ·{" "}
                          <span className="font-semibold tabular-nums">
                            {formatCurrencyUsd(booking.totalCents)} USD
                          </span>
                        </div>
                        <div className="text-xs text-muted-foreground">
                          Created {formatEventDate(booking.createdAt)}
                        </div>
                      </div>

                      <Separator className="sm:hidden" />

                      <Button size="sm" variant="outline">
                        <Link
                          href={`/bookings/${booking.id}`}
                          className="flex flex-row gap-1 items-center"
                        >
                          View Details
                          <ArrowRight className="h-4 w-4" />
                        </Link>
                      </Button>
                    </CardContent>
                  </Card>
                );
              })}
            </div>
          )}
        </div>
      )}
    </div>
  );
}
