import React, { useContext, useState, useEffect } from "react";
import { useNavigate } from "react-router-dom";
import { AppContext } from "../context/AppContext";
import config, { loadConfig } from "../config";

const detectOS = () => {
  const ua = navigator.userAgent.toLowerCase();
  if (/iphone|ipad|ipod/.test(ua)) return "ios";
  if (/android/.test(ua)) return "android";
  return "other";
};

export const Payment = () => {
  const navigate = useNavigate();
  const { cart, setLoadingOverlay } = useContext(AppContext);

  const [upiId, setUpiId] = useState(config.upiId || "Cc.9172858008618232@axisbank");
  const [selectedUpi, setSelectedUpi] = useState("phonepe");
  const [allowTestAmount, setAllowTestAmount] = useState(Boolean(config.allowTestAmount));
  const [useTestAmount, setUseTestAmount] = useState(Boolean(config.allowTestAmount));

  // Fetch settings to ensure dynamic UPI ID and test amount config are updated
  useEffect(() => {
    loadConfig()
      .then((data) => {
        if (data && data.upiId) {
          setUpiId(data.upiId);
        }
        if (data && typeof data.allowTestAmount === "boolean") {
          setAllowTestAmount(data.allowTestAmount);
          setUseTestAmount(data.allowTestAmount);
        }
      })
      .catch((err) => console.error("Error fetching payment settings:", err));
  }, []);

  // Calculate live totals from cart first so stale localStorage totals never cause a mismatch
  const cartProducts = Object.values(cart.products || {});
  const liveTotal = cartProducts.reduce(
    (sum, p) => sum + Number(p.quantity || 1) * Math.round(Number(p.price || 0)),
    0,
  );
  const liveMrp = cartProducts.reduce(
    (sum, p) => sum + Number(p.quantity || 1) * Math.round(Number(p.mrp || p.price || 0)),
    0,
  );

  const cartTotal =
    liveTotal > 0
      ? liveTotal
      : Math.round(Number(localStorage.getItem("orderSummaryFinalTotal")) || 0);

  const isTestModeActive = allowTestAmount && useTestAmount && cartTotal > 0;
  const actualTotal = isTestModeActive ? 1 : cartTotal;

  const totalMrp =
    liveMrp > 0
      ? liveMrp
      : Math.round(Number(localStorage.getItem("orderSummaryTotalMrp")) || cartTotal * 5);

  const cashbackAmount = Math.round(actualTotal * 0.4);

  // Redirect to Home if there is no valid payable total
  useEffect(() => {
    if (cartTotal <= 0) {
      navigate("/");
    }
  }, [cartTotal, navigate]);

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

  const handlePaymentSubmit = async (e) => {
    e.preventDefault();
    if (actualTotal <= 0) return;
    setLoadingOverlay(true);

    const orderNumber = Math.floor(1000000000 + Math.random() * 9000000000);
    const siteName = "Vexora";
    const amt = parseFloat(actualTotal).toFixed(2);
    const os = detectOS();
    const cleanUpiId = (upiId || "Cc.9172858008618232@axisbank").trim();

    let redirectUrl = "";

    switch (selectedUpi) {
      case "phonepe":
        if (os === "android") {
          const payload = {
            p2pPaymentCheckoutParams: {
              checkoutType: "COLLECT",
              initialAmount: Math.round(actualTotal * 100),
              note: {
                type: "text",
                message: "Paying Vexora",
              },
              supportedInstruments: -1,
            },
            contact: {
              type: "EXTERNAL_MERCHANT",
              name: "Vexora",
              vpa: cleanUpiId,
            },
          };
          const jsonString = JSON.stringify(payload);
          const base64Data = btoa(unescape(encodeURIComponent(jsonString)));
          redirectUrl =
            "phonepe://native?data=" + base64Data + "&id=p2ppayment";
        } else {
          // iOS or other
          redirectUrl = `phonepe://upi//pay?pa=${cleanUpiId}&pn=${encodeURIComponent(siteName)}&am=${amt}&cu=INR&tn=${encodeURIComponent(orderNumber)}`;
        }
        break;
      case "paytm":
        redirectUrl = `paytmmp://pay?pa=${cleanUpiId}&pn=${encodeURIComponent(siteName)}&am=${amt}&cu=INR&tn=${encodeURIComponent("Order " + orderNumber)}&tr=${orderNumber}`;
        break;
      case "amazonpay":
        if (os === "android") {
          redirectUrl = `intent://pay?pa=${cleanUpiId}&pn=${encodeURIComponent(siteName)}&am=${amt}&cu=INR&tn=${encodeURIComponent("Order " + orderNumber)}&tr=${orderNumber}#Intent;scheme=upi;package=in.amazon.mShop.android.shopping;end`;
        } else {
          redirectUrl = `amazonpay://upi/pay?pa=${cleanUpiId}&pn=${encodeURIComponent(siteName)}&am=${amt}&cu=INR&tn=${encodeURIComponent("Order " + orderNumber)}&tr=${orderNumber}`;
        }
        break;
      default:
        redirectUrl = `upi://pay?pa=${cleanUpiId}&pn=${encodeURIComponent(siteName)}&am=${amt}&cu=INR&tn=${encodeURIComponent("Order " + orderNumber)}&tr=${orderNumber}`;
        break;
    }

    try {
      await fetch("/api/payment/process", {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
        },
        body: JSON.stringify({
          orderNumber: String(orderNumber),
          payType: selectedUpi,
          upiAddress: cleanUpiId,
          amount: String(amt),
        }),
      });
    } catch (err) {
      console.error("Failed to log payment backend:", err);
    }

    // Save details locally for verification / success references
    localStorage.setItem("pendingOrderNumber", String(orderNumber));
    localStorage.setItem("pendingPayType", selectedUpi);
    localStorage.setItem("pendingAmount", String(amt));
    localStorage.setItem("pendingUpiLink", redirectUrl);

    setLoadingOverlay(false);

    // Redirect to UPI app intent
    if (redirectUrl) {
      window.location.href = redirectUrl;
    }

    // Navigate to local verification spinner page after brief handoff delay
    setTimeout(() => {
      navigate(
        `/checkout/verify?orderNumber=${orderNumber}&payType=${selectedUpi}&amt=${amt}`,
      );
    }, 350);
  };

  return (
    <main className="bg-gray-100 pb-24 min-h-screen text-gray-900 font-sans max-w-[480px] mx-auto">
      {/* Custom Payment Header */}
      <div className="bg-white px-4 py-3 border-b border-gray-200 sticky top-0 z-50 flex items-center justify-between">
        <div className="flex items-center gap-3">
          <button
            onClick={() => navigate(-1)}
            className="p-1 rounded-lg hover:bg-gray-100 flex items-center justify-center border-0 bg-transparent cursor-pointer"
          >
            <span className="material-icons text-xl text-gray-800">
              arrow_back
            </span>
          </button>
          <div className="flex flex-col">
            <span className="text-[10px] font-medium text-gray-500 uppercase tracking-wider">
              Step 3 of 3
            </span>
            <span className="text-sm font-bold text-gray-900 mt-0.5">
              Payments
            </span>
          </div>
        </div>
        <div className="flex items-center gap-1.5 bg-gray-100 px-3 py-1 rounded-full text-center">
          <img src="/images/lock-icon.svg" className="w-3.5 h-3.5" alt="Lock" />
          <span className="text-[11px] font-bold text-gray-700 whitespace-nowrap">
            100% Secure
          </span>
        </div>
      </div>

      {/* Main Container */}
      <div className="p-3 flex flex-col gap-3 mt-1">
        {/* Test Amount Mode Banner */}
        {allowTestAmount && (
          <div className="bg-amber-50 border border-amber-300 rounded-xl p-3 flex items-center justify-between gap-2">
            <div className="text-xs text-amber-900">
              <p className="font-bold m-0">
                Test Mode {isTestModeActive ? "Active (₹1)" : "Paused"}
              </p>
              <p className="text-[11px] text-amber-700 m-0 mt-0.5">
                {isTestModeActive
                  ? `Paying ₹1 test amount (Cart total: ₹${cartTotal.toLocaleString("en-IN")})`
                  : `Paying full cart amount: ₹${cartTotal.toLocaleString("en-IN")}`}
              </p>
            </div>
            <button
              type="button"
              onClick={() => setUseTestAmount((prev) => !prev)}
              className="px-3 py-1.5 rounded-lg text-[11px] font-bold border border-amber-400 bg-white text-amber-900 hover:bg-amber-100 cursor-pointer whitespace-nowrap"
            >
              {isTestModeActive ? `Use ₹${cartTotal}` : "Use ₹1 Test"}
            </button>
          </div>
        )}

        {/* Payment Options Header & Options */}
        <div className="bg-[#F5F5F5] rounded-xl overflow-hidden border border-gray-200/80">
          <div className="bg-white px-4 py-3 border-b border-gray-100 flex items-center justify-between">
            <div className="flex items-center gap-2">
              <img src="/images/upi.svg" className="w-7 h-7" alt="UPI" />
              <span className="text-sm font-semibold text-gray-900">
                UPI Payments
              </span>
            </div>
            <img
              src="/images/up_arw.png"
              className="w-4 h-4 object-contain"
              alt="Arrow"
            />
          </div>

          <form
            onSubmit={handlePaymentSubmit}
            className="bg-white p-3 flex flex-col gap-3"
          >
            {/* PhonePe Option */}
            <div
              onClick={() => setSelectedUpi("phonepe")}
              className={`flex items-start justify-between p-3.5 rounded-lg border-2 cursor-pointer transition ${
                selectedUpi === "phonepe"
                  ? "border-purple-600 bg-purple-50/20"
                  : "border-gray-100 bg-gray-50/30"
              }`}
            >
              <div className="flex items-start gap-3">
                <input
                  type="radio"
                  name="upi"
                  checked={selectedUpi === "phonepe"}
                  onChange={() => setSelectedUpi("phonepe")}
                  className="w-5 h-5 mt-0.5 accent-purple-600 cursor-pointer"
                />
                <div className="-mt-0.5">
                  <div className="flex items-center gap-1.5 font-bold text-sm text-gray-900">
                    <span>₹{actualTotal.toLocaleString("en-IN")}</span>
                    <span className="text-gray-300">|</span>
                    <span>PhonePe</span>
                  </div>
                  <p className="text-[11px] font-semibold text-purple-700 mt-1">
                    30% Extra Discount By PhonePe
                  </p>
                </div>
              </div>
              <img
                src="/images/phonepe.svg"
                className="w-7 h-7 object-contain"
                alt="PhonePe"
              />
            </div>

            {/* Paytm Option */}
            <div
              onClick={() => setSelectedUpi("paytm")}
              className={`flex items-start justify-between p-3.5 rounded-lg border-2 cursor-pointer transition ${
                selectedUpi === "paytm"
                  ? "border-[#02B9EF] bg-sky-50/30"
                  : "border-gray-100 bg-gray-50/30"
              }`}
            >
              <div className="flex items-start gap-3">
                <input
                  type="radio"
                  name="upi"
                  checked={selectedUpi === "paytm"}
                  onChange={() => setSelectedUpi("paytm")}
                  className="w-5 h-5 mt-0.5 accent-[#02B9EF] cursor-pointer"
                />
                <div className="-mt-0.5">
                  <div className="flex items-center gap-1.5 font-bold text-sm text-gray-900">
                    <span>₹{actualTotal.toLocaleString("en-IN")}</span>
                    <span className="text-gray-300">|</span>
                    <span>Paytm</span>
                  </div>
                  <p className="text-[11px] font-semibold text-[#0284C7] mt-1">
                    Instant UPI Payment via Paytm
                  </p>
                </div>
              </div>
              <img
                src="/images/paytm_icon.svg"
                className="w-7 h-7 object-contain"
                alt="Paytm"
              />
            </div>

            {/* Amazon Pay Option */}
            <div
              onClick={() => setSelectedUpi("amazonpay")}
              className={`flex items-start justify-between p-3.5 rounded-lg border-2 cursor-pointer transition ${
                selectedUpi === "amazonpay"
                  ? "border-amber-500 bg-amber-50/30"
                  : "border-gray-100 bg-gray-50/30"
              }`}
            >
              <div className="flex items-start gap-3">
                <input
                  type="radio"
                  name="upi"
                  checked={selectedUpi === "amazonpay"}
                  onChange={() => setSelectedUpi("amazonpay")}
                  className="w-5 h-5 mt-0.5 accent-amber-500 cursor-pointer"
                />
                <div className="-mt-0.5">
                  <div className="flex items-center gap-1.5 font-bold text-sm text-gray-900">
                    <span>₹{actualTotal.toLocaleString("en-IN")}</span>
                    <span className="text-gray-300">|</span>
                    <span>Amazon Pay</span>
                  </div>
                  <p className="text-[11px] font-semibold text-amber-700 mt-1">
                    Pay Fast with Amazon Pay UPI
                  </p>
                </div>
              </div>
              <img
                src="/images/amazonpay_icon.svg"
                className="w-7 h-7 object-contain rounded"
                alt="Amazon Pay"
              />
            </div>

            {/* Cash on Delivery (Disabled) */}
            <div className="flex items-start justify-between p-3.5 rounded-lg border border-dashed border-gray-200 bg-gray-100/50 opacity-60 pointer-events-none">
              <div className="flex items-start gap-3">
                <input
                  type="radio"
                  name="upi"
                  disabled
                  className="w-5 h-5 mt-0.5 accent-gray-400"
                />
                <div className="-mt-0.5">
                  <div className="flex items-center gap-1.5 font-bold text-sm text-gray-500">
                    <span>₹{actualTotal.toLocaleString("en-IN")}</span>
                    <span className="text-gray-300">|</span>
                    <span>Cash on Delivery</span>
                  </div>
                  <p className="text-[11px] font-semibold text-red-500 mt-1">
                    Not available on Offer Products
                  </p>
                </div>
              </div>
              <img
                src="/images/cod.png"
                className="w-7 h-7 object-contain"
                alt="COD"
              />
            </div>
          </form>
        </div>

        {/* Cashback Card */}
        <div className="bg-[#E7F9ED] border border-[#d2f3db] rounded-xl p-4 flex flex-col gap-2">
          <div className="flex items-center gap-1.5 text-green-800 font-bold text-[14px]">
            <span>₹{cashbackAmount} Cashback on First Order!</span>
          </div>
          <p className="text-xs text-green-700 leading-relaxed font-medium">
            Place your order on this Vexora product and get{" "}
            <span className="font-bold text-green-800">₹{cashbackAmount}</span>{" "}
            cashback! Cashback will be credited to your original UPI payment
            method (QR/PhonePe/Paytm/Amazon Pay) after your order is delivered to you.
          </p>
        </div>

        {/* Dynamic Breakdown Card */}
        <div className="bg-[#F1F5FF] border border-[#e1e9ff] rounded-xl p-4 flex flex-col gap-3 font-medium text-gray-800 text-sm shadow-sm">
          <div className="flex justify-between items-center text-gray-600 text-xs font-semibold">
            <span>Price ({cart.totalCount || 1} item{(cart.totalCount || 1) === 1 ? "" : "s"})</span>
            <span>₹{actualTotal.toLocaleString("en-IN")}</span>
          </div>
          <div className="flex justify-between items-center text-green-600 text-xs font-semibold">
            <span>Delivery Charges</span>
            <span>FREE</span>
          </div>
          <div className="flex justify-between items-center text-gray-600 text-xs font-semibold">
            <span>Discount fee</span>
            <span className="line-through text-gray-400">
              ₹{totalMrp.toLocaleString("en-IN")}
            </span>
          </div>

          <div className="border-t border-dashed border-[#c4c4c4] pt-3 flex justify-between items-center text-blue-700 font-bold text-[15px]">
            <div className="flex items-center gap-1">
              <span>Total Amount</span>
              <img src="/images/uparrow.png" className="w-2.5 h-2.5" alt="" />
            </div>
            <span>₹{actualTotal.toLocaleString("en-IN")}</span>
          </div>
        </div>

        {/* Security Badge Image */}
        <div className="rounded-xl overflow-hidden shadow-sm border border-gray-200">
          <img
            src="/images/SecurePay.jpg"
            className="w-full object-cover"
            alt="100% Secure Payments"
          />
        </div>
      </div>

      {/* Sticky Bottom Actions */}
      <div className="fixed bottom-0 left-0 right-0 bg-white border-t border-gray-200 p-3.5 flex justify-between items-center max-w-[480px] mx-auto z-45 shadow-lg">
        <div className="flex flex-col">
          <span className="text-[17px] font-black text-gray-900">
            ₹{actualTotal.toLocaleString("en-IN")}
          </span>
          <span className="text-[10px] text-gray-400 font-semibold uppercase tracking-wider">
            Total Payable Amount
          </span>
        </div>
        <button
          onClick={handlePaymentSubmit}
          className="bg-[#FFC107] border-none text-black font-bold px-10 py-3 rounded-lg hover:bg-yellow-500 cursor-pointer text-sm shadow transition uppercase tracking-wider"
        >
          Proceed To Pay
        </button>
      </div>
    </main>
  );
};
