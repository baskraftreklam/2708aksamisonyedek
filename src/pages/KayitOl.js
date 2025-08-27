// src/pages/KayitOl.js
import React, { useState } from "react";
import { useNavigate } from "react-router-dom";
import axios from "axios";
import { FaUserCircle } from "react-icons/fa";
import { useAuth } from "../context/AuthContext";
import { turkishCities } from "../data/cities";
import "./KayitOl.css";

const CLOUDINARY_CLOUD_NAME = process.env.REACT_APP_CLOUDINARY_CLOUD_NAME || "dutsz2qlo";
const CLOUDINARY_UPLOAD_PRESET = process.env.REACT_APP_CLOUDINARY_UPLOAD_PRESET || "armenkuL_preset";

function KayitOl() {
  const navigate = useNavigate();
  const { sendOtp, confirmOtp, saveProfileAfterOtp } = useAuth();

  const [step, setStep] = useState(1); // 1: tel+şifre, 2: OTP, 3: foto, 4: isim/ofis/şehir, 5: sosyal
  const [loading, setLoading] = useState(false);
  const [err, setErr] = useState("");

  // Step 1
  const [phone, setPhone] = useState(""); // +90...
  const [password, setPassword] = useState("");
  const [password2, setPassword2] = useState("");

  // Step 2
  const [otp, setOtp] = useState("");
  const [confirmationResult, setConfirmationResult] = useState(null);

  // Step 3 - Profil resmi
  const [profileImageFile, setProfileImageFile] = useState(null);
  const [profileImagePreview, setProfileImagePreview] = useState(null);

  // Step 4 - Kimlik ve uzmanlık
  const [name, setName] = useState("");
  const [officeName, setOfficeName] = useState("");
  const [city, setCity] = useState("");

  // Step 5 - Sosyal (opsiyonel)
  const [socialInstagram, setSocialInstagram] = useState("");
  const [socialFacebook, setSocialFacebook] = useState("");
  const [socialYoutube, setSocialYoutube] = useState("");

  // --- Adım 1: Telefon + Şifre ---
  const handleSendOtp = async (e) => {
    e.preventDefault();
    setErr("");

    if (!phone.startsWith("+")) {
      return setErr("Telefonu +90... formatında girin.");
    }
    if (!password || password.length < 6) {
      return setErr("Şifre en az 6 karakter olmalı.");
    }
    if (password !== password2) {
      return setErr("Şifreler eşleşmiyor.");
    }

    try {
      setLoading(true);
      const result = await sendOtp(phone); // ← recaptcha.js üzerinden sabit widget
      setConfirmationResult(result);
      setStep(2);
    } catch (error) {
      setErr("Doğrulama kodu gönderilemedi: " + (error?.message || error));
    } finally {
      setLoading(false);
    }
  };

  // --- Adım 2: OTP Doğrula ---
  const handleVerifyOtp = async (e) => {
    e.preventDefault();
    setErr("");

    if (!otp || otp.length < 4) {
      return setErr("Geçerli bir doğrulama kodu girin.");
    }
    if (!confirmationResult) {
      return setErr("Doğrulama başlatılamadı. Lütfen geri dönüp yeniden kod gönderin.");
    }

    try {
      setLoading(true);
      await confirmOtp(confirmationResult, otp);
      setStep(3); // Profil resmi adımı
    } catch (error) {
      setErr("Doğrulama hatalı: " + (error?.message || error));
    } finally {
      setLoading(false);
    }
  };

  // --- Adım 3: Profil Resmi seç ---
  const handleProfileImageChange = (e) => {
    const file = e.target.files?.[0];
    setProfileImageFile(file || null);
    if (file) setProfileImagePreview(URL.createObjectURL(file));
    else setProfileImagePreview(null);
  };

  // --- Son Kayıt: Tüm verileri kaydet ---
  const handleFinish = async (e) => {
    e.preventDefault();
    setErr("");

    if (!name || !officeName || !city) {
      return setErr("İsim, ofis adı ve şehir zorunludur.");
    }

    let profilePictureUrl = "";
    try {
      setLoading(true);

      // Profil resmi varsa Cloudinary'e yükle
      if (profileImageFile) {
        if (!CLOUDINARY_CLOUD_NAME || !CLOUDINARY_UPLOAD_PRESET) {
          throw new Error(
            "Cloudinary ayarları bulunamadı. .env içine REACT_APP_CLOUDINARY_CLOUD_NAME ve REACT_APP_CLOUDINARY_UPLOAD_PRESET ekleyin."
          );
        }
        const fd = new FormData();
        fd.append("file", profileImageFile);
        fd.append("upload_preset", CLOUDINARY_UPLOAD_PRESET);

        const res = await axios.post(
          `https://api.cloudinary.com/v1_1/${CLOUDINARY_CLOUD_NAME}/image/upload`,
          fd
        );
        profilePictureUrl = res.data.secure_url;
      }

      // Firestore profilini oluştur/güncelle
      await saveProfileAfterOtp({
        name,
        officeName,
        city,
        password, // hash'lenerek kaydedilecek
        socialInstagram,
        socialFacebook,
        socialYoutube,
        profilePicture: profilePictureUrl,
        phone, // referans için saklamak isteyebilirsin
      });

      // Kayıt tamam → anasayfaya
      navigate("/");
      // İstersen ortalı toast/modalı burada da tetikleyebilirsin
      // (LoginPage’deki modal componentini ortaklaştırıp burada da kullanabilirsin)
      alert("Kayıt tamamlandı!");
    } catch (error) {
      setErr("Kayıt tamamlanamadı: " + (error?.message || error));
    } finally {
      setLoading(false);
    }
  };

  // Yardımcı: ileri/geri step butonları
  const goNext = () => setStep((s) => s + 1);
  const goBack = () => setStep((s) => Math.max(1, s - 1));

  return (
    <div className="auth-container">
      <form
        className="auth-form"
        onSubmit={
          step === 1 ? handleSendOtp :
          step === 2 ? handleVerifyOtp :
          step >= 3 ? handleFinish : (e) => e.preventDefault()
        }
      >
        <h2>Emlakçı Olarak Kayıt Olun</h2>
        {err && <p className="error-message">{err}</p>}

        {/* STEP 1: Telefon + Şifre */}
        {step === 1 && (
          <>
            <div className="form-group">
              <label>Telefon</label>
              <input
                type="tel"
                name="phone"
                value={phone}
                onChange={(e) => setPhone(e.target.value)}
                placeholder="+90..."
                required
              />
            </div>
            <div className="form-group">
              <label>Şifre</label>
              <input
                type="password"
                name="password"
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                required
              />
            </div>
            <div className="form-group">
              <label>Şifre Tekrar</label>
              <input
                type="password"
                name="password2"
                value={password2}
                onChange={(e) => setPassword2(e.target.value)}
                required
              />
            </div>

            <button type="submit" className="auth-button" disabled={loading}>
              {loading ? "Gönderiliyor..." : "Doğrulama Kodu Gönder"}
            </button>
          </>
        )}

        {/* STEP 2: OTP */}
        {step === 2 && (
          <>
            <div className="form-group">
              <label>SMS Doğrulama Kodu</label>
              <input
                type="text"
                name="otp"
                value={otp}
                onChange={(e) => setOtp(e.target.value)}
                placeholder="123456"
                required
              />
            </div>
            <div style={{ display: "flex", gap: 10 }}>
              <button type="button" className="auth-button" onClick={goBack} disabled={loading}>
                Geri
              </button>
              <button type="submit" className="auth-button" disabled={loading}>
                {loading ? "Kontrol ediliyor..." : "Onayla"}
              </button>
            </div>
          </>
        )}

        {/* STEP 3: PROFİL RESMİ */}
        {step === 3 && (
          <>
            <div className="profile-image-upload">
              <label htmlFor="profilePictureInput" className="profile-image-label">
                {profileImagePreview ? (
                  <img
                    src={profileImagePreview}
                    alt="Profil Önizleme"
                    className="profile-image-preview"
                  />
                ) : (
                  <div className="profile-image-placeholder">
                    <FaUserCircle size={60} />
                    <span>+ Resim Ekle</span>
                  </div>
                )}
              </label>
              <input
                id="profilePictureInput"
                type="file"
                accept="image/*"
                onChange={handleProfileImageChange}
                style={{ display: "none" }}
              />
            </div>

            <div style={{ display: "flex", gap: 10 }}>
              <button type="button" className="auth-button" onClick={goBack} disabled={loading}>
                Geri
              </button>
              <button
                type="button"
                className="auth-button"
                onClick={goNext}
                disabled={loading}
              >
                Devam Et
              </button>
            </div>
          </>
        )}

        {/* STEP 4: İsim / Ofis / Şehir */}
        {step === 4 && (
          <>
            <div className="form-group">
              <label>İsim Soyisim</label>
              <input
                type="text"
                name="name"
                value={name}
                onChange={(e) => setName(e.target.value)}
                required
              />
            </div>

            <div className="form-group">
              <label>Ofis Adı</label>
              <input
                type="text"
                name="officeName"
                value={officeName}
                onChange={(e) => setOfficeName(e.target.value)}
                required
              />
            </div>

            <div className="form-group">
              <label>Uzmanlık Bölgeniz (Şehir)</label>
              <select
                name="city"
                value={city}
                onChange={(e) => setCity(e.target.value)}
                required
              >
                <option value="">Şehir Seçiniz...</option>
                {turkishCities.map((c) => (
                  <option key={c} value={c}>
                    {c}
                  </option>
                ))}
              </select>
            </div>

            <div style={{ display: "flex", gap: 10 }}>
              <button type="button" className="auth-button" onClick={goBack} disabled={loading}>
                Geri
              </button>
              <button
                type="button"
                className="auth-button"
                onClick={goNext}
                disabled={loading}
              >
                Devam Et
              </button>
            </div>
          </>
        )}

        {/* STEP 5: Sosyal Medya + Kaydı Tamamla */}
        {step === 5 && (
          <>
            <div className="form-group">
              <label>Instagram Adresiniz (Opsiyonel)</label>
              <input
                type="text"
                name="socialInstagram"
                value={socialInstagram}
                onChange={(e) => setSocialInstagram(e.target.value)}
                placeholder="https://..."
              />
            </div>

            <div className="form-group">
              <label>Facebook Adresiniz (Opsiyonel)</label>
              <input
                type="text"
                name="socialFacebook"
                value={socialFacebook}
                onChange={(e) => setSocialFacebook(e.target.value)}
                placeholder="https://..."
              />
            </div>

            <div className="form-group">
              <label>Youtube Adresiniz (Opsiyonel)</label>
              <input
                type="text"
                name="socialYoutube"
                value={socialYoutube}
                onChange={(e) => setSocialYoutube(e.target.value)}
                placeholder="https://..."
              />
            </div>

            <div style={{ display: "flex", gap: 10 }}>
              <button type="button" className="auth-button" onClick={goBack} disabled={loading}>
                Geri
              </button>
              <button type="submit" className="auth-button" disabled={loading}>
                {loading ? "Kaydediliyor..." : "Kaydı Tamamla"}
              </button>
            </div>
          </>
        )}
      </form>
    </div>
  );
}

export default KayitOl;
