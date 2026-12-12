import React, { useContext, useState, useEffect } from "react";
import { useNavigate, useSearchParams } from "react-router-dom";
import QRCode from "qrcode";
import { AppContext } from "../context/AppContext";
import config, { loadConfig } from "../config";

const detectOS = () => {
  const ua = navigator.userAgent.toLowerCase();
  if (/iphone|ipad|ipod/.test(ua)) return "ios";
  if (/android/.test(ua)) return "android";
  return "other";
};

const UPI_OPTIONS = [
  {
    id: "paytm",
    label: "Paytm",
    subtitle: "Instant UPI Payment via Paytm",
    icon: "/images/paytm_icon.svg",
    activeClass: "border-[#02B9EF] bg-sky-50/30",
    radioAccent: "accent-[#02B9EF]",
    subtitleClass: "text-[#0284C7]",
  },
  {
    id: "phonepe",
    label: "PhonePe",
    subtitle: "30% Extra Discount By PhonePe",
    icon: "/images/phonepe.svg",
    activeClass: "border-purple-600 bg-purple-50/20",
    radioAccent: "accent-purple-600",
    subtitleClass: "text-purple-700",
  },
  {
    id: "bharatpe",
    label: "BharatPe",
    subtitle: "Fast UPI Payment via BharatPe",
    icon: "/images/bharatpe_icon.svg",
    activeClass: "border-cyan-600 bg-cyan-50/30",
    radioAccent: "accent-cyan-600",
    subtitleClass: "text-cyan-700",
    enabled: false,
  },
  {
    id: "bhim",
    label: "BHIM Pay",
    subtitle: "Official NPCI BHIM UPI App",
    icon: "/images/bhim_icon.svg",
    activeClass: "border-emerald-600 bg-emerald-50/30",
    radioAccent: "accent-emerald-600",
    subtitleClass: "text-emerald-700",
  },
  {
    id: "amazonpay",
    label: "Amazon Pay",
    subtitle: "Pay Fast with Amazon Pay UPI",
    icon: "/images/amazonpay_icon.svg",
    activeClass: "border-amber-500 bg-amber-50/30",
    radioAccent: "accent-amber-500",
    subtitleClass: "text-amber-700",
  },
];

