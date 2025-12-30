require("dotenv").config();
const express = require("express");
const axios = require("axios");
const cors = require("cors");

const app = express();
app.use(cors());
app.use(express.json());

// ======================
// STOCKAGE OTP EN MÉMOIRE
// ======================
const otpStore = new Map(); 
// phone => { otp, expiresAt }

// ======================
// GÉNÉRATION OTP
// ======================
function generateOTP() {
  return Math.floor(100000 + Math.random() * 900000).toString();
}

// ======================
// SEND OTP
// ======================
app.post("/otp/send", async (req, res) => {
  try {
    const { phone } = req.body;

    if (!phone) {
      return res.status(400).json({
        success: false,
        error: "Données manquantes (phone requis)",
      });
    }

    const otp = generateOTP();
    const expiresAt = Date.now() + (process.env.OTP_EXPIRATION_MINUTES * 60 * 1000);

    otpStore.set(phone, { otp, expiresAt });

    const payload = {
      messages: [
        {
          from: "OTP",
          destinations: [{ to: phone }],
          text: `Votre code de vérification est : ${otp}`
        }
      ]
    };

    const response = await axios.post(
      `${process.env.INFOBIP_BASE_URL}/sms/2/text/advanced`,
      payload,
      {
        headers: {
          Authorization: `App ${process.env.INFOBIP_API_KEY}`,
          "Content-Type": "application/json",
          Accept: "application/json",
        },
      }
    );

    res.json({
      success: true,
      message: "OTP envoyé",
      infobip: response.data,
    });

  } catch (error) {
    res.status(500).json({
      success: false,
      error: "Erreur envoi SMS",
      details: error.response?.data || error.message,
    });
  }
});

// ======================
// VERIFY OTP
// ======================
app.post("/otp/verify", (req, res) => {
  const { phone, otp } = req.body;

  if (!phone || !otp) {
    return res.status(400).json({
      success: false,
      error: "Données manquantes",
    });
  }

  const stored = otpStore.get(phone);

  if (!stored) {
    return res.status(400).json({
      success: false,
      error: "OTP inexistant",
    });
  }

  if (Date.now() > stored.expiresAt) {
    otpStore.delete(phone);
    return res.status(400).json({
      success: false,
      error: "OTP expiré",
    });
  }

  if (stored.otp !== otp) {
    return res.status(400).json({
      success: false,
      error: "OTP incorrect",
    });
  }

  otpStore.delete(phone);

  res.json({
    success: true,
    message: "OTP vérifié avec succès",
  });
});

// ======================
app.listen(process.env.PORT, () => {
  console.log(`✅ Serveur OTP démarré sur http://localhost:${process.env.PORT}`);
});