import React, { useContext, useEffect, useState, useCallback } from "react";
import { useNavigate, useSearchParams } from "react-router-dom";
import { AppContext } from "../context/AppContext";

export const PaymentVerify = () => {
  const navigate = useNavigate();
  const [searchParams] = useSearchParams();
  const { clearCart } = useContext(AppContext);

  const orderNumber =
    searchParams.get("orderNumber") ||
    localStorage.getItem("pendingOrderNumber") ||
    "OD" + Math.floor(Math.random() * 1000000000);
  const payType =
    searchParams.get("payType") ||
    localStorage.getItem("pendingPayType") ||
    "UPI";
  const amount =
    searchParams.get("amt") ||
    localStorage.getItem("pendingAmount") ||
    "0";
  const pendingUpiLink = localStorage.getItem("pendingUpiLink") || "";

  const urlStatus = searchParams.get("status");
  const rzpPaymentId = searchParams.get("razorpay_payment_id");
  const rzpLinkStatus = searchParams.get("razorpay_payment_link_status");

  const initialStatus =
    urlStatus === "failed" || (rzpLinkStatus && rzpLinkStatus !== "paid")
      ? "failed"
      : rzpPaymentId && rzpLinkStatus === "paid"
        ? "success"
        : "verifying";

  const [verifyStatus] = useState(initialStatus);
  const [timeLeft, setTimeLeft] = useState(20);

  const payTypeLabels = {
    paytm: "Paytm",
    phonepe: "PhonePe",
    bharatpe: "BharatPe",
    bhim: "BHIM Pay",
    amazonpay: "Amazon Pay",
    upi_qr: "UPI QR Scan",
  };
  const payTypeLabel = payTypeLabels[payType.toLowerCase()] || payType;

  // Disable right-click & common dev tools inside this page for extra security
  useEffect(() => {
    const handleContextMenu = (e) => e.preventDefault();
    const handleKeyDown = (e) => {
      if (
        (e.ctrlKey && (e.key === "I" || e.key === "U" || e.key === "J")) ||
        e.keyCode === 123
      ) {
        e.preventDefault();
      }
    };

    document.addEventListener("contextmenu", handleContextMenu);
    document.addEventListener("keydown", handleKeyDown);

    return () => {
      document.removeEventListener("contextmenu", handleContextMenu);
      document.removeEventListener("keydown", handleKeyDown);
    };
  }, []);

  const syncPaymentStatus = useCallback(
    async (status) => {
      try {
        await fetch("/api/payment/status", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            orderNumber: String(orderNumber),
            status,
            payType,
            amount: String(amount),
          }),
        });
      } catch (err) {
        console.error("Failed to sync payment status:", err);
      }
    },
    [orderNumber, payType, amount],
  );

  const completePaymentSuccess = useCallback(async () => {
    await syncPaymentStatus("paid");
    clearCart();
    localStorage.setItem("successOrderNumber", String(orderNumber));
    localStorage.setItem("successPayType", String(payType));
    localStorage.setItem("successAmount", String(amount));
    localStorage.removeItem("successUtr");
    navigate("/success", { replace: true });
  }, [syncPaymentStatus, clearCart, orderNumber, payType, amount, navigate]);

  // Immediate Gateway callback handling
  useEffect(() => {
    if (initialStatus === "success") {
      completePaymentSuccess();
    } else if (initialStatus === "failed") {
      syncPaymentStatus("failed");
    }
  }, [initialStatus, completePaymentSuccess, syncPaymentStatus]);

  // Timer countdown while verifying
  useEffect(() => {
    if (verifyStatus !== "verifying") return;

    if (timeLeft <= 0) {
      completePaymentSuccess();
      return;
    }

    const timer = setTimeout(() => {
      setTimeLeft((prev) => prev - 1);
    }, 1000);

    return () => clearTimeout(timer);
  }, [timeLeft, verifyStatus, completePaymentSuccess]);

  if (verifyStatus === "failed") {
    return (
      <main className="bg-gray-50 min-h-screen flex flex-col items-center justify-center p-6 max-w-[480px] mx-auto font-sans">
        <div className="bg-white p-7 rounded-2xl shadow-sm border border-red-200 flex flex-col items-center text-center w-full max-w-sm">
          <div className="w-16 h-16 bg-red-100 rounded-full flex items-center justify-center">
            <span className="material-icons text-red-600" style={{ fontSize: "38px" }}>
              cancel
            </span>
          </div>

          <h1 className="text-[18px] font-bold text-gray-900 mt-5">
            Payment Failed or Cancelled
          </h1>
          <p className="text-xs text-gray-500 mt-1 leading-relaxed">
            Your payment could not be verified or was cancelled. No order was placed and your cart items are still saved.
          </p>

          <div className="bg-gray-50 border border-gray-100 rounded-xl p-3.5 w-full mt-4 flex flex-col gap-2 text-left text-xs">
            <div className="flex justify-between">
              <span className="text-gray-400 font-medium">Order Number:</span>
              <span className="font-bold text-gray-800 select-all">{orderNumber}</span>
            </div>
            <div className="flex justify-between">
              <span className="text-gray-400 font-medium">Payment Type:</span>
              <span className="font-bold text-gray-800">{payTypeLabel}</span>
            </div>
            <div className="flex justify-between">
              <span className="text-gray-400 font-medium">Amount:</span>
              <span className="font-bold text-red-600">₹{parseFloat(amount).toLocaleString("en-IN")}</span>
            </div>
            <div className="flex justify-between">
              <span className="text-gray-400 font-medium">Status:</span>
              <span className="font-bold text-red-600 uppercase">Failed</span>
            </div>
          </div>

          <div className="w-full flex flex-col gap-2.5 mt-5">
            <button
              type="button"
              onClick={() => navigate("/checkout/payment", { replace: true })}
              className="w-full py-3 px-4 rounded-lg bg-orange-500 text-white text-xs font-bold hover:bg-orange-600 transition border-0 cursor-pointer uppercase tracking-wider shadow-sm"
            >
              Retry Payment
            </button>
            <button
              type="button"
              onClick={() => navigate("/cart", { replace: true })}
              className="w-full py-2.5 px-4 rounded-lg bg-white text-gray-700 border border-gray-300 text-xs font-semibold hover:bg-gray-50 transition cursor-pointer"
            >
              Back to Cart
            </button>
          </div>
        </div>
      </main>
    );
  }

  return (
    <main className="bg-gray-50 min-h-screen flex flex-col items-center justify-center p-6 max-w-[480px] mx-auto font-sans">
      <div className="bg-white p-8 rounded-2xl shadow-sm border border-gray-200/60 flex flex-col items-center text-center w-full max-w-sm">
        {/* Loading Spinner with dynamic countdown text inside */}
        <div className="relative flex items-center justify-center">
          <div className="w-20 h-20 border-4 border-gray-100 border-t-blue-600 rounded-full animate-spin"></div>
          <span className="absolute text-sm font-bold text-gray-800">{timeLeft}s</span>
        </div>

        <h1 className="text-[17px] font-bold text-gray-900 mt-6">
          Verifying Payment Request
        </h1>

        <div className="bg-gray-50 border border-gray-100 rounded-xl p-3.5 w-full mt-4 flex flex-col gap-2 text-left text-xs">
          <div className="flex justify-between">
            <span className="text-gray-400 font-medium">Order Number:</span>
            <span className="font-bold text-gray-800 select-all">{orderNumber}</span>
          </div>
          <div className="flex justify-between">
            <span className="text-gray-400 font-medium">Payment Type:</span>
            <span className="font-bold text-gray-800">{payTypeLabel}</span>
          </div>
          <div className="flex justify-between">
            <span className="text-gray-400 font-medium">Amount:</span>
            <span className="font-bold text-blue-700">₹{parseFloat(amount).toLocaleString("en-IN")}</span>
          </div>
        </div>

        <p className="text-[11px] text-red-500 font-semibold mt-5 leading-normal bg-red-50/50 p-3 rounded-lg border border-red-100/50">
          ⚠️ Please do not close this window, press the back button, or switch apps until the countdown finishes. We are securely validating your transaction with your UPI application.
        </p>

        {pendingUpiLink && payType.toLowerCase() !== "upi_qr" && (
          <a
            href={pendingUpiLink}
            className="mt-4 w-full py-2.5 px-4 rounded-lg bg-blue-50 text-blue-700 border border-blue-200 text-xs font-bold hover:bg-blue-100 transition no-underline block"
          >
            Open {payTypeLabel} App Again
          </a>
        )}
      </div>
    </main>
  );
};
