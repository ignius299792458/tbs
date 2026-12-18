"use client";

import { Minus, Plus } from "lucide-react";
import { TierBadge } from "@/components/StatusBadge";
import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
import { MAX_TICKETS_PER_TIER } from "@/lib/api";
import { formatCurrencyUsd } from "@/lib/format";
import { cn } from "@/lib/utils";
import type { TicketTierDto } from "@/types/api";

interface TierSelectorProps {
  tiers: TicketTierDto[];
  quantities: Record<string, number>;
  onChangeQuantity: (tierId: string, nextQty: number) => void;
  disabled?: boolean;
}

export function TierSelector({
  tiers,
  quantities,
  onChangeQuantity,
  disabled = false,
}: TierSelectorProps) {
  return (
    <div className="space-y-3">
      {tiers.map((tier) => {
        const selectedQty = quantities[tier.id] ?? 0;
        const maxSelectable = Math.min(
          MAX_TICKETS_PER_TIER,
          tier.availableQuantity,
        );
        const soldOut = tier.availableQuantity <= 0;

        return (
          <Card
            key={tier.id}
            className={cn(
              "transition-colors",
              selectedQty > 0 && "border-primary/60 ring-1 ring-primary/20",
              soldOut && "opacity-65",
            )}
          >
            <CardContent className="flex flex-col gap-4 p-4 sm:flex-row sm:items-center sm:justify-between">
              <div className="space-y-1">
                <div className="flex items-center gap-2">
                  <span className="font-semibold">{tier.name}</span>
                  <TierBadge code={tier.code} />
                </div>
                <div className="flex flex-wrap items-center gap-x-3 gap-y-1 text-sm text-muted-foreground">
                  <span className="font-semibold text-foreground">
                    {formatCurrencyUsd(tier.priceCents)} USD
                  </span>
                  <span>
                    {soldOut ? (
                      "Sold out"
                    ) : (
                      <>
                        <span className="text-red-700 font-bold">
                          {tier.availableQuantity}
                        </span>{" "}
                        of {tier.totalQuantity} available
                      </>
                    )}
                  </span>
                  {!soldOut && (
                    <span className="text-xs">
                      (Max {MAX_TICKETS_PER_TIER} per booking)
                    </span>
                  )}
                </div>
              </div>

              <div className="flex items-center gap-2 self-end sm:self-center">
                <Button
                  type="button"
                  variant="outline"
                  size="icon"
                  disabled={disabled || selectedQty <= 0}
                  onClick={() =>
                    onChangeQuantity(tier.id, Math.max(0, selectedQty - 1))
                  }
                  aria-label={`Decrease ${tier.name} quantity`}
                >
                  <Minus className="h-4 w-4" />
                </Button>

                <span
                  className="w-8 text-center text-sm font-semibold tabular-nums"
                  aria-live="polite"
                >
                  {selectedQty}
                </span>

                <Button
                  type="button"
                  variant="outline"
                  size="icon"
                  disabled={disabled || soldOut || selectedQty >= maxSelectable}
                  onClick={() =>
                    onChangeQuantity(
                      tier.id,
                      Math.min(maxSelectable, selectedQty + 1),
                    )
                  }
                  aria-label={`Increase ${tier.name} quantity`}
                >
                  <Plus className="h-4 w-4" />
                </Button>
              </div>
            </CardContent>
          </Card>
        );
      })}
    </div>
  );
}
