"use client";

import React, { useState, useEffect } from "react";
import { loadStripe } from "@stripe/stripe-js";
import {
  Elements,
  PaymentElement,
  useStripe,
  useElements,
} from "@stripe/react-stripe-js";
import { IoClose, IoAlertCircle, IoCardOutline, IoQrCodeOutline } from "react-icons/io5";
import { useLenis } from "@/app/providers/lenis-provider";
import { PayUCheckout } from "../payments/payu-checkout";
import { clearCachedCurrency } from "@/lib/geo-utils";
import {
  BUNDLE_ADDITIONAL_DISCOUNT_PERCENT,
  STANDARD_BUNDLE_DISCOUNT_PERCENT,
  YEAR_END_DISCOUNT_PERCENT,
  calculateOrderDiscounts,
} from "@/lib/pricing/discounts";
const stripePromise = loadStripe(process.env.NEXT_PUBLIC_STRIPE_PUBLISHABLE_KEY || "");

interface ServiceItem {
  title: string;
  amount: number;
  description: string;
}

interface PaymentModalProps {
  isOpen: boolean;
  onClose: () => void;
  /** Accept an array of services for multi-service checkout */
  services: ServiceItem[];
  /** The currency to display and charge in: USD | AED | INR */
  currency: string;
}

export default function PaymentModal({ isOpen, onClose, services, currency }: PaymentModalProps) {
  const [firstName, setFirstName] = useState("");
  const [lastName, setLastName] = useState("");
  const [candidateEmail, setCandidateEmail] = useState("");
  const [candidatePhone, setCandidatePhone] = useState("");
  const [clientSecret, setClientSecret] = useState<string | null>(null);
  const [payuData, setPayuData] = useState<{ paymentUrl: string; metadata: Record<string, string> } | null>(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const isIndianUser = currency.toUpperCase() === "INR" || currency === "₹";
  const selectedGateway = isIndianUser ? "PAYU" : "STRIPE";
  const { lenis } = useLenis();
  
  const discountBreakdown = calculateOrderDiscounts(services);
  const subtotalAmount = discountBreakdown.originalSubtotal;
  const yearEndDiscount = discountBreakdown.yearEndDiscount;
  const bundleDiscount = discountBreakdown.bundleDiscount;
  const totalDiscount = discountBreakdown.totalDiscount;
  const totalAmount = discountBreakdown.finalTotal;
  const isMulti = services.length > 1;
  const displayTitle =
    services.length === 1
      ? services[0].title
      : `${services.length} Services`;

  // Reset states when modal closes or services change
  useEffect(() => {
    if (!isOpen) {
      setFirstName("");
      setLastName("");
      setCandidateEmail("");
      setCandidatePhone("");
      setClientSecret(null);
      setPayuData(null);
      setError(null);
      setLoading(false);
    }
  }, [isOpen, services]);

  // Prevent background scrolling when modal is open
  useEffect(() => {
    if (isOpen) {
      document.body.style.overflow = "hidden";
      if (lenis) lenis.stop();
    } else {
      document.body.style.overflow = "";
      if (lenis) lenis.start();
    }
    return () => {
      document.body.style.overflow = "";
      if (lenis) lenis.start();
    };
  }, [isOpen, lenis]);

  if (!isOpen || services.length === 0) return null;

  const handleInitPayment = async (e: React.FormEvent) => {
    e.preventDefault();

    const candidateName = `${firstName.trim()} ${lastName.trim()}`;
    const nameClean = candidateName.trim();
    const emailClean = candidateEmail.trim();
    const phoneClean = candidatePhone.trim();
    const phoneDigits = phoneClean.replace(/\D/g, "");
    const emailRegex = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
    const phoneRegex = /^\+?[0-9\s\-\(\)\.]{6,20}$/;

    if (!firstName.trim()) {
      setError("Please enter your first name.");
      return;
    }
    if (!lastName.trim()) {
      setError("Please enter your last name (surname).");
      return;
    }
    if (nameClean.length < 3 || !/\p{L}/u.test(nameClean)) {
      setError("Please enter a valid full name.");
      return;
    }

    if (!emailClean || !emailRegex.test(emailClean)) {
      if (emailClean.includes("@") && !emailClean.split("@")[1]?.includes(".")) {
        setError("Your email appears to be missing a dot/extension in the domain (e.g. @gmail.com instead of @gmailcom).");
      } else {
        setError("Please enter a valid email address (e.g. name@example.com).");
      }
      return;
    }

    if (!phoneClean || !phoneRegex.test(phoneClean) || phoneDigits.length < 6 || phoneDigits.length > 15) {
      setError("Please enter a valid WhatsApp phone number with country code (e.g. +1 555 123 4567 or +91 93811 50341).");
      return;
    }

    setLoading(true);
    setError(null);

    try {
      const response = await fetch("/api/checkout", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          serviceNames: services.map((s) => s.title),
          candidateName: `${firstName.trim()} ${lastName.trim()}`,
          candidateEmail,
          candidatePhone,
          currency,
          paymentGateway: selectedGateway,
        }),
      });

      const data = await response.json();

      if (!response.ok) {
        if (data.code === "CURRENCY_MISMATCH") {
          clearCachedCurrency();
          setError(data.error || "Currency mismatch detected. Refreshing updated pricing...");
          setTimeout(() => {
            window.location.reload();
          }, 1800);
          return;
        }
        throw new Error(data.error || "Failed to initialize payment session.");
      }

      if (selectedGateway === "PAYU") {
        setPayuData({
          paymentUrl: data.paymentUrl,
          metadata: data.gatewayMetadata,
        });
      } else {
        setClientSecret(data.clientSecret);
      }
    } catch (err: any) {
      console.error(err);
      setError(err.message || "Something went wrong. Please try again.");
    } finally {
      setLoading(false);
    }
  };

  const appearance = {
    theme: "stripe" as const,
    variables: {
      colorPrimary: "#5a58ab",
      colorBackground: "#ffffff",
      colorText: "#252e3d",
      colorDanger: "#df1b41",
      fontFamily: "Raleway, sans-serif",
      spacingUnit: "4px",
      borderRadius: "12px",
    },
  };

  const options = {
    clientSecret: clientSecret || undefined,
    appearance,
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-4">
      {/* Backdrop */}
      <div
        className="absolute inset-0 bg-black/40 backdrop-blur-sm transition-opacity"
        onClick={onClose}
      />

      {/* Modal Container */}
      <div className="relative bg-white w-full max-w-lg rounded-3xl shadow-[0_24px_50px_-12px_rgba(37,55,77,0.15)] border border-[#e6eefc] overflow-hidden transform transition-all flex flex-col max-h-[90vh]">
        {/* Header */}
        <div className="p-6 pb-3 border-b border-gray-100 flex justify-between items-start bg-[#fcfdfe]">
          <div>
            <h3
              className="text-xl font-bold text-[#252e3d] mt-1.5"
              style={{ fontFamily: "Crimson Text, serif" }}
            >
              {displayTitle}
            </h3>
            {isMulti && (
              <p className="text-xs text-gray-400 mt-0.5">
                {services.length} services selected
              </p>
            )}
          </div>
          <button
            onClick={onClose}
            className="text-gray-400 hover:text-gray-600 hover:bg-gray-100 p-2 rounded-full transition-colors"
          >
            <IoClose className="w-5 h-5" />
          </button>
        </div>

        {/* Scrollable Content */}
        <div data-lenis-prevent className="p-6 overflow-y-auto flex-grow">
          {error && (
            <div className="mb-5 p-4 bg-red-50 border-l-4 border-red-500 rounded-xl text-red-700 text-sm flex items-start gap-2.5">
              <IoAlertCircle className="w-5 h-5 flex-shrink-0 mt-0.5" />
              <span>{error}</span>
            </div>
          )}

          {payuData ? (
            <PayUCheckout
              paymentUrl={payuData.paymentUrl}
              metadata={payuData.metadata}
              onCancel={() => setPayuData(null)}
            />
          ) : !clientSecret ? (
            // Stage 1: Collect Name & Email
            <form onSubmit={handleInitPayment} className="space-y-4">
              <p className="text-sm text-gray-600 leading-relaxed">
                Before proceeding to secure checkout, please provide your billing
                details to associate your payment.
              </p>

              <div className="flex gap-3">
                <div className="flex-1">
                  <label className="block text-xs font-semibold text-gray-500 uppercase tracking-wider mb-1.5">
                    First Name <span className="text-sm font-bold ml-0.5">*</span>
                  </label>
                  <input
                    type="text"
                    required
                    value={firstName}
                    onChange={(e) => setFirstName(e.target.value)}
                    placeholder="e.g. Jane"
                    className="w-full px-4 py-3 rounded-xl border border-gray-200 focus:outline-none focus:ring-2 focus:ring-[#5a58ab]/20 focus:border-[#5a58ab] transition-all placeholder:text-gray-300 text-sm text-[#252e3d]"
                  />
                </div>
                <div className="flex-1">
                  <label className="block text-xs font-semibold text-gray-500 uppercase tracking-wider mb-1.5">
                    Last Name <span className="text-sm font-bold ml-0.5">*</span>
                  </label>
                  <input
                    type="text"
                    required
                    value={lastName}
                    onChange={(e) => setLastName(e.target.value)}
                    placeholder="e.g. Doe"
                    className="w-full px-4 py-3 rounded-xl border border-gray-200 focus:outline-none focus:ring-2 focus:ring-[#5a58ab]/20 focus:border-[#5a58ab] transition-all placeholder:text-gray-300 text-sm text-[#252e3d]"
                  />
                </div>
              </div>

              <div>
                <label className="block text-xs font-semibold text-gray-500 uppercase tracking-wider mb-1.5">
                  Email Address <span className="text-sm font-bold ml-0.5">*</span>
                </label>
                <input
                  type="email"
                  required
                  value={candidateEmail}
                  onChange={(e) => setCandidateEmail(e.target.value)}
                  placeholder="e.g. jane.doe@example.com"
                  className="w-full px-4 py-3 rounded-xl border border-gray-200 focus:outline-none focus:ring-2 focus:ring-[#5a58ab]/20 focus:border-[#5a58ab] transition-all placeholder:text-gray-300 text-sm text-[#252e3d]"
                />
              </div>

              <div>
                <label className="block text-xs font-semibold text-gray-500 uppercase tracking-wider mb-1.5">
                  WhatsApp Number <span className="text-sm font-bold ml-0.5">*</span>
                </label>
                <input
                  type="tel"
                  required
                  pattern="^\+?[0-9\s\-\(\)\.]{6,20}$"
                  title="Please enter a valid phone number with digits and country code (e.g. +1 555 123 4567 or +44 7911 123456)"
                  value={candidatePhone}
                  onChange={(e) => setCandidatePhone(e.target.value)}
                  placeholder="e.g. +1 555 123 4567"
                  className="w-full px-4 py-3 rounded-xl border border-gray-200 focus:outline-none focus:ring-2 focus:ring-[#5a58ab]/20 focus:border-[#5a58ab] transition-all placeholder:text-gray-300 text-sm text-[#252e3d]"
                />
              </div>

              <div className="pt-2">
              </div>

              {/* Order Summary */}
              <div className="bg-[#fcfdfe] border border-[#e8effd] p-4 rounded-2xl mt-2">
                <div className="flex items-center justify-between gap-2 mb-3">
                  <p className="text-xs font-semibold text-gray-400 uppercase tracking-wider">
                    Order Summary
                  </p>
                  {discountBreakdown.yearEndActive && totalDiscount > 0 && (
                    <span className="text-[10px] uppercase font-extrabold tracking-wider px-2.5 py-0.5 rounded-full bg-amber-50 text-amber-900 border border-amber-300">
                      Year-End {discountBreakdown.totalDiscountPercent}% OFF Applied
                    </span>
                  )}
                </div>

                {/* Line items + discount breakdown (shown whenever multi-service OR any discount applies) */}
                {(isMulti || totalDiscount > 0) && (
                  <div className="space-y-2 mb-3 pb-3 border-b border-gray-100">
                    {services.map((s) => (
                      <div key={s.title} className="flex justify-between items-center">
                        <span className="text-sm text-gray-600 truncate mr-4">{s.title}</span>
                        <span className="text-sm font-semibold text-[#252e3d] shrink-0">
                          {currency} {s.amount.toLocaleString()}
                        </span>
                      </div>
                    ))}

                    {yearEndDiscount > 0 && (
                      <div className="flex justify-between items-center pt-1">
                        <span className="text-sm text-emerald-700 font-medium flex items-center gap-1.5 flex-wrap">
                          <span>Year-End Discount ({YEAR_END_DISCOUNT_PERCENT}%)</span>
                        </span>
                        <span className="text-sm font-semibold text-emerald-700 shrink-0">
                          - {currency} {yearEndDiscount.toLocaleString(undefined, { maximumFractionDigits: 2 })}
                        </span>
                      </div>
                    )}

                    {bundleDiscount > 0 && (
                      <div className="flex justify-between items-center pt-1">
                        <span className="text-sm text-emerald-700 font-medium flex items-center gap-1.5 flex-wrap">
                          <span>
                            {discountBreakdown.yearEndActive
                              ? `Extra 4+ Services Bonus (+${BUNDLE_ADDITIONAL_DISCOUNT_PERCENT}%)`
                              : `Bundle discount (${STANDARD_BUNDLE_DISCOUNT_PERCENT}%)`}
                          </span>
                          <span className="text-[10px] uppercase font-extrabold tracking-wider px-2 py-0.5 rounded-full bg-emerald-100 text-emerald-900 border border-emerald-300">
                            {discountBreakdown.yearEndActive ? "4+ Services" : "Limited Time"}
                          </span>
                        </span>
                        <span className="text-sm font-semibold text-emerald-700 shrink-0">
                          - {currency} {bundleDiscount.toLocaleString(undefined, { maximumFractionDigits: 2 })}
                        </span>
                      </div>
                    )}
                  </div>
                )}

                <div className="flex items-center justify-between">
                  <div>
                    <span className="text-[10px] sm:text-xs text-gray-400 block whitespace-nowrap">
                      {isMulti ? "Total Amount:" : "Amount:"}
                    </span>
                    <div className="flex items-baseline gap-2">
                      <span className="text-xl sm:text-2xl font-bold text-[#252e3d] whitespace-nowrap">
                        {currency} {totalAmount.toLocaleString(undefined, { maximumFractionDigits: 2 })}
                      </span>
                      {totalDiscount > 0 && (
                        <span className="text-xs text-gray-400 line-through whitespace-nowrap">
                          {currency} {subtotalAmount.toLocaleString()}
                        </span>
                      )}
                    </div>
                    {totalDiscount > 0 && (
                      <span className="text-[11px] font-semibold text-emerald-700 block mt-0.5">
                        You save {currency} {totalDiscount.toLocaleString()} ({discountBreakdown.totalDiscountPercent}% off)
                      </span>
                    )}
                  </div>
                  <button
                    type="submit"
                    disabled={loading}
                    className="bg-[#5a58ab] hover:bg-[#4a489b] text-white px-4 sm:px-6 py-2.5 sm:py-3 rounded-xl text-xs sm:text-sm font-semibold transition-all disabled:opacity-50 flex items-center gap-1.5 shadow-sm whitespace-nowrap"
                  >
                    {loading ? (
                      <>
                        <div className="animate-spin rounded-full h-3 w-3 sm:h-4 sm:w-4 border-2 border-white border-t-transparent"></div>
                        Processing...
                      </>
                    ) : (
                      "Proceed to Payment"
                    )}
                  </button>
                </div>
              </div>
            </form>
          ) : (
            // Stage 2: Render Stripe Checkout Form
            <Elements stripe={stripePromise} options={options}>
              <CheckoutForm totalAmount={totalAmount} clientSecret={clientSecret} currency={currency} />
            </Elements>
          )}
        </div>
      </div>
    </div>
  );
}

