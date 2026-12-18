import { useCallback, useEffect, useRef, useState, type Dispatch, type SetStateAction } from "react";
import type { CartPreview } from "@/shared/dto";
import type { PromoQuote } from "@/shared/promo";
import { api, ApiError } from "@/client/lib/api";
import { toCartRequestItem, type CartSnapshot } from "@/client/lib/cart";

const PROMO_PREVIEW_PATH = "/api/store/cart/preview";
const PROMO_EMPTY_INPUT_MESSAGE = "Enter a promo code, or leave the box empty to pay the normal price.";
const PROMO_APPLY_NOT_APPLICABLE_MESSAGE = "That code cannot be applied to this order.";
const PROMO_REVALIDATE_NOT_APPLICABLE_MESSAGE = "That code can no longer be applied to this cart.";
const PROMO_APPLY_FALLBACK_MESSAGE = "We could not check that code. Check your connection and try again.";
const PROMO_REVALIDATION_FALLBACK_MESSAGE =
  "We could not recheck that promo code, so it was removed. Check your connection and try applying it again.";

interface PromoTransition {
  validatedSignature: string | null;
  quote: PromoQuote | null;
  codeInput?: string;
  errorText: string | null;
}

export interface CheckoutPromoController {
  promoCodeInput: string;
  setPromoCodeInput: Dispatch<SetStateAction<string>>;
  promoQuote: PromoQuote | null;
  promoErrorText: string | null;
  applyingPromo: boolean;
  applyPromo: () => Promise<void>;
  removePromo: () => void;
}

function promoCheckFailureMessage(reason: unknown, fallback: string): string {
  return reason instanceof ApiError ? reason.message : fallback;
}

function promoSignature(code: string, itemsKey: string): string {
  return code + "|" + itemsKey;
}

function promoPreviewOptions(items: readonly CartSnapshot[], promoCode: string, signal?: AbortSignal) {
  return {
    method: "POST" as const,
    signal,
    body: {
      items: items.map(toCartRequestItem),
      promoCode,
    },
  };
}

function acceptedPromoTransition(quote: PromoQuote, signature: string, codeInput?: string): PromoTransition {
  return { validatedSignature: signature, quote, codeInput, errorText: null };
}

function rejectedPromoTransition(errorText: string): PromoTransition {
  return { validatedSignature: null, quote: null, errorText };
}

function promoFailureTransition(reason: unknown, fallback: string): PromoTransition {
  return rejectedPromoTransition(promoCheckFailureMessage(reason, fallback));
}

export function useCheckoutPromo(items: readonly CartSnapshot[], itemsKey: string): CheckoutPromoController {
  const [promoCodeInput, setPromoCodeInput] = useState("");
  const [promoQuote, setPromoQuote] = useState<PromoQuote | null>(null);
  const [promoErrorText, setPromoErrorText] = useState<string | null>(null);
  const [applyingPromo, setApplyingPromo] = useState(false);
  // Keep the latest cart lines reachable from the promo effect without refetching
  // whenever the array identity changes; itemsKey captures the fields the request uses.
  const cartItemsRef = useRef(items);
  cartItemsRef.current = items;
  const validatedPromoRef = useRef<string | null>(null);
  const appliedPromoCode = promoQuote?.code ?? null;

  const commitPromo = useCallback((transition: PromoTransition): void => {
    validatedPromoRef.current = transition.validatedSignature;
    setPromoQuote(transition.quote);
    if (transition.codeInput !== undefined) {
      setPromoCodeInput(transition.codeInput);
    }
    setPromoErrorText(transition.errorText);
  }, []);

  // The server owns every discount calculation. When the cart or the applied code
  // changes, ask it again instead of trusting an old summary.
  useEffect(() => {
    if (!appliedPromoCode) {
      return;
    }
    const signature = promoSignature(appliedPromoCode, itemsKey);
    // applyPromo already validated this exact code against this exact cart.
    if (validatedPromoRef.current === signature) {
      return;
    }
    const promoCode = appliedPromoCode;
    const controller = new AbortController();
    async function revalidatePromo(): Promise<void> {
      try {
        const body = await api<CartPreview>(
          PROMO_PREVIEW_PATH,
          promoPreviewOptions(cartItemsRef.current, promoCode, controller.signal),
        );
        if (controller.signal.aborted) {
          return;
        }
        if (!body.promo) {
          commitPromo(rejectedPromoTransition(body.promoError ?? PROMO_REVALIDATE_NOT_APPLICABLE_MESSAGE));
          return;
        }
        commitPromo(acceptedPromoTransition(body.promo, signature));
      } catch (reason: unknown) {
        if (controller.signal.aborted) {
          return;
        }
        commitPromo(promoFailureTransition(reason, PROMO_REVALIDATION_FALLBACK_MESSAGE));
      }
    }
    void revalidatePromo();
    return () => controller.abort();
  }, [itemsKey, appliedPromoCode, commitPromo]);

  async function applyPromo(): Promise<void> {
    const raw = promoCodeInput.trim().toUpperCase();
    if (!raw) {
      commitPromo(rejectedPromoTransition(PROMO_EMPTY_INPUT_MESSAGE));
      return;
    }
    setApplyingPromo(true);
    setPromoErrorText(null);
    try {
      const body = await api<CartPreview>(PROMO_PREVIEW_PATH, promoPreviewOptions(items, raw));
      if (!body.promo) {
        commitPromo(rejectedPromoTransition(body.promoError ?? PROMO_APPLY_NOT_APPLICABLE_MESSAGE));
        return;
      }
      commitPromo(acceptedPromoTransition(body.promo, promoSignature(body.promo.code, itemsKey), body.promo.code));
    } catch (reason: unknown) {
      commitPromo(promoFailureTransition(reason, PROMO_APPLY_FALLBACK_MESSAGE));
    } finally {
      setApplyingPromo(false);
    }
  }

  function removePromo(): void {
    commitPromo({ validatedSignature: null, quote: null, codeInput: "", errorText: null });
  }

  return {
    promoCodeInput,
    setPromoCodeInput,
    promoQuote,
    promoErrorText,
    applyingPromo,
    applyPromo,
    removePromo,
  };
}
