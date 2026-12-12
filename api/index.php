<?php
// Simple PHP Router for /api

header("Access-Control-Allow-Origin: *");
header("Access-Control-Allow-Headers: Content-Type, Authorization");
header("Access-Control-Allow-Methods: GET, POST, OPTIONS");
header("Content-Type: application/json");

if ($_SERVER['REQUEST_METHOD'] === 'OPTIONS') {
    exit(0);
}

$settingsPath = __DIR__ . '/../settings.json';
$envPath = __DIR__ . '/../.env';

function getSettings() {
    global $settingsPath, $envPath;
    
    // 1. Parse .env first
    $env = [];
    if (file_exists($envPath)) {
        $lines = file($envPath, FILE_IGNORE_NEW_LINES | FILE_SKIP_EMPTY_LINES);
        foreach ($lines as $line) {
            $line = trim($line);
            if (empty($line) || strpos($line, '#') === 0) continue;
            if (strpos($line, '=') !== false) {
                list($name, $value) = explode('=', $line, 2);
                $val = trim($value);
                if ((substr($val, 0, 1) === '"' && substr($val, -1) === '"') || (substr($val, 0, 1) === "'" && substr($val, -1) === "'")) {
                    $val = substr($val, 1, -1);
                }
                $env[trim($name)] = $val;
            }
        }
    }

    // 2. Read settings.json
    $json = [];
    if (file_exists($settingsPath)) {
        $data = file_get_contents($settingsPath);
        $decoded = json_decode($data, true);
        if (json_last_error() === JSON_ERROR_NONE) {
            $json = $decoded;
        }
    } else {
        $localSettingsPath = __DIR__ . '/settings.json';
        if (file_exists($localSettingsPath)) {
            $data = file_get_contents($localSettingsPath);
            $decoded = json_decode($data, true);
            if (json_last_error() === JSON_ERROR_NONE) {
                $json = $decoded;
            }
        }
    }

    $fbPixelId = $env["FACEBOOK_PIXEL_ID"]
        ?? $env["META_PIXEL_ID"]
        ?? $env["VITE_FACEBOOK_PIXEL_ID"]
        ?? $env["VITE_META_PIXEL_ID"]
        ?? $_ENV["FACEBOOK_PIXEL_ID"]
        ?? getenv("FACEBOOK_PIXEL_ID")
        ?? $json["facebookPixelId"]
        ?? "1884470449645033";

    $razorpayKeyId = $env["RAZORPAY_KEY_ID"]
        ?? $env["VITE_RAZORPAY_KEY_ID"]
        ?? getenv("RAZORPAY_KEY_ID")
        ?? getenv("VITE_RAZORPAY_KEY_ID")
        ?? $json["razorpayKeyId"]
        ?? "rzp_live_T5YEpYQVLQJfpN";

    $razorpayKeySecret = $env["RAZORPAY_KEY_SECRET"]
        ?? $env["VITE_RAZORPAY_KEY_SECRET"]
        ?? getenv("RAZORPAY_KEY_SECRET")
        ?? getenv("VITE_RAZORPAY_KEY_SECRET")
        ?? $json["razorpayKeySecret"]
        ?? "54feYtdXQGRcRkCEbEOS07IC";

    $upiId = $env["UPI_ID"]
        ?? $env["VITE_UPI_ID"]
        ?? getenv("UPI_ID")
        ?? getenv("VITE_UPI_ID")
        ?? $json["upiId"]
        ?? "Cc.9172858008618232@axisbank";

    return [
        "razorpayKeyId" => $razorpayKeyId,
        "razorpayKeySecret" => $razorpayKeySecret,
        "facebookPixelId" => $fbPixelId,
        "googleAnalyticsId" => $env["GOOGLE_ANALYTICS_ID"] ?? $env["VITE_GOOGLE_ANALYTICS_ID"] ?? getenv("GOOGLE_ANALYTICS_ID") ?? $json["googleAnalyticsId"] ?? "",
        "googleAdsId" => $env["GOOGLE_ADS_ID"] ?? $env["VITE_GOOGLE_ADS_ID"] ?? getenv("GOOGLE_ADS_ID") ?? $json["googleAdsId"] ?? "",
        "googleTagManagerId" => $env["GOOGLE_TAG_MANAGER_ID"] ?? $env["VITE_GOOGLE_TAG_MANAGER_ID"] ?? getenv("GOOGLE_TAG_MANAGER_ID") ?? $json["googleTagManagerId"] ?? "",
        "upiId" => $upiId
    ];
}