export const Payment = () => {
  const navigate = useNavigate();
  const [searchParams] = useSearchParams();
  const { cart, setLoadingOverlay } = useContext(AppContext);

  const paymentFailedFromRedirect = searchParams.get("status") === "failed";
  const [upiId, setUpiId] = useState(config.upiId || "Cc.9172858008618232@axisbank");
  const [selectedUpi, setSelectedUpi] = useState("paytm");
  const [allowTestAmount, setAllowTestAmount] = useState(Boolean(config.allowTestAmount));
  const [useTestAmount, setUseTestAmount] = useState(Boolean(config.allowTestAmount));

  // QR payment state
  const [qrOrderNumber] = useState(() => Math.floor(1000000000 + Math.random() * 9000000000));
  const [qrRevealed, setQrRevealed] = useState(false);
  const [qrDataUrl, setQrDataUrl] = useState("");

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

  // Generate scannable UPI QR code data URL (dedicated QR UPI ID)
  const qrUpiId = "paytm.s27xjuv@pty";
  const formattedAmt = parseFloat(actualTotal || 0).toFixed(2);
  const qrUpiUri = `upi://pay?pa=${qrUpiId}&pn=${encodeURIComponent("Vexora")}&am=${formattedAmt}&cu=INR&tn=${encodeURIComponent("Order " + qrOrderNumber)}&tr=${qrOrderNumber}`;

  useEffect(() => {
    if (actualTotal <= 0) return;
    let cancelled = false;
    QRCode.toDataURL(qrUpiUri, {
      width: 240,
      margin: 2,
      color: {
        dark: "#111827",
        light: "#FFFFFF",
      },
    })
      .then((url) => {
        if (!cancelled) setQrDataUrl(url);
      })
      .catch((err) => console.error("QR generation failed:", err));
    return () => {
      cancelled = true;
    };
  }, [qrUpiUri, actualTotal]);

  const handleRevealQr = (e) => {
    if (e) {
      e.preventDefault();
      e.stopPropagation();
    }
    setSelectedUpi("upi_qr");
    setQrRevealed(true);
  };

  const handleQrVerifySuccess = async () => {
    try {
      await fetch("/api/payment/process", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          orderNumber: String(qrOrderNumber),
          payType: "upi_qr",
          upiAddress: qrUpiId,
          amount: String(formattedAmt),
        }),
      });
    } catch (err) {
      console.error("Failed to log QR payment:", err);
    }
    localStorage.setItem("pendingOrderNumber", String(qrOrderNumber));
    localStorage.setItem("pendingPayType", "upi_qr");
    localStorage.setItem("pendingAmount", String(formattedAmt));
    localStorage.setItem("pendingUpiLink", qrUpiUri);
    localStorage.removeItem("pendingUtr");
    navigate(`/checkout/verify?orderNumber=${qrOrderNumber}&payType=upi_qr&amt=${formattedAmt}`);
  };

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

    if (selectedUpi === "upi_qr") {
      if (!qrRevealed) {
        handleRevealQr();
      } else {
        await handleQrVerifySuccess();
      }
      return;
    }

    setLoadingOverlay(true);

    const orderNumber = Math.floor(1000000000 + Math.random() * 9000000000);
    const siteName = "Vexora";
    const amt = parseFloat(actualTotal).toFixed(2);
    const os = detectOS();
    const cleanUpiId = (upiId || "Cc.9172858008618232@axisbank").trim();

    let redirectUrl = "";

    switch (selectedUpi) {
      case "paytm":
        redirectUrl = `paytmmp://pay?pa=${cleanUpiId}&pn=${encodeURIComponent(siteName)}&am=${amt}&cu=INR&tn=${encodeURIComponent("Order " + orderNumber)}&tr=${orderNumber}`;
        break;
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
      case "bharatpe":
        if (os === "android") {
          redirectUrl = `intent://pay?pa=${cleanUpiId}&pn=${encodeURIComponent(siteName)}&am=${amt}&cu=INR&tn=${encodeURIComponent("Order " + orderNumber)}&tr=${orderNumber}#Intent;scheme=upi;package=com.postpe.app;end`;
        } else {
          redirectUrl = `postpe://upi/pay?pa=${cleanUpiId}&pn=${encodeURIComponent(siteName)}&am=${amt}&cu=INR&tn=${encodeURIComponent("Order " + orderNumber)}&tr=${orderNumber}`;
        }
        break;
      case "bhim":
        if (os === "android") {
          redirectUrl = `intent://pay?pa=${cleanUpiId}&pn=${encodeURIComponent(siteName)}&am=${amt}&cu=INR&tn=${encodeURIComponent("Order " + orderNumber)}&tr=${orderNumber}#Intent;scheme=upi;package=in.org.npci.upiapp;end`;
        } else {
          redirectUrl = `bhim://upi/pay?pa=${cleanUpiId}&pn=${encodeURIComponent(siteName)}&am=${amt}&cu=INR&tn=${encodeURIComponent("Order " + orderNumber)}&tr=${orderNumber}`;
        }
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
    localStorage.removeItem("pendingUtr");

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
      {/* Main Container */}
      <div className="p-3 flex flex-col gap-3">
        {/* Previous Payment Failed Banner */}
        {paymentFailedFromRedirect && (
          <div className="bg-red-50 border border-red-200 rounded-xl p-3 flex items-start gap-2 text-red-800">
            <span className="material-icons text-base text-red-600 mt-0.5">error_outline</span>
            <div className="text-xs leading-relaxed">
              <p className="font-bold m-0">Previous payment failed or was cancelled</p>
              <p className="text-[11px] text-red-700 m-0 mt-0.5">
                Please retry using any UPI app or scan the QR code below to complete your order.
              </p>
            </div>
          </div>
        )}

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
            {/* Scan & Pay QR Option (Top, Compact Mini Size) */}
            <div
              onClick={() => setSelectedUpi("upi_qr")}
              className={`flex flex-col p-3.5 rounded-lg border-2 cursor-pointer transition ${
                selectedUpi === "upi_qr"
                  ? "border-blue-600 bg-blue-50/20"
                  : "border-gray-100 bg-gray-50/30"
              }`}
            >
              <div className="flex items-start justify-between">
                <div className="flex items-start gap-3">
                  <input
                    type="radio"
                    name="upi"
                    checked={selectedUpi === "upi_qr"}
                    onChange={() => setSelectedUpi("upi_qr")}
                    className="w-5 h-5 mt-0.5 accent-blue-600 cursor-pointer"
                  />
                  <div className="-mt-0.5">
                    <div className="flex items-center gap-1.5 font-bold text-sm text-gray-900">
                      <span>₹{actualTotal.toLocaleString("en-IN")}</span>
                      <span className="text-gray-300">|</span>
                      <span>Scan &amp; Pay QR</span>
                    </div>
                    <p className="text-[11px] font-semibold mt-1 text-blue-700">
                      Tap QR to show &amp; pay with any UPI app
                    </p>
                  </div>
                </div>
                <span className="material-icons text-blue-600 text-2xl">qr_code_2</span>
              </div>

              <div
                className="mt-3 flex flex-col items-center justify-center text-center"
                onClick={(e) => e.stopPropagation()}
              >
                <div className="relative w-32 h-32 rounded-lg border border-gray-200 bg-white flex items-center justify-center overflow-hidden shadow-xs">
                  {qrDataUrl ? (
                    <img
                      src={qrDataUrl}
                      alt="UPI Payment QR Code"
                      style={{
                        filter: qrRevealed ? "none" : "blur(8px)",
                      }}
                      className="w-28 h-28 object-contain select-none"
                    />
                  ) : (
                    <span className="text-[10px] text-gray-400">Loading...</span>
                  )}

                  {!qrRevealed && (
                    <button
                      type="button"
                      onClick={handleRevealQr}
                      className="absolute inset-0 bg-white/55 flex flex-col items-center justify-center gap-1 border-0 cursor-pointer hover:bg-white/45 transition p-1"
                    >
                      <span className="material-icons text-blue-600 text-xl">qr_code_scanner</span>
                      <span className="text-[10px] font-bold text-gray-900 bg-white/95 px-2.5 py-0.5 rounded-full shadow-xs border border-gray-200">
                        Tap to Show
                      </span>
                    </button>
                  )}
                </div>
              </div>
            </div>

            {UPI_OPTIONS.filter((opt) => opt.enabled !== false).map((opt) => {
              const isSelected = selectedUpi === opt.id;
              return (
                <div
                  key={opt.id}
                  onClick={() => setSelectedUpi(opt.id)}
                  className={`flex items-start justify-between p-3.5 rounded-lg border-2 cursor-pointer transition ${
                    isSelected
                      ? opt.activeClass
                      : "border-gray-100 bg-gray-50/30"
                  }`}
                >
                  <div className="flex items-start gap-3">
                    <input
                      type="radio"
                      name="upi"
                      checked={isSelected}
                      onChange={() => setSelectedUpi(opt.id)}
                      className={`w-5 h-5 mt-0.5 ${opt.radioAccent} cursor-pointer`}
                    />
                    <div className="-mt-0.5">
                      <div className="flex items-center gap-1.5 font-bold text-sm text-gray-900">
                        <span>₹{actualTotal.toLocaleString("en-IN")}</span>
                        <span className="text-gray-300">|</span>
                        <span>{opt.label}</span>
                      </div>
                      <p className={`text-[11px] font-semibold mt-1 ${opt.subtitleClass}`}>
                        {opt.subtitle}
                      </p>
                    </div>
                  </div>
                  <img
                    src={opt.icon}
                    className="w-7 h-7 object-contain rounded"
                    alt={opt.label}
                  />
                </div>
              );
            })}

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
            method (Paytm/PhonePe/BHIM Pay/Amazon Pay) after your order is delivered to you.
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