// Inner checkout form
interface CheckoutFormProps {
  totalAmount: number;
  clientSecret: string;
  currency: string;
}

function CheckoutForm({ totalAmount, clientSecret, currency }: CheckoutFormProps) {
  const stripe = useStripe();
  const elements = useElements();
  const [errorMessage, setErrorMessage] = useState<string | null>(null);
  const [processing, setProcessing] = useState(false);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();

    if (!stripe || !elements) return;

    setProcessing(true);
    setErrorMessage(null);

    const siteUrl = process.env.NEXT_PUBLIC_SITE_URL || window.location.origin;

    const { error } = await stripe.confirmPayment({
      elements,
      confirmParams: {
        return_url: `${siteUrl}/payment/success`,
      },
    });

    if (error) {
      if (error.type === "card_error") {
        let msg = error.message || "Your card was declined or could not be processed.";
        msg += " Please try using a different card or contact your bank. Some regional cards may not be supported by our global processor.";
        setErrorMessage(msg);
      } else if (error.type === "validation_error") {
        setErrorMessage(error.message || "Please check the payment details provided.");
      } else {
        setErrorMessage("Payment could not be completed or was canceled. Please try again or use a different payment method.");
      }
    }

    setProcessing(false);
  };

  return (
    <form onSubmit={handleSubmit} className="space-y-6">
      <PaymentElement />

      {errorMessage && (
        <div className="p-3.5 bg-red-50 border-l-4 border-red-500 rounded-xl text-red-700 text-sm flex items-start gap-2">
          <IoAlertCircle className="w-5 h-5 flex-shrink-0 mt-0.5" />
          <span>{errorMessage}</span>
        </div>
      )}

      <button
        disabled={processing || !stripe || !elements}
        className="w-full bg-[#5a58ab] hover:bg-[#4a489b] text-white py-3.5 px-4 rounded-xl font-semibold transition-all disabled:opacity-50 flex items-center justify-center gap-2 shadow-md hover:shadow-lg"
      >
        {processing ? (
          <>
            <div className="animate-spin rounded-full h-5 w-5 border-2 border-white border-t-transparent"></div>
            Processing Secure Payment...
          </>
        ) : (
                  `Pay ${currency} ${totalAmount.toLocaleString()}`
        )}
      </button>
    </form>
  );
}