function getAllowTestAmount() {
    global $envPath;
    if (file_exists($envPath)) {
        $lines = file($envPath, FILE_IGNORE_NEW_LINES | FILE_SKIP_EMPTY_LINES);
        foreach ($lines as $line) {
            $line = trim($line);
            if (empty($line) || strpos($line, '#') === 0) continue;
            if (strpos($line, '=') !== false) {
                list($name, $value) = explode('=', $line, 2);
                if (trim($name) === 'ALLOW_TEST_AMOUNT') {
                    return trim($value) === 'true';
                }
            }
        }
    }
    return false;
}

// Get the request URI
$requestUri = $_SERVER['REQUEST_URI'];
$path = parse_url($requestUri, PHP_URL_PATH);

// Routing
if (preg_match('/\/api\/settings$/', $path)) {
    if ($_SERVER['REQUEST_METHOD'] === 'GET') {
        $config = getSettings();
        echo json_encode([
            "razorpayKeyId" => $config["razorpayKeyId"],
            "facebookPixelId" => $config["facebookPixelId"] ?? "",
            "googleAnalyticsId" => $config["googleAnalyticsId"] ?? "",
            "googleAdsId" => $config["googleAdsId"] ?? "",
            "googleTagManagerId" => $config["googleTagManagerId"] ?? "",
            "upiId" => $config["upiId"] ?? "Cc.9172858008618232@axisbank"
        ]);
        exit;
    }
} elseif (preg_match('/\/api\/admin\/settings$/', $path)) {
    if ($_SERVER['REQUEST_METHOD'] === 'GET') {
        $config = getSettings();
        echo json_encode($config);
        exit;
    } elseif ($_SERVER['REQUEST_METHOD'] === 'POST') {
        $input = json_decode(file_get_contents("php://input"), true);
        $newConfig = [
            "razorpayKeyId" => trim($input["razorpayKeyId"] ?? ""),
            "razorpayKeySecret" => trim($input["razorpayKeySecret"] ?? ""),
            "facebookPixelId" => trim($input["facebookPixelId"] ?? ""),
            "googleAnalyticsId" => trim($input["googleAnalyticsId"] ?? ""),
            "googleAdsId" => trim($input["googleAdsId"] ?? ""),
            "googleTagManagerId" => trim($input["googleTagManagerId"] ?? ""),
            "upiId" => trim($input["upiId"] ?? "Cc.9172858008618232@axisbank")
        ];
        $saved = false;
        if (@file_put_contents($settingsPath, json_encode($newConfig, JSON_PRETTY_PRINT)) !== false) {
            $saved = true;
        } else {
            $localSettingsPath = __DIR__ . '/settings.json';
            if (@file_put_contents($localSettingsPath, json_encode($newConfig, JSON_PRETTY_PRINT)) !== false) {
                $saved = true;
            }
        }
        if ($saved) {
            echo json_encode(["success" => true, "message" => "Settings saved successfully", "settings" => $newConfig]);
        } else {
            http_response_code(500);
            echo json_encode(["error" => "Failed to write settings file"]);
        }
        exit;
    }
} elseif (preg_match('/\/api\/payment\/process$/', $path)) {
    if ($_SERVER['REQUEST_METHOD'] === 'POST') {
        $input = json_decode(file_get_contents("php://input"), true);
        $paymentsPath = __DIR__ . '/../payments.json';
        $payments = [];
        if (file_exists($paymentsPath)) {
            $decoded = json_decode(file_get_contents($paymentsPath), true);
            if (is_array($decoded)) {
                $payments = $decoded;
            }
        }
        $newPayment = [
            "orderNumber" => $input["orderNumber"] ?? "",
            "payType" => $input["payType"] ?? "",
            "upiAddress" => $input["upiAddress"] ?? "",
            "amount" => $input["amount"] ?? "0",
            "status" => "pending",
            "createdAt" => gmdate("c")
        ];
        $payments[] = $newPayment;
        @file_put_contents($paymentsPath, json_encode($payments, JSON_PRETTY_PRINT));
        echo json_encode(["success" => true, "message" => "Payment logged successfully", "payment" => $newPayment]);
        exit;
    }
} elseif (preg_match('/\/api\/payment\/status$/', $path)) {
    if ($_SERVER['REQUEST_METHOD'] === 'POST') {
        $input = json_decode(file_get_contents("php://input"), true);
        $orderNumber = trim($input["orderNumber"] ?? "");
        $rawStatus = $input["status"] ?? "";
        $normalizedStatus = $rawStatus === "paid" ? "paid" : ($rawStatus === "failed" ? "failed" : null);
        if (!$orderNumber || !$normalizedStatus) {
            http_response_code(400);
            echo json_encode(["error" => "orderNumber and valid status (paid|failed) are required"]);
            exit;
        }
        $paymentsPath = __DIR__ . '/../payments.json';
        $payments = [];
        if (file_exists($paymentsPath)) {
            $decoded = json_decode(file_get_contents($paymentsPath), true);
            if (is_array($decoded)) {
                $payments = $decoded;
            }
        }
        $utr = trim($input["utr"] ?? "");
        $found = false;
        $now = gmdate("c");
        foreach ($payments as &$p) {
            if (isset($p["orderNumber"]) && (string)$p["orderNumber"] === (string)$orderNumber) {
                $p["status"] = $normalizedStatus;
                if ($utr !== "") $p["utr"] = $utr;
                $p["updatedAt"] = $now;
                $found = true;
                break;
            }
        }
        unset($p);
        if (!$found) {
            $cfg = getSettings();
            $entry = [
                "orderNumber" => $orderNumber,
                "payType" => $input["payType"] ?? "upi_qr",
                "upiAddress" => $cfg["upiId"] ?? "",
                "amount" => $input["amount"] ?? "0",
                "status" => $normalizedStatus,
                "createdAt" => $now,
                "updatedAt" => $now
            ];
            if ($utr !== "") $entry["utr"] = $utr;
            $payments[] = $entry;
        }
        @file_put_contents($paymentsPath, json_encode($payments, JSON_PRETTY_PRINT));
        echo json_encode(["success" => true, "status" => $normalizedStatus, "orderNumber" => $orderNumber]);
        exit;
    }
} elseif (preg_match('/\/api\/payment\/config$/', $path)) {
    if ($_SERVER['REQUEST_METHOD'] === 'GET') {
        echo json_encode([
            "allowTestAmount" => getAllowTestAmount()
        ]);
        exit;
    }
} elseif (preg_match('/\/api\/payment\/order$/', $path)) {
    if ($_SERVER['REQUEST_METHOD'] === 'POST') {
        $input = json_decode(file_get_contents("php://input"), true);
        $cartProducts = $input["cartProducts"] ?? [];
        $origin = $input["origin"] ?? '';
        if (empty($cartProducts)) {
            http_response_code(400);
            echo json_encode(["error" => "Cart is empty"]);
            exit;
        }

        // Use amount sent from React frontend directly (matches working direct payment flow)
        $calculatedTotal = isset($input["amount"]) ? floatval($input["amount"]) : 0;

        $amountInPaise = round($calculatedTotal * 100);
        if ($amountInPaise <= 0) {
            http_response_code(400);
            echo json_encode(["error" => "Invalid order amount"]);
            exit;
        }

        $config = getSettings();
        $keyId = $config["razorpayKeyId"];
        $keySecret = $config["razorpayKeySecret"];

        // Call Razorpay Payment Links API (no Composer SDK required)
        $url = 'https://api.razorpay.com/v1/payment_links';
        $receiptId = 'rcpt_' . time();

        // Construct callback URL dynamically targeting the React verify page route
        if (!empty($origin)) {
            $callbackUrl = rtrim($origin, '/') . "/checkout/verify?receipt=" . $receiptId;
        } else {
            $protocol = (isset($_SERVER['HTTPS']) && $_SERVER['HTTPS'] === 'on' ? 'https://' : 'http://');
            $host = $_SERVER['HTTP_HOST'];
            $callbackUrl = $protocol . $host . "/checkout/verify?receipt=" . $receiptId;
        }

        $data = array(
            "amount" => $amountInPaise,
            "currency" => "INR",
            "accept_partial" => false,
            "description" => "Order Payment " . $receiptId,
            "notify" => array(
                "sms" => false,
                "email" => false
            ),
            "reminder_enable" => false,
            "callback_url" => $callbackUrl,
            "callback_method" => "get"
        );

        $ch = curl_init($url);
        curl_setopt($ch, CURLOPT_RETURNTRANSFER, true);
        curl_setopt($ch, CURLOPT_POST, true);
        curl_setopt($ch, CURLOPT_POSTFIELDS, json_encode($data));
        curl_setopt($ch, CURLOPT_HTTPHEADER, ['Content-Type: application/json']);
        curl_setopt($ch, CURLOPT_USERPWD, "$keyId:$keySecret");
        curl_setopt($ch, CURLOPT_SSL_VERIFYPEER, false); // Disable SSL check for compatibility

        $response = curl_exec($ch);
        
        if ($response === false) {
            $errStr = curl_error($ch);
            curl_close($ch);
            http_response_code(500);
            echo json_encode(["error" => "Connection to Razorpay failed: " . $errStr]);
            exit;
        }

        $httpCode = curl_getinfo($ch, CURLINFO_HTTP_CODE);
        curl_close($ch);

        $result = json_decode($response, true);

        if (($httpCode == 200 || $httpCode == 201) && isset($result['short_url'])) {
            echo json_encode([
                "success" => true,
                "paymentLink" => $result['short_url']
            ]);
        } else {
            http_response_code($httpCode ?: 500);
            echo json_encode([
                "error" => "Razorpay payment link creation failed",
                "details" => $result ?? $response
            ]);
        }
        exit;
    }
} elseif (preg_match('/\/api\/payment\/verify$/', $path)) {
    if ($_SERVER['REQUEST_METHOD'] === 'POST') {
        $input = json_decode(file_get_contents("php://input"), true);
        $razorpayOrderId = $input["razorpay_order_id"] ?? '';
        $razorpayPaymentId = $input["razorpay_payment_id"] ?? '';
        $razorpaySignature = $input["razorpay_signature"] ?? '';

        if (!$razorpayOrderId || !$razorpayPaymentId || !$razorpaySignature) {
            http_response_code(400);
            echo json_encode(["error" => "Missing required parameters"]);
            exit;
        }

        $config = getSettings();
        $secret = $config["razorpayKeySecret"];

        $expectedSignature = hash_hmac("sha256", $razorpayOrderId . "|" . $razorpayPaymentId, $secret);

        if (hash_equals($expectedSignature, $razorpaySignature)) {
            echo json_encode(["success" => true, "message" => "Payment verified successfully"]);
        } else {
            http_response_code(400);
            echo json_encode(["error" => "Signature verification failed"]);
        }
        exit;
    }
}

// Route not found
http_response_code(404);
echo json_encode(["error" => "Endpoint not found: " . $path]);
?>
